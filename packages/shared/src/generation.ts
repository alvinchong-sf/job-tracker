import { z } from "zod";

export const DOCUMENT_KINDS = ["cover_letter", "resume"] as const;

export const GeneratedDocument = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  kind: z.enum(DOCUMENT_KINDS),
  content: z.string(),
  parentId: z.uuid().nullable(),   // set on hand edits: the version it was edited from
  model: z.string().nullable(),    // null = written/edited by you
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  createdAt: z.iso.datetime(),
});
export type GeneratedDocument = z.infer<typeof GeneratedDocument>;

/** Optional nudges for a (re)generation: "more concise", "mention my restaurant years". */
export const GenerateInput = z.object({ instructions: z.string().trim().max(500).optional() });
export type GenerateInput = z.infer<typeof GenerateInput>;

export const SaveEditInput = z.object({ content: z.string().trim().min(1).max(20_000) });
export type SaveEditInput = z.infer<typeof SaveEditInput>;

/**
 * The generate endpoint streams newline-delimited JSON, one event per line:
 *   {"type":"delta","text":"Dear "}            ... many of these
 *   {"type":"done","document":{...}}           once, at the end
 *   {"type":"error","code":"..."}              instead of done, if it fails mid-stream
 */
export type GenerationEvent =
  | { type: "delta"; text: string }
  | { type: "done"; document: GeneratedDocument }
  | { type: "error"; code: string };
