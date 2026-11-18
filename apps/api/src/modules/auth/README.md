# auth

Owns the users, sessions, accounts and verifications tables (Better Auth's shape). Every other
module's `user_id` points here, so this is the root of the dependency graph.

Later:
- Extension auth: `better-auth/plugins/bearer` (token instead of cookie).
- Email verification / password reset, if public signups ever happen: set
  `sendResetPassword` / `emailVerification` and add an email provider.
- Behind Cloud Run, set `advanced.ipAddress` so the rate limiter sees real client IPs
  (it currently warns and uses one shared bucket).
