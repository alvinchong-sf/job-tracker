import { useState } from "react";
import { useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, PenLine, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { EMPLOYMENT_TYPES, ExtractedJob, REMOTE_POLICIES } from "@jt/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCapture, useCreateJob, type CaptureResult } from "./queries";

type Step = { kind: "paste" } | { kind: "review"; capture: CaptureResult | null };

/** Paste -> Claude extracts -> you review and edit -> save to the board. */
export function AddJobDialog() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ kind: "paste" });
  const [rawText, setRawText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const capture = useCapture();

  const reset = () => { setStep({ kind: "paste" }); setRawText(""); setSourceUrl(""); capture.reset(); };
  const url = sourceUrl.trim() || undefined;
  const urlValid = !url || z.url().safeParse(url).success;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus /> Add job</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        {step.kind === "paste" ? (
          <>
            <DialogHeader>
              <DialogTitle>Add a job</DialogTitle>
              <DialogDescription>Paste the whole posting. Claude pulls out the details, then you review them.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="raw">Job posting</Label>
              <Textarea
                id="raw"
                autoFocus
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste everything: title, company, description, salary…"
                className="h-64 resize-none"
                disabled={capture.isPending}
              />
              <p className="text-xs text-muted-foreground">{rawText.length < 50 ? "At least 50 characters." : `${rawText.length.toLocaleString()} characters`}</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="url">Posting URL <span className="font-normal text-muted-foreground">(optional, catches duplicates)</span></Label>
              <Input id="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" aria-invalid={!urlValid} disabled={capture.isPending} />
            </div>
            <DialogFooter className="sm:justify-between">
              <Button variant="ghost" onClick={() => setStep({ kind: "review", capture: null })} disabled={capture.isPending}>
                <PenLine /> Enter manually
              </Button>
              <Button
                disabled={rawText.trim().length < 50 || !urlValid || capture.isPending}
                onClick={() =>
                  capture.mutate(
                    { via: "paste", rawText, sourceUrl: url },
                    {
                      onSuccess: (c) => setStep({ kind: "review", capture: c }),
                      onError: (e) => toast.error(errorMessage(e)),
                    },
                  )
                }
              >
                {capture.isPending ? <><Loader2 className="animate-spin" /> Claude is reading…</> : <><Sparkles /> Extract details</>}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <ReviewForm
            capture={step.capture}
            sourceUrl={url}
            onBack={() => setStep({ kind: "paste" })}
            onSaved={() => { setOpen(false); reset(); }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// The form edits requirements as one-per-line text; everything else is ExtractedJob as-is.
const FormSchema = ExtractedJob.extend({ requirements: z.string() });
type FormValues = z.infer<typeof FormSchema>;
const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const toNumberOrNull = (v: unknown) => (v === "" || v == null ? null : Number(v));

const EMPTY: FormValues = {
  company: "", title: "", location: null, remotePolicy: "unknown", employmentType: "unknown",
  salaryMin: null, salaryMax: null, salaryCurrency: null, description: "", requirements: "",
};

function ReviewForm({ capture, sourceUrl, onBack, onSaved }: {
  capture: CaptureResult | null; sourceUrl?: string; onBack: () => void; onSaved: () => void;
}) {
  const navigate = useNavigate();
  const create = useCreateJob();
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: capture ? { ...capture.fields, requirements: capture.fields.requirements.join("\n") } : EMPTY,
  });

  const onSubmit = handleSubmit((v) => {
    const fields = { ...v, requirements: v.requirements.split("\n").map((s) => s.trim()).filter(Boolean) };
    create.mutate(
      { fields, captureId: capture?.captureId, sourceUrl },
      {
        onSuccess: (job) => {
          toast.success(`${job.title} at ${job.company} added to the board`);
          onSaved();
          navigate("/");
        },
        onError: (e) => {
          const existing = e instanceof ApiError && (e.details as { jobId?: string } | undefined)?.jobId;
          toast.error(errorMessage(e), existing ? { action: { label: "Open it", onClick: () => { onSaved(); navigate(`/jobs/${existing}`); } } } : undefined);
        },
      },
    );
  });

  const field = (name: keyof FormValues) => ({ id: name, "aria-invalid": !!errors[name] });

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{capture ? "Check what Claude found" : "Enter the details"}</DialogTitle>
        <DialogDescription>
          {capture?.deduped ? "You've pasted this before, so this is the earlier extraction (no new AI call). " : ""}
          Fix anything that's off, then save.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Company" error={errors.company?.message}><Input {...field("company")} {...register("company")} /></Field>
        <Field label="Title" error={errors.title?.message}><Input {...field("title")} {...register("title")} /></Field>
        <Field label="Location"><Input {...field("location")} placeholder="Not stated" {...register("location", { setValueAs: blankToNull })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Work style"><Select {...field("remotePolicy")} {...register("remotePolicy")} options={REMOTE_POLICIES} /></Field>
          <Field label="Type"><Select {...field("employmentType")} {...register("employmentType")} options={EMPLOYMENT_TYPES} /></Field>
        </div>
        <div className="grid grid-cols-[1fr_1fr_5rem] gap-3 sm:col-span-2">
          <Field label="Salary min" error={errors.salaryMin?.message}><Input type="number" {...field("salaryMin")} {...register("salaryMin", { setValueAs: toNumberOrNull })} /></Field>
          <Field label="Salary max" error={errors.salaryMax?.message}><Input type="number" {...field("salaryMax")} {...register("salaryMax", { setValueAs: toNumberOrNull })} /></Field>
          <Field label="Currency" error={errors.salaryCurrency?.message}><Input maxLength={3} placeholder="USD" className="uppercase" {...field("salaryCurrency")} {...register("salaryCurrency", { setValueAs: (v) => blankToNull(typeof v === "string" ? v.toUpperCase() : v) })} /></Field>
        </div>
      </div>
      <Field label="Requirements (one per line)"><Textarea className="h-24" {...field("requirements")} {...register("requirements")} /></Field>
      <Field label="Description" error={errors.description?.message}><Textarea className="h-40" {...field("description")} {...register("description")} /></Field>

      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="ghost" onClick={onBack}>Back</Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Loader2 className="animate-spin" />} Save to board
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactElement<{ id?: string }> }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={children.props.id}>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

const pretty = (s: string) => s.replace("_", " ").replace(/^\w/, (c) => c.toUpperCase());
function Select({ options, className, ...props }: React.ComponentProps<"select"> & { options: readonly string[] }) {
  return (
    <select
      className={cn("h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      {options.map((o) => <option key={o} value={o}>{pretty(o)}</option>)}
    </select>
  );
}
