import type { z } from "zod";

/** Throw from anywhere; the error handler turns it into a JSON response. */
export class HttpError extends Error {
  constructor(public status: number, public code: string, public details?: unknown) {
    super(code);
  }
}

/** Parse untrusted input or 400. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new HttpError(400, "invalid_input", r.error.issues);
  return r.data;
}

/** Opaque keyset cursor: base64url of JSON. */
export const cursor = {
  encode: (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url"),
  decode: <T>(s: string): T => {
    try { return JSON.parse(Buffer.from(s, "base64url").toString()) as T; }
    catch { throw new HttpError(400, "invalid_cursor"); }
  },
};
