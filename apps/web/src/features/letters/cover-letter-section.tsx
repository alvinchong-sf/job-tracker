import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Check, Copy, Loader2, Pencil, RotateCw, Sparkles, Square } from "lucide-react";
import { toast } from "sonner";
import type { GeneratedDocument } from "@jt/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api";
import { useVault } from "@/features/vault/queries";
import { useCoverLetters, useGenerateLetter, useSaveLetterEdit } from "./queries";

const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function CoverLetterSection({ jobId }: { jobId: string }) {
  const letters = useCoverLetters(jobId);
  const vault = useVault();
  const saveEdit = useSaveLetterEdit(jobId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null); // non-null = editing
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const onDone = useCallback((doc: GeneratedDocument) => { setSelectedId(doc.id); setDraft(null); setNotes(""); }, []);
  const gen = useGenerateLetter(jobId, onDone);
  const streaming = gen.state.status === "streaming";

  const versions = letters.data ?? [];
  const current = versions.find((v) => v.id === selectedId) ?? versions[0];
  useEffect(() => setDraft(null), [current?.id]);

  if (letters.isPending || vault.isPending) return <Skeleton className="h-40 w-full" />;

  const vaultEmpty = (vault.data?.length ?? 0) === 0;
  const generate = () => gen.start(notes.trim() || undefined);
  const copy = async () => {
    await navigator.clipboard.writeText(current!.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section aria-label="Cover letter">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold">Cover letter</h3>
        {versions.length > 1 && !streaming && (
          <select
            aria-label="Version"
            value={current?.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-8 max-w-56 rounded-md border border-input bg-transparent px-2 text-xs"
          >
            {versions.map((v, i) => (
              <option key={v.id} value={v.id}>
                v{versions.length - i} · {v.model ? "Claude" : "Your edit"} · {when.format(new Date(v.createdAt))}
              </option>
            ))}
          </select>
        )}
      </div>

      {streaming || gen.state.status === "error" ? (
        <div className="rounded-lg border bg-card p-4">
          <p className="min-h-24 text-sm leading-relaxed whitespace-pre-wrap">
            {gen.state.status !== "idle" && gen.state.text}
            {streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground align-text-bottom" aria-hidden />}
          </p>
          <div className="mt-3 flex items-center gap-2">
            {streaming ? (
              <>
                <span className="flex flex-1 items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Claude is writing…</span>
                <Button size="sm" variant="outline" onClick={gen.stop}><Square /> Stop</Button>
              </>
            ) : (
              <>
                <p className="flex-1 text-xs text-destructive">{errorMessage(gen.state.status === "error" ? gen.state.error : null)}</p>
                <Button size="sm" onClick={generate}><RotateCw /> Try again</Button>
              </>
            )}
          </div>
        </div>
      ) : current ? (
        <div className="rounded-lg border bg-card">
          {draft !== null ? (
            <Textarea aria-label="Edit letter" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-80 rounded-b-none border-0 shadow-none focus-visible:ring-0" />
          ) : (
            <p className="p-4 text-sm leading-relaxed whitespace-pre-wrap">{current.content}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t p-2">
            {draft !== null ? (
              <>
                <span className="flex-1 px-2 text-xs text-muted-foreground">Saving keeps the original as an earlier version.</span>
                <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
                <Button
                  size="sm"
                  disabled={saveEdit.isPending || draft.trim() === current.content.trim()}
                  onClick={() => saveEdit.mutate({ documentId: current.id, content: draft }, {
                    onSuccess: (d) => { setSelectedId(d.id); setDraft(null); toast.success("Saved as a new version"); },
                    onError: (e) => toast.error(errorMessage(e)),
                  })}
                >
                  {saveEdit.isPending && <Loader2 className="animate-spin" />} Save version
                </Button>
              </>
            ) : (
              <>
                <span className="flex-1 px-2 text-xs text-muted-foreground tabular-nums">
                  {current.model
                    ? `${current.model} · ${current.inputTokens?.toLocaleString()} in / ${current.outputTokens?.toLocaleString()} out`
                    : "Edited by you"}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setDraft(current.content)}><Pencil /> Edit</Button>
                <Button size="sm" variant="ghost" onClick={copy}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}</Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {!streaming && draft === null && (
        vaultEmpty ? (
          <p className="mt-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Claude only writes from facts in your{" "}
            <Link to="/vault" className="font-medium text-foreground underline underline-offset-4">career vault</Link>,
            and it's empty. Add a few entries first.
          </p>
        ) : (
          <div className="mt-3 flex gap-2">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && generate()}
              placeholder={current ? "Anything to change? e.g. shorter, mention my restaurant years" : "Optional notes for Claude"}
              aria-label="Notes for Claude"
              maxLength={500}
              className="h-8 text-sm"
            />
            <Button size="sm" onClick={generate} className="shrink-0">
              {current ? <><RotateCw /> Regenerate</> : <><Sparkles /> Generate</>}
            </Button>
          </div>
        )
      )}
    </section>
  );
}
