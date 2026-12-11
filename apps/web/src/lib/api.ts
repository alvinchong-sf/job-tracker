/** Every API error carries the server's machine-readable code ("job_is_closed", ...). */
export class ApiError extends Error {
  constructor(public status: number, public code: string, public details?: unknown) {
    super(code);
  }
}

/** Thin fetch wrapper. Same origin (Vite proxies /api), so the session cookie just rides along. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(res.status, err.error ?? `http_${res.status}`, err.details);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Human wording for the error codes the API returns. */
export function errorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Is the API running?";
  const messages: Record<string, string> = {
    job_already_saved: "You've already saved this posting.",
    extraction_failed: "Couldn't reach Claude to read the posting. Try again in a moment.",
    extraction_invalid: "Claude couldn't read that posting cleanly. Try pasting just the job text.",
    demo_limit_reached: "The demo has hit its daily AI limit. Try again tomorrow!",
    job_is_closed: "That job is already closed.",
    invalid_input: "Some fields aren't valid.",
    unauthorized: "Your session expired. Please sign in again.",
    payload_too_large: "That paste is too long.",
    vault_empty: "Add a few entries to your vault first, so Claude has real experience to write about.",
    generation_failed: "Claude stopped partway through. Try again.",
    vault_entry_not_found: "That vault entry no longer exists.",
  };
  return messages[err.code] ?? `Request failed (${err.code}).`;
}
