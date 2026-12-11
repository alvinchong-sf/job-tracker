import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Check, MapPin } from "lucide-react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { draggable, dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { attachClosestEdge, extractClosestEdge, type Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type { JobCard } from "@jt/shared";
import { cn, daysSince } from "@/lib/utils";
import { cardData, isCardData } from "./dnd";
import { selectionActive, useSelection } from "./selection";

const REMOTE_LABEL = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", unknown: null } as const;

export function JobCardView({ card, columnIds }: { card: JobCard; columnIds: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);
  const navigate = useNavigate();
  const selected = useSelection((s) => s.ids.has(card.id));
  const selecting = useSelection((s) => s.ids.size > 0);
  const { toggle, selectRange } = useSelection.getState();

  useEffect(() => {
    const el = ref.current!;
    return combine(
      draggable({
        element: el,
        canDrag: () => !selectionActive(), // selection mode pauses dragging
        getInitialData: () => cardData(card.id, card.stageId),
        onDragStart: () => setDragging(true),
        onDrop: () => setDragging(false),
      }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => isCardData(source.data) && source.data.jobId !== card.id,
        // Which half of this card is the pointer over? That decides above vs below.
        getData: ({ input, element }) =>
          attachClosestEdge(cardData(card.id, card.stageId), { input, element, allowedEdges: ["top", "bottom"] }),
        onDrag: ({ self }) => setEdge(extractClosestEdge(self.data)),
        onDragLeave: () => setEdge(null),
        onDrop: () => setEdge(null),
      }),
    );
  }, [card.id, card.stageId]);

  const days = daysSince(card.stageEnteredAt);

  /** Shift = range in this column. Cmd/Ctrl, or any click once selecting = toggle. Otherwise open. */
  const onActivate = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (e.shiftKey) return selectRange(card.id, card.stageId, columnIds);
    if (e.metaKey || e.ctrlKey || selectionActive()) return toggle(card.id, card.stageId);
    navigate(`jobs/${card.id}`);
  };

  return (
    <div className="group relative">
      {edge && <DropLine edge={edge} />}
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        aria-pressed={selecting ? selected : undefined}
        aria-label={`${card.title} at ${card.company}. ${days} days in this stage.${selected ? " Selected." : ""}`}
        onClick={onActivate}
        onKeyDown={(e) => {
          if (e.key === "Enter" || (e.key === " " && !selecting)) { e.preventDefault(); onActivate(e); }
          else if (e.key === " " || e.key === "x") { e.preventDefault(); toggle(card.id, card.stageId); } // Gmail-style
        }}
        className={cn(
          "rounded-lg border bg-card p-3 shadow-xs transition-[opacity,box-shadow,background-color] outline-none select-none hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50",
          selecting ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
          selected && "border-drop bg-drop/5 ring-2 ring-drop/40",
          dragging && "opacity-40",
        )}
      >
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">{card.company}</p>
          <SelectBox selected={selected} visible={selecting} onToggle={() => toggle(card.id, card.stageId)} />
        </div>
        <p className="mt-0.5 line-clamp-2 text-sm leading-snug font-medium">{card.title}</p>
        <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
          {card.location && (
            <span className="flex min-w-0 items-center gap-1 truncate">
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{card.location}</span>
            </span>
          )}
          {!card.location && REMOTE_LABEL[card.remotePolicy] && <span>{REMOTE_LABEL[card.remotePolicy]}</span>}
          <StagePill days={days} />
        </div>
      </div>
    </div>
  );
}

/** Appears on hover, and stays visible for every card while anything is selected. */
function SelectBox({ selected, visible, onToggle }: { selected: boolean; visible: boolean; onToggle: () => void }) {
  return (
    <span
      role="checkbox"
      aria-checked={selected}
      aria-label="Select"
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      onPointerDown={(e) => e.stopPropagation()} // don't start a drag from the checkbox
      className={cn(
        "-mt-0.5 -mr-0.5 grid size-4 shrink-0 cursor-pointer place-items-center rounded border bg-background transition-opacity",
        selected ? "border-drop bg-drop text-white" : "border-input",
        visible || selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
      )}
    >
      {selected && <Check className="size-3" strokeWidth={3} />}
    </span>
  );
}

/**
 * Days in the current stage. Goes amber after 2 weeks and red after a month:
 * the ghost-o-meter.
 */
function StagePill({ days }: { days: number }) {
  return (
    <span
      title={days >= 30 ? "No movement in a month. Ghosted?" : `${days} days in this stage`}
      className={cn(
        "ml-auto shrink-0 rounded-full px-1.5 py-0.5 font-medium tabular-nums",
        days >= 30 ? "bg-red-100 text-red-700" : days >= 14 ? "bg-amber-100 text-amber-800" : "bg-secondary",
      )}
    >
      {days === 0 ? "today" : `${days}d`}
    </span>
  );
}

function DropLine({ edge }: { edge: Edge }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-drop", edge === "top" ? "-top-[5px]" : "-bottom-[5px]")}
    />
  );
}
