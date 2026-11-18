import { Router, type RequestHandler } from "express";
type ExpressRouter = ReturnType<typeof Router>;
import { fromNodeHeaders } from "better-auth/node";
import { env } from "../../lib/env.js";
import { DEMO_EMAIL, type Auth } from "./auth.js";

export type SessionUser = { id: string; email: string; name: string; isDemo: boolean };
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request { user?: SessionUser }
  }
}

/** Attach req.user or 401. Every module router sits behind this. */
export function requireAuth(auth: Auth): RequestHandler {
  return async (req, res, next) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) return void res.status(401).json({ error: "unauthorized" });
    const { id, email, name } = session.user;
    req.user = { id, email, name, isDemo: email === DEMO_EMAIL };
    next();
  };
}

/** POST /api/demo/login: the "Try the demo" button. No credentials from the browser. */
export function demoRouter(auth: Auth): ExpressRouter {
  const r = Router();
  r.post("/login", async (_req, res) => {
    const result = await auth.api.signInEmail({
      body: { email: DEMO_EMAIL, password: env.DEMO_PASSWORD },
      asResponse: true,
    });
    if (!result.ok) return void res.status(503).json({ error: "demo_unavailable" });
    // Forward Better Auth's session cookie to the browser.
    res.setHeader("set-cookie", result.headers.getSetCookie());
    res.json({ ok: true });
  });
  return r;
}
