# embeddings (step 6, intentionally empty)

No schema here yet, because the vector column's dimension is fixed when the
table is created and depends on which embedding model you pick
(e.g. 1024 for Voyage, 1536 for OpenAI text-embedding-3-small).

When you get here:
1. `pnpm drizzle-kit generate --custom --name enable_pgvector` and put
   `CREATE EXTENSION IF NOT EXISTS vector;` in it (drizzle-kit won't create extensions).
2. Add `embeddings.schema.ts` with `vault_chunks` (vault_entry_id, chunk_index, text,
   model, embedding vector(N)) plus an HNSW index using `vector_cosine_ops`.
3. Keep `model` on every row so you can re-embed with a new model side by side.
