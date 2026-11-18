// Applies committed SQL in ./drizzle. Runs as a one-shot container locally and
// as a Cloud Run Job (or pre-deploy CI step) in prod, never on API boot,
// so two API instances starting at once can't race on migrations.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./client.js";

await migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? "./drizzle" });
console.log("migrations applied");
await db.$client.end();
