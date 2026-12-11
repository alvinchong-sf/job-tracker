import { Router } from "express";
import { z } from "zod";
import { GenerateInput, SaveEditInput, type GenerationEvent } from "@jt/shared";
import { HttpError, parse } from "../../lib/http.js";
import type { GenerationService } from "./generation.service.js";

type ExpressRouter = ReturnType<typeof Router>;
const JobParams = z.object({ jobId: z.uuid() });

export function generationRouter(gen: GenerationService): ExpressRouter {
  const r = Router();

  r.get("/jobs/:jobId/cover-letters", async (req, res) =>
    void res.json(await gen.list(req.user!.id, parse(JobParams, req.params).jobId)));

  /** Streams newline-delimited JSON events (see GenerationEvent in @jt/shared). */
  r.post("/jobs/:jobId/cover-letters", async (req, res) => {
    const { jobId } = parse(JobParams, req.params);
    const prepared = await gen.prepare(req.user!, jobId, parse(GenerateInput, req.body ?? {})); // normal JSON errors

    res.status(200);
    res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
    res.setHeader("cache-control", "no-cache, no-transform"); // no proxy buffering/compression
    res.flushHeaders();

    const ac = new AbortController();
    res.on("close", () => { if (!res.writableFinished) ac.abort(); }); // client went away
    const send = (e: GenerationEvent) => res.write(`${JSON.stringify(e)}\n`);

    try {
      const document = await gen.run(prepared, ac.signal, (text) => send({ type: "delta", text }));
      send({ type: "done", document: { ...document, createdAt: document.createdAt.toISOString() } });
    } catch (err) {
      if (!ac.signal.aborted) {
        console.error(err);
        send({ type: "error", code: err instanceof HttpError ? err.code : "generation_failed" });
      }
    }
    res.end();
  });

  r.post("/documents/:id/edits", async (req, res) => {
    const { id } = parse(z.object({ id: z.uuid() }), req.params);
    res.status(201).json(await gen.saveEdit(req.user!.id, id, parse(SaveEditInput, req.body).content));
  });
  return r;
}
