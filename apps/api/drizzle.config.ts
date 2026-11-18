import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  // Glob, not the barrel: drizzle-kit discovers every module's tables.
  schema: "./src/modules/*/*.schema.ts",
  out: "./drizzle",
  casing: "snake_case", // camelCase in TS -> snake_case in Postgres
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://jt:jt@localhost:5432/jt" },
  strict: true,
});
