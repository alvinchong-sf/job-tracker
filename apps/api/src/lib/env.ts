import { z } from "zod";

// Fail fast at boot instead of at the first query.
export const env = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().default(3000),
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32, "generate one: openssl rand -base64 32"),
    BETTER_AUTH_URL: z.url().default("http://localhost:3000"), // where the API is reachable
    WEB_ORIGIN: z.url().default("http://localhost:5173"),     // Vite dev server
    OWNER_EMAIL: z.email(),                                    // the one Google account allowed in
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    DEMO_PASSWORD: z.string().min(24), // never shown to anyone; only the server uses it
    ANTHROPIC_API_KEY: z.string().optional(),
    EXTRACTION_MODEL: z.string().default("claude-haiku-5-5"), // cheap + fast; extraction is its job
    DEMO_DAILY_EXTRACTIONS: z.coerce.number().int().default(25),
    GENERATION_MODEL: z.string().default("claude-sonnet-5-5"), // writing quality matters more here
    DEMO_DAILY_GENERATIONS: z.coerce.number().int().default(10),
  })
  // No key in production is a misconfiguration, not a reason to silently fake.
  .refine((e) => e.NODE_ENV !== "production" || !!e.ANTHROPIC_API_KEY, {
    message: "ANTHROPIC_API_KEY is required in production", path: ["ANTHROPIC_API_KEY"],
  })
  .parse(process.env);
