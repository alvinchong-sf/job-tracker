import { drizzle } from "drizzle-orm/node-postgres";
import { env } from "../lib/env.js";
import * as schema from "./schema.js";

export const db = drizzle(env.DATABASE_URL, { schema, casing: "snake_case" });
export type Db = typeof db;
