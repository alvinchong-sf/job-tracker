import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { MapPin } from "lucide-react";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import { draggable, dropTargetForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import { attachClosestEdge, extractClosestEdge, type Edge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import type { JobCard } from "@jt/shared";
import { cn, daysSince } from "@/lib/utils";
import { cardData, isCardData } from "./dnd";

const REMOTE_LABEL = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", unknown: null } as const;

export function JobCardView({ card }: { card: JobCard }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [edge, setEdge] = useState<Edge | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const el = ref.current!;
    return combine(
      draggable({
        element: el,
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
  const open = () => navigate(`jobs/${card.id}`);

  return (
    <div className="relative">
      {edge && <DropLine edge={edge} />}
      <div
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label={`${card.title} at ${card.company}. ${days} days in this stage.`}
        onClick={open}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open())}
        className={cn(
          "cursor-grab rounded-lg border bg-card p-3 shadow-xs transition-[opacity,box-shadow] outline-none select-none hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing",
          dragging && "opacity-40",
        )}
      >
        <p className="truncate text-xs font-medium text-muted-foreground">{card.company}</p>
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
