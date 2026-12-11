# job-tracker

```
apps/
  api/                     Express + Drizzle (modular monolith)
    src/
      db/                  client.ts, schema.ts (barrel), columns.ts (shared helpers)
      modules/
        jobs/              users + jobs tables, CRUD          (core; no deps)
        extraction/        captures + extractions             (-> jobs)
        vault/             career vault entries               (-> jobs.users)
        generation/        generated_documents                (-> jobs, vault)
        contacts/          contacts, job_contacts, interactions (-> jobs)
        embeddings/        empty until step 6                 (-> vault)
      lib/                 anthropic.ts, env.ts
    drizzle/               committed migrations
  web/                     React + Vite (step 3)
  extension/               WXT (step 5)
packages/
  shared/                  Zod API contracts + enums (no Drizzle, no Node deps)
infra/terraform/           step 4
.github/workflows/         step 4
```

Module rules: import other modules only via their `index.ts`. A `*.schema.ts`
may import another module's table only to declare an FK. Dependencies point
one way: jobs <- extraction/vault <- generation <- embeddings.

## Run (only Docker needed)
```bash
docker compose up --build
curl localhost:3000/health      # {"ok":true}
curl -c jar -X POST localhost:3000/api/demo/login && curl -b jar localhost:3000/api/me

# PostgreSQL connection
docker compose exec db psql -U jt

# UI - Web
http://localhost:5173/
```
Starts Postgres, waits until it is healthy, applies migrations, resets the demo
account, then starts the API with hot reload (edit `apps/api/src`, it restarts in the container).
`docker compose down` stops it; add `-v` to wipe the database.

## Run without Docker for the API (faster loop on your Mac)
```
pnpm install
docker compose up -d db
DATABASE_URL=postgres://jt:jt@localhost:5432/jt pnpm --filter @jt/api db:migrate
DATABASE_URL=postgres://jt:jt@localhost:5432/jt pnpm --filter @jt/api dev
```

## Auth (no public signups)
- **You:** Google sign-in, allowed only for `OWNER_EMAIL`. Any other Google account is refused.
  Set `GOOGLE_CLIENT_ID/SECRET` in `.env` to use it locally (redirect URI:
  `http://localhost:3000/api/auth/callback/google`).
- **Visitors:** `POST /api/demo/login` signs in a seeded demo user. Its password
  (`DEMO_PASSWORD`) lives only on the server. `pnpm db:seed` resets it (nightly job in prod).
- Email/password signup is disabled; the credential provider exists only for the demo user.
- In prod: a real `BETTER_AUTH_SECRET` and `DEMO_PASSWORD` (`openssl rand -base64 32`) in Secret Manager.

## API (all under /api, session required)
| Method | Path | What |
|---|---|---|
| POST | `/captures` | `{ rawText, sourceUrl?, via }` -> save raw text, Claude extracts, returns `{ captureId, fields, deduped }` for review |
| POST | `/captures/:id/reextract` | Re-run extraction on stored raw text |
| POST | `/jobs` | `{ fields, captureId?, sourceUrl?, stageId? }` -> card at top of first column (409 if URL already saved) |
| GET | `/board` | Columns with counts + first 25 light cards each |
| GET | `/board/stages/:id/cards?cursor=` | "Load more" for one column |
| PATCH | `/jobs/:id/move` | `{ stageId, beforeId?, afterId? }` drag and drop |
| POST | `/jobs/:id/close` | `{ outcome: offer, rejected, ghosted or withdrawn }` -> leaves board |
| GET | `/jobs/archive?cursor=` | Closed jobs, newest first |
| GET | `/jobs/:id`, `/jobs/:id/history` | Full job, stage timeline |
| POST | `/jobs/bulk/move`, `/jobs/bulk/close` | `{ jobIds, stageId }` / `{ jobIds, outcome }`, all-or-nothing, max 100 |
| GET, POST, PUT, DELETE | `/vault`, `/vault/:id` | Career vault entries (the only facts letters may use) |
| POST | `/jobs/:id/cover-letters` | `{ instructions? }` -> streams NDJSON: `delta`... then `done` (or `error`) |
| GET | `/jobs/:id/cover-letters` | Every version, newest first |
| POST | `/documents/:id/edits` | `{ content }` -> your edit saved as a new version |

Extraction uses `claude-haiku-5-5` (`EXTRACTION_MODEL`); cover letters use `claude-sonnet-5-5`
(`GENERATION_MODEL`). The demo account is capped at `DEMO_DAILY_EXTRACTIONS` (25) and
`DEMO_DAILY_GENERATIONS` (10) per day. Without `ANTHROPIC_API_KEY`, local runs use fakes.

## Schema changes
Edit a `*.schema.ts`, then `pnpm db:generate` (writes new SQL to `apps/api/drizzle`,
commit it). `docker compose up` applies it on the next start.

## Prod image
`docker build -f apps/api/Dockerfile --target prod .` gives node + bundled JS + SQL only.
Migrations: `node dist/db/migrate.js` (Cloud Run Job, step 4).
