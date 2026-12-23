import Deviation from "../../models/pharma/Deviation.js";
import { getNextId } from "../../models/Counter.js";
import { handler, AppError, assertRev } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listDeviations = handler(async (req, res) => {
  const q = {};
  if (req.query.batchNo) q.batchNo = req.query.batchNo;
  if (req.query.status) q.status = req.query.status;
  res.json(await Deviation.find(q).sort({ createdAt: -1 }));
});

export const createDeviation = handler(async (req, res) => {
  const { batchNo, product, title, severity, category, reason } = req.body || {};
  if (!severity || !["Critical", "Major", "Minor"].includes(severity)) throw new AppError("severity Critical|Major|Minor required");
  const number = await getNextId("pharma_dev", "DEV-");
  const dev = await Deviation.create({ number, batchNo: batchNo || "", product: product || "", title: title || "", severity, category: category || "General" });
  await audit({ entity: "Deviation", entityId: number, action: "create", newValue: dev.canonical(), reason: reason || "Deviation raised", actor: req.user });
  res.status(201).json(dev);
});

export const closeDeviation = handler(async (req, res) => {
  const dev = await Deviation.findById(req.params.id);
  if (!dev) throw new AppError("Deviation not found", 404);
  assertRev(dev, req.body);
  if (dev.status === "Closed") return res.json(dev);
  dev.status = "Closed"; dev.closedReason = req.body.reason || ""; dev.rev += 1;
  await dev.save();
  await audit({ entity: "Deviation", entityId: dev.number, field: "status", action: "close", oldValue: "Open", newValue: "Closed", reason: req.body.reason || "Deviation closed", actor: req.user });
  res.json(dev);
});
