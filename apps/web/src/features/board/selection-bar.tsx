import { ChevronDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { JOB_OUTCOMES, type BoardColumn } from "@jt/shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/api";
import { useBulkClose, useBulkMove } from "@/features/jobs/queries";
import { OUTCOME_STYLE } from "@/features/jobs/job-drawer";
import { useSelection } from "./selection";

const plural = (n: number) => `${n} job${n === 1 ? "" : "s"}`;

/** Floating bar for acting on every selected card at once. */
export function SelectionBar({ columns }: { columns: BoardColumn[] }) {
  const ids = useSelection((s) => s.ids);
  const clear = useSelection((s) => s.clear);
  const move = useBulkMove();
  const close = useBulkClose();
  const busy = move.isPending || close.isPending;
  if (ids.size === 0) return null;
  const jobIds = [...ids];

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border bg-popover py-2 pr-2 pl-4 shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
    >
      <span className="text-sm font-medium tabular-nums">{ids.size} selected</span>
      <span className="mr-2 hidden text-xs text-muted-foreground sm:inline">· dragging paused</span>
      {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" />}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={busy}>Move to <ChevronDown /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center">
          {columns.map((c) => (
            <DropdownMenuItem
              key={c.id}
              onSelect={() =>
                move.mutate({ jobIds, stageId: c.id }, {
                  onSuccess: ({ moved }) => { toast.success(`Moved ${plural(moved)} to ${c.name}`); clear(); },
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            >
              {c.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={busy}>Close as… <ChevronDown /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="center">
          <DropdownMenuLabel>Moves them to the archive</DropdownMenuLabel>
          {JOB_OUTCOMES.map((o) => (
            <DropdownMenuItem
              key={o}
              onSelect={() =>
                close.mutate({ jobIds, outcome: o }, {
                  onSuccess: ({ closed }) => { toast.success(`Marked ${plural(closed)} as ${OUTCOME_STYLE[o].label.toLowerCase()}`); clear(); },
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            >
              {OUTCOME_STYLE[o].label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button size="icon" variant="ghost" className="size-8" onClick={clear} aria-label="Clear selection (Esc)" title="Clear (Esc)">
        <X />
      </Button>
    </div>
  );
}
