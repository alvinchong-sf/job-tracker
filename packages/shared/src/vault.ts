import { z } from "zod";

export const VAULT_KINDS = ["experience", "project", "skill", "education", "story", "other"] as const;

export const VaultEntryInput = z.object({
  kind: z.enum(VAULT_KINDS),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10_000), // markdown
});
export type VaultEntryInput = z.infer<typeof VaultEntryInput>;

export const VaultEntry = VaultEntryInput.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type VaultEntry = z.infer<typeof VaultEntry>;
