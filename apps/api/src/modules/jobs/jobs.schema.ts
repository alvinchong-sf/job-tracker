import { doublePrecision, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { EMPLOYMENT_TYPES, JOB_OUTCOMES, REMOTE_POLICIES } from "@jt/shared";
import { createdAt, id, updatedAt } from "../../db/columns.js";
import { users } from "../auth/auth.schema.js";

export const jobOutcome = pgEnum("job_outcome", JOB_OUTCOMES);
export const remotePolicy = pgEnum("remote_policy", REMOTE_POLICIES);
export const employmentType = pgEnum("employment_type", EMPLOYMENT_TYPES);

/** Board columns. A table, not an enum, so they're editable from the UI without a migration. */
export const stages = pgTable(
  "stages",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: doublePrecision().notNull(), // column order, left to right
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.userId, t.name), index().on(t.userId, t.position)],
);

// Every owned row carries user_id: the demo user and you never see each other's data.
export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    // Soft link to the capture this job was built from. No FK on purpose:
    // jobs must not depend on the extraction module's tables.
    captureId: uuid(),
    // Deleting a stage that still has jobs is refused; move them first.
    stageId: uuid().notNull().references(() => stages.id, { onDelete: "restrict" }),
    // Fractional order within a column: dropping between 1 and 2 gives 1.5 (one-row update).
    position: doublePrecision().notNull(),
    stageEnteredAt: timestamp({ withTimezone: true }).notNull().defaultNow(), // "12 days in Applied"
    // NULL = active on the board. Set = archived (keeps stage_id: "rejected after Onsite").
    outcome: jobOutcome(),
    closedAt: timestamp({ withTimezone: true }),
    sourceUrl: text(),
    company: text().notNull(),
    title: text().notNull(),
    location: text(),
    remotePolicy: remotePolicy().notNull().default("unknown"),
    employmentType: employmentType().notNull().default("unknown"),
    salaryMin: integer(),
    salaryMax: integer(),
    salaryCurrency: text(),
    description: text().notNull(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // The board query: active cards per column, in order.
    index("jobs_board_idx").on(t.userId, t.stageId, t.position).where(sql`${t.outcome} is null`),
    // The archive query: keyset pagination over closed jobs, newest first.
    index("jobs_archive_idx").on(t.userId, t.outcome, t.closedAt.desc(), t.id).where(sql`${t.outcome} is not null`),
    // Same posting saved twice -> conflict (NULL urls are allowed to repeat).
    uniqueIndex().on(t.userId, t.sourceUrl).where(sql`${t.sourceUrl} is not null`),
  ],
);

/** One row per move or close. Powers the timeline, days-in-stage, and funnel stats. */
export const stageChanges = pgTable(
  "stage_changes",
  {
    id: id(),
    jobId: uuid().notNull().references(() => jobs.id, { onDelete: "cascade" }),
    fromStageId: uuid().references(() => stages.id, { onDelete: "set null" }), // null = just created
    toStageId: uuid().references(() => stages.id, { onDelete: "set null" }),
    outcome: jobOutcome(), // set when this change closed the job
    changedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.jobId, t.changedAt)],
);
