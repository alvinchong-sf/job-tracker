import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { GenerateInput } from "@jt/shared";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/http.js";
import type { JobsService } from "../jobs/index.js";
import type { VaultService } from "../vault/index.js";
import { jobs } from "../jobs/jobs.schema.js";
import { generatedDocuments } from "./generation.schema.js";
import { buildLetterPrompt, LETTER_PROMPT_VERSION } from "./generation.prompt.js";
import type { LetterWriter } from "./generation.llm.js";

type User = { id: string; name: string; isDemo: boolean };

export function createGenerationService(
  db: Db,
  deps: { jobs: JobsService; vault: VaultService; writer: LetterWriter },
  opts: { demoDailyLimit: number },
) {
  return {
    /**
     * Everything that can fail with a normal HTTP error happens here, BEFORE the
     * response starts streaming (after that, the status code is already 200).
     */
    prepare: async (user: User, jobId: string, input: GenerateInput) => {
      const job = await deps.jobs.get(user.id, jobId); // 404 if not yours
      const vault = await deps.vault.list(user.id);
      if (vault.length === 0) throw new HttpError(409, "vault_empty");

      if (user.isDemo) {
        const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(generatedDocuments)
          .innerJoin(jobs, eq(jobs.id, generatedDocuments.jobId))
          .where(and(eq(jobs.userId, user.id), isNotNull(generatedDocuments.model),
            gte(generatedDocuments.createdAt, sql`now() - interval '1 day'`)));
        if ((r?.n ?? 0) >= opts.demoDailyLimit) throw new HttpError(429, "demo_limit_reached");
      }

      // "Dumb version first": the whole vault goes in. RAG (step 6) will pick a subset here.
      const prompt = buildLetterPrompt({ candidateName: user.name, job, vault, instructions: input.instructions });
      return { jobId, prompt, vaultEntryIds: vault.map((v) => v.id) };
    },

    /** Stream the letter through onDelta; save it only if it finishes. */
    run: async (prepared: { jobId: string; prompt: { system: string; user: string }; vaultEntryIds: string[] },
      signal: AbortSignal, onDelta: (text: string) => void) => {
      const gen = deps.writer.write(prepared.prompt, signal);
      let content = "";
      let step = await gen.next();
      while (!step.done) {
        content += step.value;
        onDelta(step.value);
        step = await gen.next();
      }
      const [doc] = await db.insert(generatedDocuments).values({
        jobId: prepared.jobId, kind: "cover_letter", content: content.trim(),
        model: deps.writer.model, promptVersion: LETTER_PROMPT_VERSION,
        vaultEntryIds: prepared.vaultEntryIds, ...step.value,
      }).returning();
      return doc!;
    },

    list: async (userId: string, jobId: string) => {
      await deps.jobs.get(userId, jobId);
      return db.select().from(generatedDocuments)
        .where(and(eq(generatedDocuments.jobId, jobId), eq(generatedDocuments.kind, "cover_letter")))
        .orderBy(desc(generatedDocuments.createdAt));
    },

    /** Hand edits become a new version pointing at what they edited; history is never overwritten. */
    saveEdit: async (userId: string, documentId: string, content: string) => {
      const [base] = await db.select({ doc: generatedDocuments }).from(generatedDocuments)
        .innerJoin(jobs, eq(jobs.id, generatedDocuments.jobId))
        .where(and(eq(generatedDocuments.id, documentId), eq(jobs.userId, userId)));
      if (!base) throw new HttpError(404, "document_not_found");
      const [doc] = await db.insert(generatedDocuments).values({
        jobId: base.doc.jobId, kind: base.doc.kind, content, parentId: base.doc.id,
      }).returning();
      return doc!;
    },
  };
}
export type GenerationService = ReturnType<typeof createGenerationService>;
