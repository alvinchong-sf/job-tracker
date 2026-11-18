import { z } from "zod";
import { EMPLOYMENT_TYPES, REMOTE_POLICIES } from "./job.js";

/** What the extension / paste box sends. Page text is UNTRUSTED input. */
export const CaptureInput = z.object({
  rawText: z.string().min(50).max(200_000),
  sourceUrl: z.url().optional(),
  via: z.enum(["paste", "extension"]),
});
export type CaptureInput = z.infer<typeof CaptureInput>;

/**
 * Doubles as (1) the Claude tool input_schema via z.toJSONSchema(), and
 * (2) the editable form the extension popup / web shows before saving.
 * Bump EXTRACTION_SCHEMA_VERSION whenever this shape changes.
 */
export const EXTRACTION_SCHEMA_VERSION = 1;
const Salary = z.number().int().min(0).max(10_000_000).describe("Yearly amount, whole units");
export const ExtractedJob = z.object({
  company: z.string(),
  title: z.string(),
  location: z.string().nullable(),
  remotePolicy: z.enum(REMOTE_POLICIES),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salaryMin: Salary.nullable(),
  salaryMax: Salary.nullable(),
  salaryCurrency: z.string().length(3).nullable(),
  description: z.string().describe("The job description, cleaned of page chrome"),
  requirements: z.array(z.string()).describe("Bulleted must-haves"),
});
export type ExtractedJob = z.infer<typeof ExtractedJob>;
