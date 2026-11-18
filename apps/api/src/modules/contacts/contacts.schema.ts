import { index, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { CONTACT_ROLES, INTERACTION_CHANNELS, INTERACTION_DIRECTIONS } from "@jt/shared";
import { users } from "../auth/auth.schema.js";
import { jobs } from "../jobs/jobs.schema.js";
import { createdAt, id, updatedAt } from "../../db/columns.js";

export const contactRole = pgEnum("contact_role", CONTACT_ROLES);
export const interactionChannel = pgEnum("interaction_channel", INTERACTION_CHANNELS);
export const interactionDirection = pgEnum("interaction_direction", INTERACTION_DIRECTIONS);

/**
 * People, independent of any job: a recruiter can pitch you three roles, and you
 * can reach out to someone before a posting even exists.
 */
export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    company: text(), // free text: they may change jobs, or the company isn't in jobs yet
    title: text(),
    email: text(),
    phone: text(),
    linkedinUrl: text(),
    notes: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.userId),
    // Same email twice for one user = probably the same person.
    uniqueIndex("contacts_user_id_email_lower_unique").on(t.userId, sql`lower(${t.email})`).where(sql`${t.email} is not null`),
  ],
);

/** Who's involved in which job, and as what. Deleting a job unlinks; the person stays. */
export const jobContacts = pgTable(
  "job_contacts",
  {
    jobId: uuid().notNull().references(() => jobs.id, { onDelete: "cascade" }),
    contactId: uuid().notNull().references(() => contacts.id, { onDelete: "cascade" }),
    role: contactRole().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.contactId] }), index().on(t.contactId)],
);

/**
 * Outreach + conversation log. "Awaiting reply" = latest row is outbound.
 * follow_up_at powers a "follow-ups due" list.
 */
export const interactions = pgTable(
  "interactions",
  {
    id: id(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    contactId: uuid().notNull().references(() => contacts.id, { onDelete: "cascade" }),
    jobId: uuid().references(() => jobs.id, { onDelete: "set null" }), // optional: cold outreach has no job
    channel: interactionChannel().notNull(),
    direction: interactionDirection().notNull(),
    summary: text().notNull(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    followUpAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.contactId, t.occurredAt),
    index().on(t.userId, t.followUpAt).where(sql`${t.followUpAt} is not null`),
  ],
);
