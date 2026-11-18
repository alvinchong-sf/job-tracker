import { createHash } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { EXTRACTION_SCHEMA_VERSION, ExtractedJob, type CaptureInput } from "@jt/shared";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/http.js";
import { captures, extractions } from "./extraction.schema.js";
import { PROMPT_VERSION, type JobExtractor } from "./extraction.llm.js";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function createExtractionService(db: Db, llm: JobExtractor, opts: { demoDailyLimit: number }) {
  /** Run the LLM on a stored capture and record the attempt, success or not. */
  async function runExtraction(captureId: string, rawText: string) {
    const base = { captureId, model: llm.model, promptVersion: PROMPT_VERSION, schemaVersion: EXTRACTION_SCHEMA_VERSION };
    let out;
    try {
      out = await llm.extract(rawText);
    } catch (err) {
      await db.insert(extractions).values({ ...base, status: "failed", error: `llm_error: ${(err as Error).message}` });
      throw new HttpError(502, "extraction_failed", { captureId });
    }
    // Never trust model output either: it must pass the same Zod schema.
    const parsed = ExtractedJob.safeParse(out.input);
    const tokens = { inputTokens: out.inputTokens, outputTokens: out.outputTokens };
    if (!parsed.success) {
      await db.insert(extractions).values({ ...base, ...tokens, status: "failed", error: JSON.stringify(parsed.error.issues).slice(0, 4000) });
      throw new HttpError(422, "extraction_invalid", { captureId });
    }
    const [row] = await db.insert(extractions).values({ ...base, ...tokens, status: "succeeded", result: parsed.data }).returning();
    return row!;
  }

  return {
    /**
     * Save raw text, extract fields, return them for review. Nothing goes on the
     * board yet: the client shows the editable preview, then calls POST /api/jobs.
     */
    capture: async (user: { id: string; isDemo: boolean }, input: CaptureInput) => {
      const contentHash = sha256(input.rawText);

      // Same text again (double-click, re-paste): reuse the last good extraction, no LLM cost.
      const [prev] = await db
        .select({ captureId: captures.id, extractionId: extractions.id, fields: extractions.result })
        .from(captures)
        .innerJoin(extractions, and(eq(extractions.captureId, captures.id), eq(extractions.status, "succeeded")))
        .where(and(eq(captures.userId, user.id), eq(captures.contentHash, contentHash)))
        .orderBy(desc(extractions.createdAt)).limit(1);
      if (prev?.fields) return { ...prev, fields: prev.fields, deduped: true };

      // Demo visitors share one account; cap their spend per day.
      if (user.isDemo) {
        const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(extractions)
          .innerJoin(captures, eq(captures.id, extractions.captureId))
          .where(and(eq(captures.userId, user.id), gte(extractions.createdAt, sql`now() - interval '1 day'`)));
        if ((r?.n ?? 0) >= opts.demoDailyLimit) throw new HttpError(429, "demo_limit_reached");
      }

      const [cap] = await db.insert(captures).values({
        userId: user.id, via: input.via, sourceUrl: input.sourceUrl, rawText: input.rawText, contentHash,
      }).returning();
      const ex = await runExtraction(cap!.id, input.rawText);
      return { captureId: cap!.id, extractionId: ex.id, fields: ex.result!, deduped: false };
    },

    /** Re-run on a stored capture (new prompt, new schema version, new model). */
    reextract: async (userId: string, captureId: string) => {
      const [cap] = await db.select().from(captures).where(and(eq(captures.id, captureId), eq(captures.userId, userId)));
      if (!cap) throw new HttpError(404, "capture_not_found");
      const ex = await runExtraction(cap.id, cap.rawText);
      return { captureId: cap.id, extractionId: ex.id, fields: ex.result!, deduped: false };
    },
  };
}
export type ExtractionService = ReturnType<typeof createExtractionService>;
