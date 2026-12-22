import PackagingRun from "../../models/pharma/PackagingRun.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

const VARIANCE_LIMIT = 0.5; // %

// Compute what blocks release of a packaging run.
export const packagingBlockers = (run) => {
  const b = [];
  if (run.market === "India") {
    if (!run.qrCode) b.push("India: QR code required");
    if (!run.scheduleH1Warning) b.push("India: Schedule H1 warning required");
  }
  if (run.market === "US" && !run.serialData) b.push("US: serial data export required");
  if (run.variancePercent > VARIANCE_LIMIT) b.push(`Reconciliation variance ${run.variancePercent}% > ${VARIANCE_LIMIT}%`);
  return b;
};

export const listRuns = handler(async (req, res) => {
  res.json(await PackagingRun.find().sort({ createdAt: -1 }));
});

export const createRun = handler(async (req, res) => {
  const b = req.body || {};
  if (!b.batchNo || !b.market) throw new AppError("batchNo and market required");
  const run = await PackagingRun.create({
    batchNo: b.batchNo, product: b.product || "", market: b.market,
    qrCode: b.qrCode || "", scheduleH1Warning: !!b.scheduleH1Warning,
    serialData: b.serialData || "", variancePercent: Number(b.variancePercent || 0),
  });
  await audit({ entity: "PackagingRun", entityId: run._id, action: "create", newValue: { batchNo: run.batchNo, market: run.market }, reason: b.reason || "Packaging run created", actor: req.user });
  res.status(201).json({ ...run.toObject(), blockers: packagingBlockers(run) });
});

export const releaseRun = handler(async (req, res) => {
  const run = await PackagingRun.findById(req.params.id);
  if (!run) throw new AppError("Run not found", 404);
  const blockers = packagingBlockers(run);
  if (blockers.length) throw new AppError(`Packaging release blocked: ${blockers.join("; ")}`, 409, "PACKAGING_BLOCKED");
  run.released = true; await run.save();
  await audit({ entity: "PackagingRun", entityId: run._id, field: "released", action: "release", newValue: true, reason: req.body.reason || "Packaging released", actor: req.user });
  res.json(run);
});

// US serialization export.
export const serialExport = handler(async (req, res) => {
  const run = await PackagingRun.findById(req.params.id);
  if (!run) throw new AppError("Run not found", 404);
  if (run.market !== "US") throw new AppError("Serial export is for US market", 400);
  if (!run.serialData) throw new AppError("No serial data captured", 400);
  res.json({ batchNo: run.batchNo, format: "GS1-SGTIN", serials: run.serialData.split(",").map((s) => s.trim()).filter(Boolean) });
});
