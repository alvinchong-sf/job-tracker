import { Router } from "express";
import { z } from "zod";
import { CaptureInput } from "@jt/shared";
import { parse } from "../../lib/http.js";
import type { ExtractionService } from "./extraction.service.js";

type ExpressRouter = ReturnType<typeof Router>;

export function extractionRouter(svc: ExtractionService): ExpressRouter {
  const r = Router();
  r.post("/captures", async (req, res) =>
    void res.status(201).json(await svc.capture(req.user!, parse(CaptureInput, req.body))));
  r.post("/captures/:id/reextract", async (req, res) =>
    void res.status(201).json(await svc.reextract(req.user!.id, parse(z.object({ id: z.uuid() }), req.params).id)));
  return r;
}
