import { Router } from "express";
import { z } from "zod";
import { VaultEntryInput } from "@jt/shared";
import { parse } from "../../lib/http.js";
import type { VaultService } from "./vault.service.js";

type ExpressRouter = ReturnType<typeof Router>;
const Id = z.object({ id: z.uuid() });

export function vaultRouter(vault: VaultService): ExpressRouter {
  const r = Router();
  const uid = (req: { user?: { id: string } }) => req.user!.id;
  r.get("/vault", async (req, res) => void res.json(await vault.list(uid(req))));
  r.post("/vault", async (req, res) => void res.status(201).json(await vault.create(uid(req), parse(VaultEntryInput, req.body))));
  r.put("/vault/:id", async (req, res) =>
    void res.json(await vault.update(uid(req), parse(Id, req.params).id, parse(VaultEntryInput, req.body))));
  r.delete("/vault/:id", async (req, res) => {
    await vault.remove(uid(req), parse(Id, req.params).id);
    res.status(204).end();
  });
  return r;
}
