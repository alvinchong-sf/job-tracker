import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import type { Db } from "../../db/client.js";
import { env } from "../../lib/env.js";
import { accounts, sessions, users, verifications } from "./auth.schema.js";

export const DEMO_EMAIL = "demo@jobtracker.demo";

/**
 * Option A: no public signups.
 *  - You sign in with Google; any other Google account is refused.
 *  - Visitors use the demo button, which signs in a pre-seeded demo user.
 *  - Email/password is on ONLY so the demo user can sign in; signups are disabled.
 */
/** Side effects other modules want on signup, injected so auth doesn't import them. */
export type AuthHooks = { onUserCreated?: (userId: string) => Promise<unknown> };

export function createAuth(db: Db, hooks: AuthHooks = {}) {
  const allowed = new Set([env.OWNER_EMAIL.toLowerCase(), DEMO_EMAIL]);

  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    basePath: "/api/auth",
    trustedOrigins: [env.WEB_ORIGIN],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true, disableSignUp: true },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
        : {}, // no creds locally? Google button just won't work; demo login still does
    databaseHooks: {
      user: {
        create: {
          // The allowlist. Runs for every new user, whatever the login method.
          before: async (user) => allowed.has(user.email.toLowerCase()),
          after: async (user) => void (await hooks.onUserCreated?.(user.id)),
        },
      },
    },
    rateLimit: { enabled: true, window: 60, max: 30 },
  });
}
export type Auth = ReturnType<typeof createAuth>;
