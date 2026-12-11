import { useEffect } from "react";
import { Outlet } from "react-router";
import { toast } from "sonner";
import { monitorForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { extractClosestEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type { BoardColumn } from "@jt/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { useBoard, useMoveJob, type MoveVars } from "@/features/jobs/queries";
import { Column } from "./column";
import { isCardData, isColumnData } from "./dnd";
import { SelectionBar } from "./selection-bar";
import { useSelection } from "./selection";

export function BoardPage() {
  const board = useBoard();
  const move = useMoveJob();

  // One monitor for the whole board: it sees every drop and turns it into an API move.
  useEffect(() => {
    return monitorForElements({
      canMonitor: ({ source }) => isCardData(source.data),
      onDrop: ({ source, location }) => {
        const target = location.current.dropTargets[0]; // innermost: a card if over one, else the column
        if (!target || !isCardData(source.data) || !board.data) return;
        const vars = resolveDrop(board.data, source.data.jobId, target.data);
        if (!vars) return;
        move.mutate(vars, { onError: (e) => toast.error(`Couldn't move that card. ${errorMessage(e)}`) });
      },
    });
  }, [board.data, move]);

  // Keep the selection honest: forget cards that left the board; clear on Esc and on leaving the page.
  useEffect(() => {
    if (board.data) useSelection.getState().retain(new Set(board.data.flatMap((c) => c.cards.map((x) => x.id))));
  }, [board.data]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Let an open dialog/menu/drawer handle its own Esc first.
      if (e.key === "Escape" && !document.querySelector("[role=dialog],[role=menu]")) useSelection.getState().clear();
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); useSelection.getState().clear(); };
  }, []);

  if (board.isPending) {
    return (
      <div className="flex h-full gap-4 p-4">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-full w-72 shrink-0" />)}
      </div>
    );
  }
  if (board.isError) {
    return (
      <div className="grid h-full place-items-center text-center text-sm">
        <div>
          <p className="mb-3 text-muted-foreground">{errorMessage(board.error)}</p>
          <Button variant="outline" onClick={() => board.refetch()}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-full gap-3 overflow-x-auto p-4">
        {board.data.map((col) => <Column key={col.id} column={col} />)}
      </div>
      <SelectionBar columns={board.data} />
      <Outlet />
    </>
  );
}

/**
 * Where did the card land? Translate "dropped on the top/bottom edge of card X" or
 * "dropped on column Y" into the API's { stageId, beforeId (above), afterId (below) }.
 * Returns null for drops that wouldn't change anything.
 */
export function resolveDrop(cols: BoardColumn[], jobId: string, target: Record<string | symbol, unknown>): MoveVars | null {
  const from = cols.find((c) => c.cards.some((x) => x.id === jobId));
  if (!from) return null;

  let toStageId: string, beforeId: string | undefined, afterId: string | undefined;
  if (isCardData(target)) {
    if (target.jobId === jobId) return null;
    toStageId = target.stageId;
    const others = cols.find((c) => c.id === toStageId)!.cards.filter((x) => x.id !== jobId);
    const i = others.findIndex((x) => x.id === target.jobId);
    if (extractClosestEdge(target) === "top") {
      afterId = target.jobId;
      beforeId = others[i - 1]?.id;
    } else {
      beforeId = target.jobId;
      afterId = others[i + 1]?.id;
    }
  } else if (isColumnData(target)) {
    toStageId = target.stageId;
    if (toStageId === from.id) return null; // dropped on empty space in its own column
    const others = cols.find((c) => c.id === toStageId)!.cards;
    beforeId = others.at(-1)?.id; // empty space = bottom of the column
  } else return null;

  // Same column, same neighbors = no-op (e.g. dropped onto its own neighbor's near edge).
  if (toStageId === from.id) {
    const i = from.cards.findIndex((x) => x.id === jobId);
    if (from.cards[i - 1]?.id === beforeId && from.cards[i + 1]?.id === afterId) return null;
  }
  return { jobId, toStageId, beforeId, afterId };
}
