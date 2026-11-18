import { index, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "../auth/auth.schema.js";
import { createdAt, id, updatedAt } from "../../db/columns.js";

export const vaultKind = pgEnum("vault_kind", [
  "experience", "project", "skill", "education", "story", "other",
]);

/**
 * Career vault: the source material for cover letters. Step 3 pastes all of it
 * into the prompt; step 6 chunks + embeds it (embeddings module, separate table).
 */
export const vaultEntries = pgTable(
  "vault_entries",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: vaultKind().notNull(),
    title: text().notNull(),
    body: text().notNull(), // markdown
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);
