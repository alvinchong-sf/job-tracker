import express, { type ErrorRequestHandler, type Express } from "express";
import { toNodeHandler } from "better-auth/node";
import { sql } from "drizzle-orm";
import type { Db } from "./db/client.js";
import { HttpError } from "./lib/http.js";
import { demoRouter, requireAuth, type Auth } from "./modules/auth/index.js";
import { jobsRouter, type JobsService } from "./modules/jobs/index.js";
import { extractionRouter, type ExtractionService } from "./modules/extraction/index.js";
import { vaultRouter, type VaultService } from "./modules/vault/index.js";
import { generationRouter, type GenerationService } from "./modules/generation/index.js";

export type Services = { jobs: JobsService; extraction: ExtractionService; vault: VaultService; generation: GenerationService };

export function createApp(db: Db, auth: Auth, services: Services): Express {
  const app = express();

  // Better Auth parses its own bodies, so it must be mounted BEFORE express.json().
  // Express 5 wildcard syntax: "*splat", not "*".
  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.use(express.json({ limit: "1mb" })); // page captures can be big

  app.get("/health", async (_req, res) => {
    await db.execute(sql`select 1`);
    res.json({ ok: true });
  });
  app.use("/api/demo", demoRouter(auth));

  // Everything below requires a session.
  app.use("/api", requireAuth(auth));
  app.get("/api/me", (req, res) => void res.json(req.user));
  app.use("/api", jobsRouter(services.jobs));
  app.use("/api", extractionRouter(services.extraction));
  app.use("/api", vaultRouter(services.vault));
  app.use("/api", generationRouter(services.generation));

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.code, details: err.details });
    if (err?.type === "entity.too.large") return void res.status(413).json({ error: "payload_too_large" });
    console.error(err);
    res.status(500).json({ error: "internal_error" });
  };
  app.use(onError);
  return app;
}
