// Barrel for the runtime client (relational queries need every table).
// drizzle-kit uses the glob in drizzle.config.ts instead.
export * from "../modules/auth/auth.schema.js";
export * from "../modules/jobs/jobs.schema.js";
export * from "../modules/extraction/extraction.schema.js";
export * from "../modules/vault/vault.schema.js";
export * from "../modules/generation/generation.schema.js";
export * from "../modules/contacts/contacts.schema.js";
