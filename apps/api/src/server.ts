// Composition root: the only place that knows how modules plug together.
import { createApp } from "./app.js";
import { db } from "./db/client.js";
import { env } from "./lib/env.js";
import { createAuth } from "./modules/auth/index.js";
import { createJobsService } from "./modules/jobs/index.js";
import {
  createClaudeExtractor, createExtractionService, createFakeExtractor,
} from "./modules/extraction/index.js";
import { createVaultService } from "./modules/vault/index.js";
import { createClaudeWriter, createFakeWriter, createGenerationService } from "./modules/generation/index.js";

const jobs = createJobsService(db);
const llm = env.ANTHROPIC_API_KEY
  ? createClaudeExtractor(env.ANTHROPIC_API_KEY, env.EXTRACTION_MODEL)
  : createFakeExtractor();
if (llm.model === "fake") console.warn("ANTHROPIC_API_KEY not set: using the FAKE extractor");

const auth = createAuth(db, { onUserCreated: (userId) => jobs.createDefaultStages(userId) });
const extraction = createExtractionService(db, llm, { demoDailyLimit: env.DEMO_DAILY_EXTRACTIONS });
const vault = createVaultService(db);
const writer = env.ANTHROPIC_API_KEY ? createClaudeWriter(env.ANTHROPIC_API_KEY, env.GENERATION_MODEL) : createFakeWriter();
const generation = createGenerationService(db, { jobs, vault, writer }, { demoDailyLimit: env.DEMO_DAILY_GENERATIONS });

const server = createApp(db, auth, { jobs, extraction, vault, generation }).listen(env.PORT, () =>
  console.log(`api listening on :${env.PORT} (extraction: ${llm.model}, letters: ${writer.model})`),
);

// Cloud Run sends SIGTERM before stopping an instance; `docker compose down` does too.
process.on("SIGTERM", () => server.close(() => db.$client.end()));
