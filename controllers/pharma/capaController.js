import CAPA from "../../models/pharma/CAPA.js";
import { getNextId } from "../../models/Counter.js";
import { handler, AppError, assertRev } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listCapa = handler(async (req, res) => {
  const q = {};
  if (req.query.batchNo) q.batchNo = req.query.batchNo;
  if (req.query.status) q.status = req.query.status;
  res.json(await CAPA.find(q).sort({ createdAt: -1 }));
});

export const createCapa = handler(async (req, res) => {
  const { batchNo, product, title, severity, reason } = req.body || {};
  const number = await getNextId("pharma_capa", "CAPA-");
  const capa = await CAPA.create({ number, batchNo: batchNo || "", product: product || "", title: title || "", severity: severity || "Major" });
  await audit({ entity: "CAPA", entityId: number, action: "create", newValue: capa.canonical(), reason: reason || "CAPA raised", actor: req.user });
  res.status(201).json(capa);
});

export const closeCapa = handler(async (req, res) => {
  const capa = await CAPA.findById(req.params.id);
  if (!capa) throw new AppError("CAPA not found", 404);
  assertRev(capa, req.body);
  if (capa.status === "Closed") return res.json(capa);
  capa.status = "Closed"; capa.closedReason = req.body.reason || ""; capa.rev += 1;
  await capa.save();
  await audit({ entity: "CAPA", entityId: capa.number, field: "status", action: "close", oldValue: "Open", newValue: "Closed", reason: req.body.reason || "CAPA closed", actor: req.user });
  res.json(capa);
});
