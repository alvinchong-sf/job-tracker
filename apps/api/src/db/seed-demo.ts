// Creates or RESETS the demo account: wipes its data and reseeds it.
// Run locally after migrate; in prod run nightly as a Cloud Run Job so whatever
// visitors drag around or delete is back to normal by morning.
import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { JobOutcome } from "@jt/shared";
import { db } from "./client.js";
import { env } from "../lib/env.js";
import { DEMO_EMAIL } from "../modules/auth/auth.js";
import { createJobsService } from "../modules/jobs/index.js";
import { accounts, contacts, interactions, jobContacts, jobs, stageChanges, users, vaultEntries } from "./schema.js";

const day = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * day);

type Seed = {
  company: string; title: string; location: string; remote: "onsite" | "hybrid" | "remote";
  path: string[];            // stages visited, in order; last = current
  daysAgo: number[];         // when each stage was entered (same length as path)
  outcome?: JobOutcome; closedDaysAgo?: number;
  salary?: [number, number];
};
const sample: Seed[] = [
  { company: "Northwind Robotics", title: "Senior Fullstack Engineer", location: "San Francisco, CA", remote: "hybrid", path: ["Queued"], daysAgo: [1], salary: [170000, 210000] },
  { company: "Lumen Health", title: "Software Engineer, Platform", location: "Remote (US)", remote: "remote", path: ["Queued"], daysAgo: [2] },
  { company: "Cedar & Co", title: "Product Engineer", location: "Remote", remote: "remote", path: ["Queued"], daysAgo: [3] },
  { company: "Parcel & Pine", title: "Fullstack Engineer", location: "Oakland, CA", remote: "onsite", path: ["Queued", "Applied"], daysAgo: [16, 14] },
  { company: "Brightwave", title: "Frontend Engineer", location: "Remote", remote: "remote", path: ["Queued", "Applied"], daysAgo: [9, 5] },
  { company: "Harbor Freightlines", title: "Software Engineer", location: "Long Beach, CA", remote: "hybrid", path: ["Queued", "Applied"], daysAgo: [40, 38] },
  { company: "Kitestring", title: "Backend Engineer", location: "Remote", remote: "remote", path: ["Queued", "Outreach"], daysAgo: [12, 7] },
  { company: "Orbital Kitchens", title: "Software Engineer II", location: "San Jose, CA", remote: "hybrid", path: ["Queued", "Applied", "Outreach", "Phone Screen", "Onsite"], daysAgo: [24, 21, 18, 10, 2], salary: [150000, 180000] },
  { company: "Mosaic Learning", title: "Fullstack Engineer", location: "Remote", remote: "remote", path: ["Queued", "Applied", "Phone Screen", "Coding Challenge"], daysAgo: [20, 18, 9, 4] },
  { company: "Tidepool Analytics", title: "Product Engineer", location: "Remote", remote: "remote", path: ["Queued", "Applied", "Phone Screen", "Onsite"], daysAgo: [45, 43, 35, 25], outcome: "offer", closedDaysAgo: 20 },
  { company: "Gridline Energy", title: "Backend Engineer", location: "Fremont, CA", remote: "onsite", path: ["Queued", "Applied", "Phone Screen"], daysAgo: [50, 48, 40], outcome: "rejected", closedDaysAgo: 37 },
  { company: "Quill Labs", title: "Fullstack Engineer", location: "Remote", remote: "remote", path: ["Queued", "Applied"], daysAgo: [60, 58], outcome: "rejected", closedDaysAgo: 51 },
  { company: "Vantage Point", title: "Software Engineer", location: "Remote", remote: "remote", path: ["Queued", "Applied"], daysAgo: [70, 68], outcome: "ghosted", closedDaysAgo: 30 },
];

const hash = await hashPassword(env.DEMO_PASSWORD);

await db.transaction(async (tx) => {
  // Deleting the user cascades to everything it owns.
  await tx.delete(users).where(eq(users.email, DEMO_EMAIL));
  const [demo] = await tx.insert(users)
    .values({ name: "Demo User", email: DEMO_EMAIL, emailVerified: true }).returning();
  const uid = demo!.id;
  await tx.insert(accounts).values({ userId: uid, accountId: uid, providerId: "credential", password: hash });

  const stages = await createJobsService(db).createDefaultStages(uid, tx);
  const stageId = (name: string) => stages.find((s) => s.name === name)!.id;
  const posInStage = new Map<string, number>();

  const ids = new Map<string, string>();
  for (const s of sample) {
    const current = s.path.at(-1)!;
    const pos = (posInStage.get(current) ?? 0) + 1;
    posInStage.set(current, pos);
    const [job] = await tx.insert(jobs).values({
      userId: uid, company: s.company, title: s.title, location: s.location,
      remotePolicy: s.remote, employmentType: "full_time",
      salaryMin: s.salary?.[0], salaryMax: s.salary?.[1], salaryCurrency: s.salary ? "USD" : null,
      description: `${s.title} at ${s.company}. (Demo data.)`,
      stageId: stageId(current), position: pos,
      stageEnteredAt: ago(s.daysAgo.at(-1)!),
      outcome: s.outcome, closedAt: s.closedDaysAgo ? ago(s.closedDaysAgo) : null,
      createdAt: ago(s.daysAgo[0]!),
    }).returning();
    ids.set(s.company, job!.id);
    // Full history, so the timeline and funnel stats have something to show.
    await tx.insert(stageChanges).values(s.path.map((name, i) => ({
      jobId: job!.id, fromStageId: i ? stageId(s.path[i - 1]!) : null, toStageId: stageId(name),
      changedAt: ago(s.daysAgo[i]!),
    })));
    if (s.outcome) {
      await tx.insert(stageChanges).values({
        jobId: job!.id, fromStageId: stageId(current), toStageId: stageId(current),
        outcome: s.outcome, changedAt: ago(s.closedDaysAgo!),
      });
    }
  }

  await tx.insert(vaultEntries).values([
    { userId: uid, kind: "experience", title: "Fullstack Engineer, Acme (3 yrs)", body: "- Built React + TS dashboards\n- Owned Postgres schema and migrations" },
    { userId: uid, kind: "project", title: "Job tracker", body: "This app. Express, Drizzle, Claude API, pgvector." },
  ]);

  // Fictional people only.
  const orbital = ids.get("Orbital Kitchens")!;
  const [maya, dev] = await tx.insert(contacts).values([
    { userId: uid, name: "Maya Chen", company: "Orbital Kitchens", title: "Technical Recruiter", email: "maya@orbital.example" },
    { userId: uid, name: "Dev Patel", company: "Orbital Kitchens", title: "Engineering Manager", linkedinUrl: "https://www.linkedin.com/in/example-dev" },
  ]).returning();
  await tx.insert(jobContacts).values([
    { jobId: orbital, contactId: maya!.id, role: "recruiter" },
    { jobId: orbital, contactId: dev!.id, role: "hiring_manager" },
  ]);
  await tx.insert(interactions).values([
    { userId: uid, contactId: maya!.id, jobId: orbital, channel: "linkedin", direction: "outbound", summary: "Intro message about the SWE II role", occurredAt: ago(18) },
    { userId: uid, contactId: maya!.id, jobId: orbital, channel: "email", direction: "inbound", summary: "Replied, scheduled phone screen", occurredAt: ago(15) },
    { userId: uid, contactId: dev!.id, jobId: orbital, channel: "video", direction: "outbound", summary: "Onsite with the hiring manager; asked about order routing", occurredAt: ago(2), followUpAt: new Date(Date.now() + day) },
  ]);
});

console.log(`demo account reset: ${sample.length} jobs`);
await db.$client.end();
