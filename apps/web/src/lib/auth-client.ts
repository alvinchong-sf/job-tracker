import { createAuthClient } from "better-auth/react";

// Talks to /api/auth/* on the same origin (proxied to the API in dev).
export const authClient = createAuthClient({ baseURL: window.location.origin });
