import { z } from "zod";

/** A person's part in a specific job's pipeline (the same person can differ per job). */
export const CONTACT_ROLES = [
  "recruiter", "hiring_manager", "interviewer", "referral", "peer", "other",
] as const;
export const INTERACTION_CHANNELS = [
  "email", "linkedin", "phone", "video", "in_person", "other",
] as const;
export const INTERACTION_DIRECTIONS = ["outbound", "inbound"] as const;

export const Contact = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  company: z.string().nullable(),
  title: z.string().nullable(),
  email: z.email().nullable(),
  phone: z.string().nullable(),
  linkedinUrl: z.url().nullable(),
  notes: z.string().nullable(),
});
export type Contact = z.infer<typeof Contact>;

export const LogInteractionInput = z.object({
  contactId: z.uuid(),
  jobId: z.uuid().optional(),
  channel: z.enum(INTERACTION_CHANNELS),
  direction: z.enum(INTERACTION_DIRECTIONS),
  summary: z.string().min(1),
  occurredAt: z.iso.datetime().optional(),
  followUpAt: z.iso.datetime().optional(),
});
export type LogInteractionInput = z.infer<typeof LogInteractionInput>;
