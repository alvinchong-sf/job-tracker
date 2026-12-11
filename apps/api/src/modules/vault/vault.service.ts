import { and, asc, eq } from "drizzle-orm";
import type { VaultEntryInput } from "@jt/shared";
import type { Db } from "../../db/client.js";
import { HttpError } from "../../lib/http.js";
import { vaultEntries } from "./vault.schema.js";

export function createVaultService(db: Db) {
  return {
    list: (userId: string) =>
      db.select().from(vaultEntries).where(eq(vaultEntries.userId, userId))
        .orderBy(asc(vaultEntries.kind), asc(vaultEntries.createdAt)),

    create: async (userId: string, input: VaultEntryInput) =>
      (await db.insert(vaultEntries).values({ ...input, userId }).returning())[0]!,

    update: async (userId: string, id: string, input: VaultEntryInput) => {
      const [row] = await db.update(vaultEntries).set(input)
        .where(and(eq(vaultEntries.id, id), eq(vaultEntries.userId, userId))).returning();
      if (!row) throw new HttpError(404, "vault_entry_not_found");
      return row;
    },

    remove: async (userId: string, id: string) => {
      const [row] = await db.delete(vaultEntries)
        .where(and(eq(vaultEntries.id, id), eq(vaultEntries.userId, userId))).returning({ id: vaultEntries.id });
      if (!row) throw new HttpError(404, "vault_entry_not_found");
    },
  };
}
export type VaultService = ReturnType<typeof createVaultService>;
