import { index, integer, jsonb, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import type { ExtractedJob } from "@jt/shared";
import { users } from "../auth/auth.schema.js";
import { createdAt, id } from "../../db/columns.js";

export const captureVia = pgEnum("capture_via", ["paste", "extension"]);
export const extractionStatus = pgEnum("extraction_status", ["pending", "succeeded", "failed"]);

/** Raw page text, kept forever so new fields can be re-extracted later. */
export const captures = pgTable(
  "captures",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    via: captureVia().notNull(),
    sourceUrl: text(),
    rawText: text().notNull(),
    contentHash: text().notNull(), // sha256(rawText): dedupe identical captures
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.contentHash)],
);

/** One row per LLM run. Re-extraction = a new row, never an overwrite. */
export const extractions = pgTable(
  "extractions",
  {
    id: id(),
    captureId: uuid().notNull().references(() => captures.id, { onDelete: "cascade" }),
    status: extractionStatus().notNull().default("pending"),
    model: text().notNull(),
    promptVersion: integer().notNull(),
    schemaVersion: integer().notNull(), // EXTRACTION_SCHEMA_VERSION at run time
    result: jsonb().$type<ExtractedJob>(),
    error: text(),
    inputTokens: integer(),
    outputTokens: integer(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.captureId)],
);
