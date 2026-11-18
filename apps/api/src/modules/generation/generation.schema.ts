import { index, integer, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { jobs } from "../jobs/jobs.schema.js";
import { createdAt, id } from "../../db/columns.js";

export const documentKind = pgEnum("document_kind", ["cover_letter", "resume"]);

/** Every generation is kept; "regenerate" inserts a new row. Latest = max(created_at). */
export const generatedDocuments = pgTable(
  "generated_documents",
  {
    id: id(),
    jobId: uuid().notNull().references(() => jobs.id, { onDelete: "cascade" }),
    kind: documentKind().notNull(),
    content: text().notNull(),
    // Hand edits saved as a child row pointing at what they edited.
    parentId: uuid(),
    model: text(), // null for user edits
    promptVersion: integer(),
    // Which vault entries fed the prompt: lets you compare paste-all vs RAG later.
    vaultEntryIds: uuid().array(),
    inputTokens: integer(),
    outputTokens: integer(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.jobId, t.kind, t.createdAt)],
);
