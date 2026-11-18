CREATE TYPE "public"."job_outcome" AS ENUM('offer', 'rejected', 'ghosted', 'withdrawn');--> statement-breakpoint
CREATE TABLE "stage_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"from_stage_id" uuid,
	"to_stage_id" uuid,
	"outcome" "job_outcome",
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "jobs_user_id_status_index";--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "stage_id" uuid;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "position" double precision;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "stage_entered_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "outcome" "job_outcome";--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
-- ── Hand-written backfill (drizzle-kit can't know how old rows map to new columns) ──
-- 1. Default board columns for every existing user (keep in sync with DEFAULT_STAGES).
INSERT INTO "stages" ("user_id", "name", "position")
SELECT u.id, s.name, s.pos
FROM "users" u
CROSS JOIN (VALUES ('Queued', 1), ('Applied', 2), ('Outreach', 3), ('Phone Screen', 4),
                   ('Coding Challenge', 5), ('Onsite', 6)) AS s(name, pos);--> statement-breakpoint
-- 2. Old status -> (stage, outcome). Closed jobs keep the stage they ended in.
UPDATE "jobs" j SET
  "stage_id" = st.id,
  "outcome" = m.outcome::"job_outcome",
  "closed_at" = CASE WHEN m.outcome IS NOT NULL THEN j.updated_at END,
  "stage_entered_at" = j.updated_at
FROM (VALUES ('saved', 'Queued', NULL), ('applied', 'Applied', NULL),
             ('interviewing', 'Phone Screen', NULL), ('offer', 'Onsite', 'offer'),
             ('rejected', 'Applied', 'rejected'), ('archived', 'Queued', 'withdrawn'))
     AS m(status, stage, outcome),
     "stages" st
WHERE j.status::text = m.status AND st.user_id = j.user_id AND st.name = m.stage;--> statement-breakpoint
-- 3. Order within each column by when the job was created.
UPDATE "jobs" j SET "position" = r.rn
FROM (SELECT id, row_number() OVER (PARTITION BY stage_id ORDER BY created_at) AS rn FROM "jobs") r
WHERE j.id = r.id;--> statement-breakpoint
-- 4. Seed history so existing jobs have a timeline entry.
INSERT INTO "stage_changes" ("job_id", "to_stage_id", "outcome", "changed_at")
SELECT id, stage_id, outcome, updated_at FROM "jobs";--> statement-breakpoint
-- 5. Now every row has values; enforce them.
ALTER TABLE "jobs" ALTER COLUMN "stage_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "jobs" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
-- ── End backfill ──

ALTER TABLE "stage_changes" ADD CONSTRAINT "stage_changes_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stage_changes" ADD CONSTRAINT "stage_changes_from_stage_id_stages_id_fk" FOREIGN KEY ("from_stage_id") REFERENCES "public"."stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stage_changes" ADD CONSTRAINT "stage_changes_to_stage_id_stages_id_fk" FOREIGN KEY ("to_stage_id") REFERENCES "public"."stages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stage_changes_job_id_changed_at_index" ON "stage_changes" USING btree ("job_id","changed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stages_user_id_name_index" ON "stages" USING btree ("user_id","name");--> statement-breakpoint
CREATE INDEX "stages_user_id_position_index" ON "stages" USING btree ("user_id","position");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_board_idx" ON "jobs" USING btree ("user_id","stage_id","position") WHERE "jobs"."outcome" is null;--> statement-breakpoint
CREATE INDEX "jobs_archive_idx" ON "jobs" USING btree ("user_id","outcome","closed_at" DESC NULLS LAST,"id") WHERE "jobs"."outcome" is not null;--> statement-breakpoint
ALTER TABLE "jobs" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "jobs" DROP COLUMN "applied_at";--> statement-breakpoint
DROP TYPE "public"."job_status";