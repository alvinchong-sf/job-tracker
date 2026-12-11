import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GeneratedDocument, GenerationEvent } from "@jt/shared";
import { api, ApiError } from "@/lib/api";
import { keys } from "@/lib/keys";

/** Newest first. */
export const useCoverLetters = (jobId: string) =>
  useQuery({ queryKey: keys.letters(jobId), queryFn: () => api<GeneratedDocument[]>(`/jobs/${jobId}/cover-letters`) });

export function useSaveLetterEdit(jobId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ documentId, content }: { documentId: string; content: string }) =>
      api<GeneratedDocument>(`/documents/${documentId}/edits`, { body: { content } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.letters(jobId) }),
  });
}

/** Read a fetch body as newline-delimited JSON, yielding one parsed event per line. */
async function* readNdjson<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader();
  const decoder = new TextDecoder(); // stream: true keeps multi-byte characters intact across chunks
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line) yield JSON.parse(line) as T;
    }
  }
}

type StreamState =
  | { status: "idle" }
  | { status: "streaming"; text: string }
  | { status: "error"; error: unknown; text: string };

/**
 * Generate a letter and watch it arrive. Not a TanStack mutation because we want the
 * partial text as it streams; the finished letter lands in the versions query.
 */
export function useGenerateLetter(jobId: string, onDone: (doc: GeneratedDocument) => void) {
  const qc = useQueryClient();
  const [state, setState] = useState<StreamState>({ status: "idle" });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []); // drawer closed mid-stream: stop paying for tokens

  const start = useCallback(async (instructions?: string) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState({ status: "streaming", text: "" });
    let text = "";
    try {
      const res = await fetch(`/api/jobs/${jobId}/cover-letters`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(instructions ? { instructions } : {}),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new ApiError(res.status, err.error ?? `http_${res.status}`);
      }
      for await (const ev of readNdjson<GenerationEvent>(res.body)) {
        if (ev.type === "delta") setState({ status: "streaming", text: (text += ev.text) });
        else if (ev.type === "error") throw new ApiError(500, ev.code);
        else {
          await qc.invalidateQueries({ queryKey: keys.letters(jobId) });
          setState({ status: "idle" });
          onDone(ev.document);
        }
      }
    } catch (error) {
      if (ac.signal.aborted) setState({ status: "idle" });
      else setState({ status: "error", error, text });
    }
  }, [jobId, onDone, qc]);

  const stop = useCallback(() => abortRef.current?.abort(), []);
  return { state, start, stop };
}
