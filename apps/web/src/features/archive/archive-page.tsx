import { Outlet, useNavigate } from "react-router";
import { Archive, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api";
import { useArchive } from "@/features/jobs/queries";
import { OUTCOME_STYLE } from "@/features/jobs/job-drawer";

/** Closed jobs, newest first, a page at a time: the 600-rejections column, tamed. */
export function ArchivePage() {
  const archive = useArchive();
  const navigate = useNavigate();
  const rows = archive.data?.pages.flatMap((p) => p.cards) ?? [];
  const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl p-6">
        <h1 className="text-xl font-semibold">Archive</h1>
        <p className="mb-6 text-sm text-muted-foreground">Offers, rejections, ghostings and withdrawals. Off the board, never forgotten.</p>

        {archive.isPending ? (
          <div className="space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : archive.isError ? (
          <p className="text-sm text-muted-foreground">{errorMessage(archive.error)}</p>
        ) : rows.length === 0 ? (
          <div className="grid place-items-center rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
            <Archive className="mb-2 size-6" /> Nothing archived yet. Close a job from its drawer and it lands here.
          </div>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => navigate(`jobs/${r.id}`)}
                  className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.company}{r.location ? ` · ${r.location}` : ""}</p>
                  </div>
                  {r.outcome && <Badge variant={OUTCOME_STYLE[r.outcome].variant}>{OUTCOME_STYLE[r.outcome].label}</Badge>}
                  <span className="w-24 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {r.closedAt ? fmt.format(new Date(r.closedAt)) : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {archive.hasNextPage && (
          <div className="mt-4 flex justify-center">
            <Button variant="outline" onClick={() => archive.fetchNextPage()} disabled={archive.isFetchingNextPage}>
              {archive.isFetchingNextPage && <Loader2 className="animate-spin" />} Load more
            </Button>
          </div>
        )}
      </div>
      <Outlet />
    </div>
  );
}
