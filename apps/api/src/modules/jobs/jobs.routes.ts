import { Router } from "express";
import { z } from "zod";
import { BulkCloseInput, BulkMoveInput, CloseJobInput, ExtractedJob, MoveJobInput } from "@jt/shared";
import { parse } from "../../lib/http.js";
import type { JobsService } from "./jobs.service.js";

type ExpressRouter = ReturnType<typeof Router>;

const CreateJobInput = z.object({
  fields: ExtractedJob,            // the (possibly edited) preview from extraction
  captureId: z.uuid().optional(),
  sourceUrl: z.url().optional(),
  stageId: z.uuid().optional(),
});
const Id = z.object({ id: z.uuid() });
const Cursor = z.object({ cursor: z.string().optional() });

export function jobsRouter(jobs: JobsService): ExpressRouter {
  const r = Router();
  const uid = (req: { user?: { id: string } }) => req.user!.id;

  r.get("/board", async (req, res) => void res.json(await jobs.board(uid(req))));
  r.get("/board/stages/:id/cards", async (req, res) => {
    const { id } = parse(Id, req.params);
    const { cursor } = parse(z.object({ cursor: z.string() }), req.query);
    res.json(await jobs.columnPage(uid(req), id, cursor));
  });
  r.get("/jobs/archive", async (req, res) => {
    const { cursor } = parse(Cursor, req.query);
    res.json(await jobs.archive(uid(req), cursor));
  });
  // Bulk routes BEFORE /jobs/:id/..., or "bulk" would be matched as a job id.
  r.post("/jobs/bulk/move", async (req, res) => void res.json(await jobs.bulkMove(uid(req), parse(BulkMoveInput, req.body))));
  r.post("/jobs/bulk/close", async (req, res) => void res.json(await jobs.bulkClose(uid(req), parse(BulkCloseInput, req.body))));
  r.post("/jobs", async (req, res) => void res.status(201).json(await jobs.create(uid(req), parse(CreateJobInput, req.body))));
  r.get("/jobs/:id", async (req, res) => void res.json(await jobs.get(uid(req), parse(Id, req.params).id)));
  r.get("/jobs/:id/history", async (req, res) => void res.json(await jobs.history(uid(req), parse(Id, req.params).id)));
  r.patch("/jobs/:id/move", async (req, res) =>
    void res.json(await jobs.move(uid(req), parse(Id, req.params).id, parse(MoveJobInput, req.body))));
  r.post("/jobs/:id/close", async (req, res) =>
    void res.json(await jobs.close(uid(req), parse(Id, req.params).id, parse(CloseJobInput, req.body))));
  return r;
}
