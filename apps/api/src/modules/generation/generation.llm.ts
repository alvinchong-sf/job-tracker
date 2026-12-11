import Anthropic from "@anthropic-ai/sdk";

export type Usage = { inputTokens: number; outputTokens: number };

/**
 * The seam: yields text chunks as they arrive, returns token usage at the end.
 * Real Claude in dev/prod; a fake for tests and keyless local runs.
 */
export interface LetterWriter {
  readonly model: string;
  write(prompt: { system: string; user: string }, signal: AbortSignal): AsyncGenerator<string, Usage>;
}

export function createClaudeWriter(apiKey: string, model: string): LetterWriter {
  const client = new Anthropic({ apiKey });
  return {
    model,
    async *write(prompt, signal) {
      const stream = client.messages.stream({
        model,
        max_tokens: 1500,
        system: prompt.system,
        messages: [{ role: "user", content: prompt.user }],
      });
      // Browser tab closed -> stop paying for tokens nobody will read.
      const onAbort = () => stream.abort();
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
        }
        const final = await stream.finalMessage();
        return { inputTokens: final.usage.input_tokens, outputTokens: final.usage.output_tokens };
      } finally {
        signal.removeEventListener("abort", onAbort);
      }
    },
  };
}

/** Streams a plausible letter word by word, so the whole flow works with no key and no cost. */
export function createFakeWriter(delayMs = 15): LetterWriter {
  return {
    model: "fake",
    async *write(prompt, signal) {
      const company = prompt.user.match(/^Company: (.+)$/m)?.[1] ?? "your company";
      const title = prompt.user.match(/^Title: (.+)$/m)?.[1] ?? "this role";
      const entries = [...prompt.user.matchAll(/title="([^"]+)"/g)].map((m) => m[1]).slice(0, 2);
      const name = prompt.system.match(/Sincerely,\\n(.+)"/)?.[1] ?? "Candidate";
      const text = `Dear ${company} hiring team,\n\nThis is a FAKE letter from the local test writer (no ANTHROPIC_API_KEY set). The ${title} role caught my eye.\n\nFrom my vault: ${entries.join(" and ") || "nothing yet"}.\n\nSincerely,\n${name}`;
      for (const word of text.split(/(?<=\s)/)) {
        if (signal.aborted) throw new Error("aborted");
        await new Promise((r) => setTimeout(r, delayMs));
        yield word;
      }
      return { inputTokens: 0, outputTokens: 0 };
    },
  };
}
