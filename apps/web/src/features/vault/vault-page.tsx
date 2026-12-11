import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { VAULT_KINDS, VaultEntryInput, type VaultEntry } from "@jt/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api";
import { useDeleteVaultEntry, useSaveVaultEntry, useVault } from "./queries";

const KIND_LABEL: Record<(typeof VAULT_KINDS)[number], { title: string; hint: string }> = {
  experience: { title: "Experience", hint: "Jobs: what you built or owned, with numbers where you have them." },
  project: { title: "Projects", hint: "Side projects and portfolio work, with the stack and what it does." },
  skill: { title: "Skills", hint: "Tools and strengths, with where you've used them." },
  education: { title: "Education", hint: "Degrees, bootcamps, courses, certifications." },
  story: { title: "Stories", hint: "Moments that show who you are. These make letters sound human." },
  other: { title: "Other", hint: "Anything else worth knowing." },
};

/** Your career vault: the only facts Claude is allowed to use in your cover letters. */
export function VaultPage() {
  const vault = useVault();
  const [editing, setEditing] = useState<VaultEntry | "new" | null>(null);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl p-6">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">Career vault</h1>
            <p className="text-sm text-muted-foreground">
              The facts Claude may use in your cover letters, and nothing else. More detail here means better letters.
            </p>
          </div>
          <Button onClick={() => setEditing("new")}><Plus /> Add entry</Button>
        </div>

        {vault.isPending ? (
          <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : vault.isError ? (
          <p className="text-sm text-muted-foreground">{errorMessage(vault.error)}</p>
        ) : vault.data.length === 0 ? (
          <div className="grid place-items-center rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
            <BookOpen className="mb-2 size-6" />
            <p className="max-w-sm">Empty so far. Start with your last two jobs and one project you're proud of.</p>
            <Button className="mt-4" variant="outline" onClick={() => setEditing("new")}><Plus /> Add your first entry</Button>
          </div>
        ) : (
          <div className="space-y-8">
            {VAULT_KINDS.filter((k) => vault.data.some((e) => e.kind === k)).map((kind) => (
              <section key={kind}>
                <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{KIND_LABEL[kind].title}</h2>
                <div className="space-y-3">
                  {vault.data.filter((e) => e.kind === kind).map((e) => (
                    <EntryCard key={e.id} entry={e} onEdit={() => setEditing(e)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
      <EntryDialog entry={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function EntryCard({ entry, onEdit }: { entry: VaultEntry; onEdit: () => void }) {
  const del = useDeleteVaultEntry();
  const [confirming, setConfirming] = useState(false);
  return (
    <article className="group rounded-xl border bg-card p-4">
      <div className="flex items-start gap-2">
        <h3 className="flex-1 font-medium">{entry.title}</h3>
        <Button variant="ghost" size="icon" className="size-8" onClick={onEdit} aria-label={`Edit ${entry.title}`}><Pencil /></Button>
        <Button
          variant={confirming ? "destructive" : "ghost"}
          size={confirming ? "sm" : "icon"}
          className={confirming ? "h-8" : "size-8"}
          aria-label={confirming ? "Confirm delete" : `Delete ${entry.title}`}
          onBlur={() => setConfirming(false)}
          disabled={del.isPending}
          onClick={() => confirming
            ? del.mutate(entry.id, { onSuccess: () => toast.success("Entry deleted"), onError: (e) => toast.error(errorMessage(e)) })
            : setConfirming(true)}
        >
          {confirming ? "Delete?" : <Trash2 />}
        </Button>
      </div>
      <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">{entry.body}</p>
    </article>
  );
}

function EntryDialog({ entry, onClose }: { entry: VaultEntry | "new" | null; onClose: () => void }) {
  const save = useSaveVaultEntry();
  const existing = entry && entry !== "new" ? entry : null;
  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<VaultEntryInput>({
    resolver: zodResolver(VaultEntryInput),
    values: existing ? { kind: existing.kind, title: existing.title, body: existing.body } : { kind: "experience", title: "", body: "" },
  });
  const kind = watch("kind");

  const onSubmit = handleSubmit((v) =>
    save.mutate({ ...v, id: existing?.id }, {
      onSuccess: () => { toast.success(existing ? "Entry updated" : "Added to your vault"); reset(); onClose(); },
      onError: (e) => toast.error(errorMessage(e)),
    }),
  );

  return (
    <Dialog open={entry !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{existing ? "Edit entry" : "Add to your vault"}</DialogTitle>
            <DialogDescription>{KIND_LABEL[kind]?.hint}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="kind">Type</Label>
            <select id="kind" {...register("kind")} className="h-9 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs">
              {VAULT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k].title}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="title">Title</Label>
            <Input id="title" placeholder="Fullstack Engineer, Acme (2021-2023)" aria-invalid={!!errors.title} {...register("title")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="body">Details</Label>
            <Textarea id="body" className="h-40" aria-invalid={!!errors.body}
              placeholder={"- Built the React dashboard used by 40 ops staff\n- Cut page load from 4s to 1s"} {...register("body")} />
            {errors.body && <p className="text-xs text-destructive">Add some details.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
