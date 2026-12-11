import { useNavigate, useParams } from "react-router";
import { Briefcase, ChevronDown, CircleDollarSign, ExternalLink, Laptop, MapPin } from "lucide-react";
import { toast } from "sonner";
import { JOB_OUTCOMES, type BoardColumn, type JobOutcome } from "@jt/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api";
import { daysSince, formatSalary } from "@/lib/utils";
import { useBoard, useCloseJob, useJob, useJobHistory, useMoveJob, type HistoryEntry } from "./queries";
import { CoverLetterSection } from "@/features/letters/cover-letter-section";

export const OUTCOME_STYLE: Record<JobOutcome, { label: string; variant: "success" | "danger" | "secondary" | "warning" }> = {
  offer: { label: "Offer", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
  ghosted: { label: "Ghosted", variant: "secondary" },
  withdrawn: { label: "Withdrawn", variant: "warning" },
};

/** Route-driven drawer: /jobs/:jobId. Closing it just navigates back to the list it came from. */
export function JobDrawer({ closeTo }: { closeTo: string }) {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  return (
    <Sheet open onOpenChange={(o) => !o && navigate(closeTo)}>
      <SheetContent aria-describedby={undefined}>
        <DrawerBody jobId={jobId!} onClosedJob={() => navigate(closeTo)} />
      </SheetContent>
    </Sheet>
  );
}

function DrawerBody({ jobId, onClosedJob }: { jobId: string; onClosedJob: () => void }) {
  const job = useJob(jobId);
  const history = useJobHistory(jobId);
  const board = useBoard(); // for stage names (cached if you came from the board)
  const move = useMoveJob();
  const close = useCloseJob();

  if (job.isPending) {
    return (
      <div className="space-y-3 p-6">
        <SheetTitle className="sr-only">Loading job</SheetTitle>
        <Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-3/4" /><Skeleton className="mt-6 h-40 w-full" />
      </div>
    );
  }
  if (job.isError) {
    return (
      <div className="p-6">
        <SheetTitle>Job not found</SheetTitle>
        <p className="mt-2 text-sm text-muted-foreground">{errorMessage(job.error)}</p>
      </div>
    );
  }

  const j = job.data;
  const stages = board.data ?? [];
  const stageName = (id: string | null) => stages.find((s) => s.id === id)?.name ?? "a removed stage";
  const salary = formatSalary(j.salaryMin, j.salaryMax, j.salaryCurrency);

  return (
    <>
      <SheetHeader>
        <SheetDescription className="font-medium">{j.company}</SheetDescription>
        <SheetTitle className="text-xl leading-tight">{j.title}</SheetTitle>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant="outline">{stageName(j.stageId)}</Badge>
          {j.outcome ? (
            <Badge variant={OUTCOME_STYLE[j.outcome].variant}>{OUTCOME_STYLE[j.outcome].label}</Badge>
          ) : (
            <span className="text-xs text-muted-foreground">{daysSince(j.stageEnteredAt)} days in this stage</span>
          )}
        </div>

        {!j.outcome && (
          <div className="mt-3 flex gap-2">
            {/* Keyboard- and screen-reader-friendly alternative to dragging. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">Move to <ChevronDown /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {stages.filter((s) => s.id !== j.stageId).map((s: BoardColumn) => (
                  <DropdownMenuItem
                    key={s.id}
                    onSelect={() =>
                      move.mutate(
                        { jobId, toStageId: s.id, beforeId: s.cards.at(-1)?.id },
                        {
                          onSuccess: () => { toast.success(`Moved to ${s.name}`); void job.refetch(); },
                          onError: (e) => toast.error(errorMessage(e)),
                        },
                      )
                    }
                  >
                    {s.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">Close as… <ChevronDown /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Moves it to the archive</DropdownMenuLabel>
                {JOB_OUTCOMES.map((o) => (
                  <DropdownMenuItem
                    key={o}
                    onSelect={() =>
                      close.mutate(
                        { jobId, outcome: o },
                        {
                          onSuccess: () => { toast.success(`Marked as ${OUTCOME_STYLE[o].label.toLowerCase()}`); onClosedJob(); },
                          onError: (e) => toast.error(errorMessage(e)),
                        },
                      )
                    }
                  >
                    {OUTCOME_STYLE[o].label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Fact icon={<MapPin />} label="Location" value={j.location ?? "Not stated"} />
          <Fact icon={<Laptop />} label="Work style" value={pretty(j.remotePolicy)} />
          <Fact icon={<CircleDollarSign />} label="Salary" value={salary ?? "Not stated"} />
          <Fact icon={<Briefcase />} label="Type" value={pretty(j.employmentType)} />
        </dl>
        {j.sourceUrl && (
          <a href={j.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
            View original posting <ExternalLink className="size-3.5" />
          </a>
        )}

        <CoverLetterSection jobId={jobId} />

        <section>
          <h3 className="mb-3 text-sm font-semibold">Timeline</h3>
          {history.isPending ? <Skeleton className="h-16 w-full" /> : <Timeline entries={history.data ?? []} stageName={stageName} />}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Description</h3>
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{j.description}</p>
        </section>
      </div>
    </>
  );
}

function Timeline({ entries, stageName }: { entries: HistoryEntry[]; stageName: (id: string | null) => string }) {
  const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
  return (
    <ol className="relative space-y-3 border-l pl-4">
      {entries.map((e) => (
        <li key={e.id} className="relative text-sm">
          <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-muted-foreground" />
          <span className="font-medium">
            {e.outcome ? `Closed: ${OUTCOME_STYLE[e.outcome].label}` : e.fromStageId ? `Moved to ${stageName(e.toStageId)}` : `Added to ${stageName(e.toStageId)}`}
          </span>
          <span className="ml-2 text-xs text-muted-foreground">{fmt.format(new Date(e.changedAt))}</span>
        </li>
      ))}
    </ol>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-2 rounded-lg border p-2.5 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
      {icon}
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="truncate font-medium">{value}</dd>
      </div>
    </div>
  );
}

const pretty = (s: string) => (s === "unknown" ? "Not stated" : s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase()));
