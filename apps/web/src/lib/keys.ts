// One place for query keys, so invalidation can't typo its way out of sync.
export const keys = {
  me: ["me"] as const,
  board: ["board"] as const,
  archive: ["archive"] as const,
  job: (id: string) => ["job", id] as const,
  history: (id: string) => ["job", id, "history"] as const,
  letters: (jobId: string) => ["job", jobId, "letters"] as const,
  vault: ["vault"] as const,
};
