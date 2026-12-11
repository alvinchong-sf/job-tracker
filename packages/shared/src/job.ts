import { z } from "zod";

// Single source of truth for enum values. The DB enums in apps/api import these,
// so the API contract, the web UI, and Postgres can't drift apart.

/** How a job ended. NULL outcome = still active on the board. */
export const JOB_OUTCOMES = ["offer", "rejected", "ghosted", "withdrawn"] as const;
/** New users start with these columns; they can rename/reorder/add later. */
export const DEFAULT_STAGES = [
  "Queued", "Applied", "Outreach", "Phone Screen", "Coding Challenge", "Onsite",
] as const;
export const REMOTE_POLICIES = ["onsite", "hybrid", "remote", "unknown"] as const;
export const EMPLOYMENT_TYPES = [
  "full_time", "part_time", "contract", "internship", "temporary", "unknown",
] as const;

export const JobOutcome = z.enum(JOB_OUTCOMES);
export type JobOutcome = z.infer<typeof JobOutcome>;

export const Stage = z.object({ id: z.uuid(), name: z.string(), position: z.number() });
export type Stage = z.infer<typeof Stage>;

export const Job = z.object({
  id: z.uuid(),
  stageId: z.uuid(),
  position: z.number(),
  outcome: JobOutcome.nullable(),
  closedAt: z.iso.datetime().nullable(),
  stageEnteredAt: z.iso.datetime(),
  sourceUrl: z.url().nullable(),
  company: z.string(),
  title: z.string(),
  location: z.string().nullable(),
  remotePolicy: z.enum(REMOTE_POLICIES),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salaryMin: z.number().int().nullable(),
  salaryMax: z.number().int().nullable(),
  salaryCurrency: z.string().length(3).nullable(),
  description: z.string(),
  notes: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Job = z.infer<typeof Job>;

/** What a board card needs, and nothing heavier (no description). */
export const JobCard = Job.pick({
  id: true, stageId: true, position: true, company: true, title: true,
  location: true, remotePolicy: true, outcome: true, stageEnteredAt: true,
});
export type JobCard = z.infer<typeof JobCard>;

export const BoardColumn = Stage.extend({
  count: z.number().int(),
  cards: z.array(JobCard),
  nextCursor: z.string().nullable(),
});
export type BoardColumn = z.infer<typeof BoardColumn>;

/** Drop a card between two neighbors (either may be absent = top/bottom of column). */
export const MoveJobInput = z.object({
  stageId: z.uuid(),
  beforeId: z.uuid().optional(), // the card that will be ABOVE it
  afterId: z.uuid().optional(),  // the card that will be BELOW it
});
export type MoveJobInput = z.infer<typeof MoveJobInput>;

export const CloseJobInput = z.object({ outcome: JobOutcome });
export type CloseJobInput = z.infer<typeof CloseJobInput>;

/** Bulk actions are all-or-nothing: one bad id and nothing changes. */
export const MAX_BULK = 100;
const JobIds = z.array(z.uuid()).min(1).max(MAX_BULK);
export const BulkMoveInput = z.object({ jobIds: JobIds, stageId: z.uuid() });
export type BulkMoveInput = z.infer<typeof BulkMoveInput>;
export const BulkCloseInput = z.object({ jobIds: JobIds, outcome: JobOutcome });
export type BulkCloseInput = z.infer<typeof BulkCloseInput>;

export const UpdateJobInput = Job.pick({
  notes: true, company: true, title: true, location: true,
}).partial();
export type UpdateJobInput = z.infer<typeof UpdateJobInput>;
