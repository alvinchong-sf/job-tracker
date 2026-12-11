import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BoardColumn, BulkCloseInput, BulkMoveInput, CaptureInput, ExtractedJob, Job, JobCard, JobOutcome } from "@jt/shared";
import { api } from "@/lib/api";
import { keys } from "@/lib/keys";

export type HistoryEntry = {
  id: string; jobId: string; fromStageId: string | null; toStageId: string | null;
  outcome: JobOutcome | null; changedAt: string;
};
export type ArchiveCard = JobCard & { closedAt: string | null };
type Page<T> = { cards: T[]; nextCursor: string | null };
export type CaptureResult = { captureId: string; extractionId: string; fields: ExtractedJob; deduped: boolean };

// ── Reads ────────────────────────────────────────────────────────────────────
export const useBoard = () => useQuery({ queryKey: keys.board, queryFn: () => api<BoardColumn[]>("/board") });
export const useJob = (id: string) => useQuery({ queryKey: keys.job(id), queryFn: () => api<Job>(`/jobs/${id}`) });
export const useJobHistory = (id: string) =>
  useQuery({ queryKey: keys.history(id), queryFn: () => api<HistoryEntry[]>(`/jobs/${id}/history`) });

export const useArchive = () =>
  useInfiniteQuery({
    queryKey: keys.archive,
    queryFn: ({ pageParam }) =>
      api<Page<ArchiveCard>>(`/jobs/archive${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

/** "Load more" for one column: fetch the next page and append it into the cached board. */
export function useLoadMoreColumn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, cursor }: { stageId: string; cursor: string }) =>
      api<Page<JobCard>>(`/board/stages/${stageId}/cards?cursor=${encodeURIComponent(cursor)}`),
    onSuccess: (page, { stageId }) =>
      qc.setQueryData<BoardColumn[]>(keys.board, (cols) =>
        cols?.map((c) => (c.id === stageId ? { ...c, cards: [...c.cards, ...page.cards], nextCursor: page.nextCursor } : c)),
      ),
  });
}

// ── Writes ───────────────────────────────────────────────────────────────────
export type MoveVars = {
  jobId: string;
  toStageId: string;
  beforeId?: string; // card that ends up ABOVE it
  afterId?: string;  // card that ends up BELOW it
};

/** Pure function: the board as it looks after a move. Used for the optimistic update. */
export function applyMove(cols: BoardColumn[], { jobId, toStageId, beforeId, afterId }: MoveVars): BoardColumn[] {
  const card = cols.flatMap((c) => c.cards).find((c) => c.id === jobId);
  if (!card) return cols;
  const moved = { ...card, stageId: toStageId, stageEnteredAt: card.stageId === toStageId ? card.stageEnteredAt : new Date().toISOString() };
  return cols.map((col) => {
    let cards = col.cards.filter((c) => c.id !== jobId);
    let count = col.count - (col.cards.length - cards.length);
    if (col.id === toStageId) {
      const idx = afterId ? cards.findIndex((c) => c.id === afterId)
        : beforeId ? cards.findIndex((c) => c.id === beforeId) + 1
        : cards.length;
      cards = [...cards.slice(0, Math.max(0, idx)), moved, ...cards.slice(Math.max(0, idx))];
      count += 1;
    }
    return { ...col, cards, count };
  });
}

/** Drag and drop: move the card instantly, put it back if the server says no. */
export function useMoveJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, toStageId, beforeId, afterId }: MoveVars) =>
      api<JobCard>(`/jobs/${jobId}/move`, { method: "PATCH", body: { stageId: toStageId, beforeId, afterId } }),
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: keys.board }); // don't let an in-flight refetch overwrite us
      const previous = qc.getQueryData<BoardColumn[]>(keys.board);
      if (previous) qc.setQueryData(keys.board, applyMove(previous, vars));
      return { previous };
    },
    onError: (_err, _vars, ctx) => ctx?.previous && qc.setQueryData(keys.board, ctx.previous),
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: keys.board });
      qc.invalidateQueries({ queryKey: keys.history(vars.jobId) });
    },
  });
}

export function useCloseJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, outcome }: { jobId: string; outcome: JobOutcome }) =>
      api<JobCard>(`/jobs/${jobId}/close`, { method: "POST", body: { outcome } }),
    onMutate: async ({ jobId }) => {
      await qc.cancelQueries({ queryKey: keys.board });
      const previous = qc.getQueryData<BoardColumn[]>(keys.board);
      qc.setQueryData<BoardColumn[]>(keys.board, (cols) =>
        cols?.map((c) => {
          const cards = c.cards.filter((x) => x.id !== jobId);
          return { ...c, cards, count: c.count - (c.cards.length - cards.length) };
        }),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous && qc.setQueryData(keys.board, ctx.previous),
    onSettled: (_d, _e, { jobId }) => {
      for (const k of [keys.board, keys.archive, keys.job(jobId), keys.history(jobId)]) qc.invalidateQueries({ queryKey: k });
    },
  });
}

/** Same result the server produces: appended to the bottom in board order; cards already there stay. */
export function applyBulkMove(cols: BoardColumn[], { jobIds, stageId }: BulkMoveInput): BoardColumn[] {
  const ids = new Set(jobIds);
  const moving = cols.filter((c) => c.id !== stageId).flatMap((c) => c.cards.filter((x) => ids.has(x.id)));
  const now = new Date().toISOString();
  return cols.map((col) => {
    if (col.id === stageId) {
      return { ...col, cards: [...col.cards, ...moving.map((m) => ({ ...m, stageId, stageEnteredAt: now }))], count: col.count + moving.length };
    }
    const cards = col.cards.filter((x) => !ids.has(x.id));
    return { ...col, cards, count: col.count - (col.cards.length - cards.length) };
  });
}

/** Shared shape for both bulk actions: optimistic board update, rollback on error. */
function useBulk<V extends { jobIds: string[] }, R>(path: string, apply: (cols: BoardColumn[], v: V) => BoardColumn[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => api<R>(`/jobs/bulk/${path}`, { body: vars }),
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: keys.board });
      const previous = qc.getQueryData<BoardColumn[]>(keys.board);
      if (previous) qc.setQueryData(keys.board, apply(previous, vars));
      return { previous };
    },
    onError: (_e, _v, ctx) => ctx?.previous && qc.setQueryData(keys.board, ctx.previous),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.board });
      qc.invalidateQueries({ queryKey: keys.archive });
      qc.invalidateQueries({ queryKey: ["job"] }); // drawers/histories for any of them
    },
  });
}

export const useBulkMove = () => useBulk<BulkMoveInput, { moved: number }>("move", applyBulkMove);
export const useBulkClose = () =>
  useBulk<BulkCloseInput, { closed: number }>("close", (cols, { jobIds }) => {
    const ids = new Set(jobIds);
    return cols.map((c) => {
      const cards = c.cards.filter((x) => !ids.has(x.id));
      return { ...c, cards, count: c.count - (c.cards.length - cards.length) };
    });
  });

export const useCapture = () =>
  useMutation({ mutationFn: (input: CaptureInput) => api<CaptureResult>("/captures", { body: input }) });

export function useCreateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { fields: ExtractedJob; captureId?: string; sourceUrl?: string }) =>
      api<Job>("/jobs", { body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.board }),
  });
}
