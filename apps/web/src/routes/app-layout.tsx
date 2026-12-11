import { Link, Navigate, NavLink, Outlet, useNavigate } from "react-router";
import { Archive, BookOpen, KanbanSquare, LogOut, Sparkles } from "lucide-react";
import { useMe, useSignOut } from "@/features/auth/queries";
import { AddJobDialog } from "@/features/jobs/add-job-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Signed-in shell. Unauthenticated visitors get bounced to /login. */
export function AppLayout() {
  const me = useMe();
  const signOut = useSignOut();
  const navigate = useNavigate();

  if (me.isPending) return <div className="grid h-screen place-items-center text-sm text-muted-foreground">Loading…</div>;
  if (me.isError) return <Navigate to="/login" replace />;

  const nav = ({ isActive }: { isActive: boolean }) =>
    cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground",
      isActive && "bg-secondary text-foreground");

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b bg-card px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <img src="/favicon.svg" alt="" className="size-5" /> Job Tracker
        </Link>
        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={nav}><KanbanSquare className="size-4" /> Board</NavLink>
          <NavLink to="/archive" className={nav}><Archive className="size-4" /> Archive</NavLink>
          <NavLink to="/vault" className={nav}><BookOpen className="size-4" /> Vault</NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {me.data.isDemo && (
            <Badge variant="warning" title="Shared demo account. Resets nightly.">
              <Sparkles /> Demo mode
            </Badge>
          )}
          <AddJobDialog />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full bg-secondary font-semibold" aria-label="Account">
                {me.data.name.charAt(0).toUpperCase()}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{me.data.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => signOut.mutate(undefined, { onSuccess: () => navigate("/login") })}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
