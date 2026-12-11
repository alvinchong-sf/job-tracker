import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import type { BoardColumn } from "@jt/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLoadMoreColumn } from "@/features/jobs/queries";
import { JobCardView } from "./job-card";
import { columnData, isCardData } from "./dnd";

export function Column({ column }: { column: BoardColumn }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isOver, setIsOver] = useState(false);
  const loadMore = useLoadMoreColumn();
  const columnIds = column.cards.map((c) => c.id);

  useEffect(() => {
    const el = ref.current!;
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => isCardData(source.data),
      getData: () => columnData(column.id),
      onDragEnter: () => setIsOver(true),
      onDragLeave: () => setIsOver(false),
      onDrop: () => setIsOver(false),
    });
  }, [column.id]);

  return (
    <section
      ref={ref}
      aria-label={`${column.name} column`}
      className={cn("flex max-w-80 min-w-56 flex-1 flex-col rounded-xl bg-column transition-colors", isOver && "bg-drop/10 ring-2 ring-drop/30")}
    >
      <header className="flex items-center justify-between px-3 pt-3 pb-2">
        <h2 className="text-sm font-semibold">{column.name}</h2>
        <span className="rounded-full bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
          {column.count}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {column.cards.map((card) => <JobCardView key={card.id} card={card} columnIds={columnIds} />)}

        {column.count === 0 && (
          <div className="grid h-24 place-items-center rounded-lg border-2 border-dashed text-xs text-muted-foreground">
            Drop a card here
          </div>
        )}

        {column.nextCursor && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            disabled={loadMore.isPending}
            onClick={() => loadMore.mutate({ stageId: column.id, cursor: column.nextCursor! })}
          >
            {loadMore.isPending && <Loader2 className="animate-spin" />}
            Load {column.count - column.cards.length} more
          </Button>
        )}
      </div>
    </section>
  );
}
