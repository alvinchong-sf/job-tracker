import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, max, min, or, sql } from "drizzle-orm";
import { DEFAULT_STAGES, type BulkCloseInput, type BulkMoveInput, type CloseJobInput, type ExtractedJob, type JobCard, type MoveJobInput } from "@jt/shared";
import type { Db } from "../../db/client.js";
import { cursor, HttpError } from "../../lib/http.js";
import { jobs, stageChanges, stages } from "./jobs.schema.js";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const PAGE = 25;
const MIN_GAP = 1e-9; // below this, doubles stop bisecting cleanly -> renumber the column

const cardColumns = {
  id: jobs.id, stageId: jobs.stageId, position: jobs.position, company: jobs.company,
  title: jobs.title, location: jobs.location, remotePolicy: jobs.remotePolicy,
  outcome: jobs.outcome, stageEnteredAt: jobs.stageEnteredAt,
};
const toCard = (r: { stageEnteredAt: Date } & Omit<JobCard, "stageEnteredAt">): JobCard => ({
  ...r, stageEnteredAt: r.stageEnteredAt.toISOString(),
});

export function createJobsService(db: Db) {
  async function ownedJob(tx: Tx | Db, userId: string, jobId: string, lock = false) {
    const q = tx.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
    const [row] = lock ? await q.for("update") : await q;
    if (!row) throw new HttpError(404, "job_not_found");
    return row;
  }
  async function ownedStage(tx: Tx | Db, userId: string, stageId: string) {
    const [row] = await tx.select().from(stages).where(and(eq(stages.id, stageId), eq(stages.userId, userId)));
    if (!row) throw new HttpError(404, "stage_not_found");
    return row;
  }

  /**
   * Lock every job in the request, in board order. Throws unless ALL of them exist,
   * belong to this user, and are still active: bulk actions never half-apply.
   */
  async function lockActiveJobs(tx: Tx, userId: string, jobIds: string[]) {
    const ids = [...new Set(jobIds)];
    const rows = await tx.select({ id: jobs.id, stageId: jobs.stageId, outcome: jobs.outcome, stagePos: stages.position, position: jobs.position })
      .from(jobs).innerJoin(stages, eq(stages.id, jobs.stageId))
      .where(and(eq(jobs.userId, userId), inArray(jobs.id, ids)))
      .orderBy(asc(stages.position), asc(jobs.position))
      .for("update", { of: jobs });
    if (rows.length !== ids.length) throw new HttpError(404, "job_not_found");
    if (rows.some((r) => r.outcome)) throw new HttpError(409, "job_is_closed");
    return rows;
  }

  /** Spread a column back out to 1, 2, 3... when fractional gaps get too small. Rare. */
  async function renumber(tx: Tx, stageId: string) {
    await tx.execute(sql`
      UPDATE jobs j SET position = r.rn
      FROM (SELECT id, row_number() OVER (ORDER BY position, id) AS rn
            FROM jobs WHERE stage_id = ${stageId} AND outcome IS NULL) r
      WHERE j.id = r.id`);
  }

  async function positionBetween(tx: Tx, userId: string, stageId: string, beforeId?: string, afterId?: string) {
    const neighbor = async (id: string) => {
      const n = await ownedJob(tx, userId, id);
      if (n.stageId !== stageId || n.outcome) throw new HttpError(400, "neighbor_not_in_column");
      return n.position;
    };
    const above = beforeId ? await neighbor(beforeId) : undefined;
    const below = afterId ? await neighbor(afterId) : undefined;
    if (above !== undefined && below !== undefined) {
      if (below - above < MIN_GAP) return null; // caller renumbers and retries
      return (above + below) / 2;
    }
    if (above !== undefined) return above + 1;
    if (below !== undefined) return below - 1;
    const [r] = await tx.select({ m: max(jobs.position) }).from(jobs)
      .where(and(eq(jobs.stageId, stageId), isNull(jobs.outcome)));
    return (r?.m ?? 0) + 1;
  }

  return {
    /** Called once per new user (wired via the auth hook in server.ts). */
    createDefaultStages: async (userId: string, tx: Tx | Db = db) =>
      tx.insert(stages)
        .values(DEFAULT_STAGES.map((name, i) => ({ userId, name, position: i + 1 })))
        .returning(),

    /** Columns + counts + first page of light cards each. No descriptions. */
    board: async (userId: string) => {
      const cols = await db.select().from(stages).where(eq(stages.userId, userId)).orderBy(asc(stages.position));
      const counts = await db
        .select({ stageId: jobs.stageId, n: sql<number>`count(*)::int` })
        .from(jobs).where(and(eq(jobs.userId, userId), isNull(jobs.outcome))).groupBy(jobs.stageId);
      return Promise.all(cols.map(async (c) => {
        const page = await db.select(cardColumns).from(jobs)
          .where(and(eq(jobs.userId, userId), eq(jobs.stageId, c.id), isNull(jobs.outcome)))
          .orderBy(asc(jobs.position), asc(jobs.id)).limit(PAGE + 1);
        const more = page.length > PAGE;
        const cards = page.slice(0, PAGE);
        const last = cards.at(-1);
        return {
          id: c.id, name: c.name, position: c.position,
          count: counts.find((x) => x.stageId === c.id)?.n ?? 0,
          cards: cards.map(toCard),
          nextCursor: more && last ? cursor.encode([last.position, last.id]) : null,
        };
      }));
    },

    /** "Load more" for one column. Keyset on (position, id): stable while cards move. */
    columnPage: async (userId: string, stageId: string, after: string) => {
      const [pos, id] = cursor.decode<[number, string]>(after);
      const page = await db.select(cardColumns).from(jobs)
        .where(and(eq(jobs.userId, userId), eq(jobs.stageId, stageId), isNull(jobs.outcome),
          or(gt(jobs.position, pos), and(eq(jobs.position, pos), gt(jobs.id, id)))))
        .orderBy(asc(jobs.position), asc(jobs.id)).limit(PAGE + 1);
      const cards = page.slice(0, PAGE);
      const last = cards.at(-1);
      return { cards: cards.map(toCard), nextCursor: page.length > PAGE && last ? cursor.encode([last.position, last.id]) : null };
    },

    /** Closed jobs, newest first, keyset on (closed_at, id). The 600-rejections fix. */
    archive: async (userId: string, after?: string) => {
      const c = after ? cursor.decode<[string, string]>(after) : null;
      const at = c ? new Date(c[0]) : null;
      const page = await db.select({ ...cardColumns, closedAt: jobs.closedAt }).from(jobs)
        .where(and(eq(jobs.userId, userId), isNotNull(jobs.outcome),
          c && at ? or(lt(jobs.closedAt, at), and(eq(jobs.closedAt, at), lt(jobs.id, c[1]))) : undefined))
        .orderBy(desc(jobs.closedAt), desc(jobs.id)).limit(PAGE + 1);
      const rows = page.slice(0, PAGE);
      const last = rows.at(-1);
      return {
        cards: rows.map(({ closedAt, ...r }) => ({ ...toCard(r), closedAt: closedAt?.toISOString() ?? null })),
        nextCursor: page.length > PAGE && last?.closedAt ? cursor.encode([last.closedAt.toISOString(), last.id]) : null,
      };
    },

    get: (userId: string, id: string) => ownedJob(db, userId, id),

    history: async (userId: string, id: string) => {
      await ownedJob(db, userId, id);
      return db.select().from(stageChanges).where(eq(stageChanges.jobId, id)).orderBy(asc(stageChanges.changedAt));
    },

    /** Save reviewed fields as a new card at the TOP of a column (default: the first). */
    create: async (userId: string, input: {
      fields: ExtractedJob; captureId?: string; sourceUrl?: string; stageId?: string;
    }) => db.transaction(async (tx) => {
      const stage = input.stageId
        ? await ownedStage(tx, userId, input.stageId)
        : (await tx.select().from(stages).where(eq(stages.userId, userId)).orderBy(asc(stages.position)).limit(1))[0];
      if (!stage) throw new HttpError(409, "no_stages");
      if (input.sourceUrl) {
        const [dupe] = await tx.select({ id: jobs.id }).from(jobs)
          .where(and(eq(jobs.userId, userId), eq(jobs.sourceUrl, input.sourceUrl)));
        if (dupe) throw new HttpError(409, "job_already_saved", { jobId: dupe.id });
      }
      const [top] = await tx.select({ m: min(jobs.position) }).from(jobs)
        .where(and(eq(jobs.stageId, stage.id), isNull(jobs.outcome)));
      const { requirements: _r, ...fields } = input.fields;
      const [row] = await tx.insert(jobs).values({
        ...fields, userId, stageId: stage.id, position: (top?.m ?? 1) - 1,
        captureId: input.captureId, sourceUrl: input.sourceUrl,
      }).returning();
      await tx.insert(stageChanges).values({ jobId: row!.id, toStageId: stage.id });
      return row!;
    }),

    /** Drag and drop. Locks the row so two fast drags can't interleave. */
    move: async (userId: string, jobId: string, input: MoveJobInput) => db.transaction(async (tx) => {
      const job = await ownedJob(tx, userId, jobId, true);
      if (job.outcome) throw new HttpError(409, "job_is_closed");
      await ownedStage(tx, userId, input.stageId);
      let position = await positionBetween(tx, userId, input.stageId, input.beforeId, input.afterId);
      if (position === null) {
        await renumber(tx, input.stageId);
        position = (await positionBetween(tx, userId, input.stageId, input.beforeId, input.afterId))!;
      }
      const changedStage = job.stageId !== input.stageId;
      const [row] = await tx.update(jobs).set({
        stageId: input.stageId, position,
        ...(changedStage ? { stageEnteredAt: new Date() } : {}),
      }).where(eq(jobs.id, jobId)).returning(cardColumns);
      if (changedStage) {
        await tx.insert(stageChanges).values({ jobId, fromStageId: job.stageId, toStageId: input.stageId });
      }
      return toCard(row!);
    }),

    /**
     * Move many cards to one column, appended at the bottom in their current board
     * order (left-to-right, then top-to-bottom). Cards already there stay put.
     */
    bulkMove: async (userId: string, input: BulkMoveInput) => db.transaction(async (tx) => {
      await ownedStage(tx, userId, input.stageId);
      const rows = (await lockActiveJobs(tx, userId, input.jobIds)).filter((r) => r.stageId !== input.stageId);
      if (!rows.length) return { moved: 0 };
      const [r] = await tx.select({ m: max(jobs.position) }).from(jobs)
        .where(and(eq(jobs.stageId, input.stageId), isNull(jobs.outcome)));
      let next = (r?.m ?? 0) + 1;
      const now = new Date();
      for (const row of rows) {
        await tx.update(jobs).set({ stageId: input.stageId, position: next++, stageEnteredAt: now }).where(eq(jobs.id, row.id));
      }
      await tx.insert(stageChanges).values(rows.map((row) => ({
        jobId: row.id, fromStageId: row.stageId, toStageId: input.stageId, changedAt: now,
      })));
      return { moved: rows.length };
    }),

    bulkClose: async (userId: string, input: BulkCloseInput) => db.transaction(async (tx) => {
      const rows = await lockActiveJobs(tx, userId, input.jobIds);
      const now = new Date();
      await tx.update(jobs).set({ outcome: input.outcome, closedAt: now }).where(inArray(jobs.id, rows.map((r) => r.id)));
      await tx.insert(stageChanges).values(rows.map((row) => ({
        jobId: row.id, fromStageId: row.stageId, toStageId: row.stageId, outcome: input.outcome, changedAt: now,
      })));
      return { closed: rows.length };
    }),

    /** Rejected / ghosted / withdrawn / offer: leaves the board, keeps its stage + history. */
    close: async (userId: string, jobId: string, input: CloseJobInput) => db.transaction(async (tx) => {
      const job = await ownedJob(tx, userId, jobId, true);
      if (job.outcome) throw new HttpError(409, "job_is_closed");
      const [row] = await tx.update(jobs).set({ outcome: input.outcome, closedAt: new Date() })
        .where(eq(jobs.id, jobId)).returning(cardColumns);
      await tx.insert(stageChanges).values({ jobId, fromStageId: job.stageId, toStageId: job.stageId, outcome: input.outcome });
      return toCard(row!);
    }),
  };
}
export type JobsService = ReturnType<typeof createJobsService>;
