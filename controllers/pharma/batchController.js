import Batch from "../../models/pharma/Batch.js";
import Deviation from "../../models/pharma/Deviation.js";
import MediaFill from "../../models/pharma/MediaFill.js";
import Equipment from "../../models/pharma/Equipment.js";
import { getNextId } from "../../models/Counter.js";
import { handler, AppError, assertRev } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";
import { sign, verifySignatures, listSignatures, countValidSigners } from "../../services/esignService.js";
import { releaseBlockers } from "../../services/releaseService.js";

const LC = /clearance/i;

const withSigs = async (batch) => {
  const signatures = await verifySignatures(batch, "Batch");
  return { ...batch.toObject(), signatures };
};

export const listBatches = handler(async (req, res) => {
  const q = {};
  if (req.query.batchNo) q.batchNo = req.query.batchNo;
  if (req.query.status) q.status = req.query.status;
  const batches = await Batch.find(q).sort({ createdAt: -1 });
  res.json(batches);
});

export const getBatch = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  const blockers = await releaseBlockers(batch);
  res.json({ ...(await withSigs(batch)), releaseBlockers: blockers, releasable: blockers.length === 0 });
});

export const createBatch = handler(async (req, res) => {
  const { product, market, type, reason } = req.body || {};
  if (!product) throw new AppError("product required");
  const batchNo = req.body.batchNo || (await getNextId("pharma_batch", "B-2026-"));
  const batch = await Batch.create({
    batchNo, product, market: market || "India", type: type || "oral",
    createdById: req.user.id, createdByRole: req.user.role,
  });
  await audit({ entity: "Batch", entityId: batch.batchNo, action: "create",
    newValue: batch.canonical(), reason: reason || "Batch record created", actor: req.user });
  res.status(201).json(batch);
});

// Line clearance e-signature (needs two DIFFERENT users; author cannot sign).
export const signLineClearance = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  assertRev(batch, req.body);
  batch.authorId = batch.createdById; // for self-approval check in esign
  await sign({ record: batch, recordType: "Batch", meaning: "Line clearance", actor: req.user, password: req.body.password });
  const signers = await countValidSigners("Batch", batch._id, LC);
  if (signers >= 2 && !batch.lineClearanceDone) {
    batch.lineClearanceDone = true; batch.rev += 1; await batch.save();
  }
  await audit({ entity: "Batch", entityId: batch.batchNo, field: "lineClearance", action: "sign",
    newValue: { signers, cleared: batch.lineClearanceDone },
    reason: req.body.reason || "Line clearance signature", actor: req.user });
  res.json({ ...(await withSigs(batch)), signers, lineClearanceDone: batch.lineClearanceDone });
});

// Granulation requires line clearance signed by two users first.
export const startGranulation = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  assertRev(batch, req.body);
  const signers = await countValidSigners("Batch", batch._id, LC);
  if (signers < 2) throw new AppError(`Line clearance needs 2 signatures before granulation (have ${signers})`, 409, "NO_LINE_CLEARANCE");
  batch.granulationStarted = true; batch.status = "InProcess"; batch.rev += 1;
  await batch.save();
  await audit({ entity: "Batch", entityId: batch.batchNo, field: "granulation", action: "start",
    newValue: { granulationStarted: true }, reason: req.body.reason || "Granulation started", actor: req.user });
  res.json(batch);
});

// Yield 97.0–101.0 passes; outside opens an investigation (Major deviation) and blocks release.
export const setYield = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  assertRev(batch, req.body);
  const y = Number(req.body.yieldPercent);
  if (Number.isNaN(y)) throw new AppError("yieldPercent must be a number");
  const old = batch.yieldPercent;
  batch.yieldPercent = y; batch.rev += 1;
  let investigation = null;
  const inRange = y >= 97.0 && y <= 101.0;
  if (!inRange && !batch.investigationId) {
    const number = await getNextId("pharma_dev", "DEV-");
    investigation = await Deviation.create({
      number, batchNo: batch.batchNo, product: batch.product, category: "Yield",
      severity: "Major", title: `Yield ${y}% out of range`,
    });
    batch.investigationId = number; batch.status = "UnderInvestigation";
  }
  await batch.save();
  await audit({ entity: "Batch", entityId: batch.batchNo, field: "yieldPercent", action: "update",
    oldValue: old, newValue: y, reason: req.body.reason || "Yield recorded", actor: req.user });
  res.json({ batch, inRange, investigation });
});

// Update sterile attributes (sterility/LAL/CCIT, cold chain, lot cert, media fill, filling).
export const updateSterile = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  if (batch.type !== "sterile") throw new AppError("Not a sterile batch", 400);
  assertRev(batch, req.body);
  const fields = ["sterilityResult", "lalResult", "ccitResult", "lotReleaseCert", "genealogy"];
  const before = {};
  for (const f of fields) if (req.body[f] !== undefined) { before[f] = batch[f]; batch[f] = req.body[f]; }
  if (Array.isArray(req.body.coldChainExcursions)) { before.coldChainExcursions = batch.coldChainExcursions; batch.coldChainExcursions = req.body.coldChainExcursions; }
  // Cold-chain excursion >8°C for >2h ⇒ quarantine.
  const excursion = (batch.coldChainExcursions || []).find((e) => e.tempC > 8 && e.durationHrs > 2);
  if (excursion && !batch.released) batch.status = "Quarantine";
  batch.rev += 1; await batch.save();
  await audit({ entity: "Batch", entityId: batch.batchNo, action: "update",
    oldValue: before, newValue: req.body, reason: req.body.reason || "Sterile attributes updated", actor: req.user });
  res.json(batch);
});

// Start filling — blocked if media fill for the line is expired.
export const startFilling = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  if (batch.type !== "sterile") throw new AppError("Not a sterile batch", 400);
  const line = req.body.line;
  const mf = await MediaFill.findOne({ line });
  if (!mf) throw new AppError(`No media fill record for line ${line}`, 400, "NO_MEDIA_FILL");
  if (mf.isExpired()) throw new AppError(`Media fill for line ${line} expired on ${mf.validUntil.toISOString().slice(0,10)} — filling blocked`, 409, "MEDIA_FILL_EXPIRED");
  batch.fillingStarted = true; batch.mediaFillValidUntil = mf.validUntil; batch.rev += 1; await batch.save();
  await audit({ entity: "Batch", entityId: batch.batchNo, field: "filling", action: "start",
    newValue: { line }, reason: req.body.reason || "Filling started", actor: req.user });
  res.json(batch);
});

// Final release — QA only; blocked by any releaseBlocker.
export const releaseBatch = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  assertRev(batch, req.body);
  // Overdue weighing balance blocks (domain 7).
  if (batch.weighingEquipmentId) {
    const eq = await Equipment.findById(batch.weighingEquipmentId);
    if (eq && eq.isCalibrationOverdue()) throw new AppError(`Weighing balance ${eq.code} calibration overdue — release blocked`, 409, "CALIBRATION_OVERDUE");
  }
  const blockers = await releaseBlockers(batch);
  if (blockers.length) throw new AppError(`Release blocked: ${blockers.join("; ")}`, 409, "RELEASE_BLOCKED");
  // Release requires a QA e-signature (password re-entry), and not self-approval.
  batch.authorId = batch.createdById;
  await sign({ record: batch, recordType: "Batch", meaning: "Batch release approved", actor: req.user, password: req.body.password });
  batch.released = true; batch.status = "Released"; batch.releasedAt = new Date(); batch.rev += 1;
  await batch.save();
  await audit({ entity: "Batch", entityId: batch.batchNo, field: "status", action: "release",
    oldValue: "not released", newValue: "Released", reason: req.body.reason || "Batch released", actor: req.user });
  res.json(await withSigs(batch));
});

export const genealogy = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  const parents = await Batch.find({ batchNo: { $in: batch.genealogy || [] } });
  res.json({ batchNo: batch.batchNo, product: batch.product, components: batch.genealogy || [], parents });
});

export const listSigs = handler(async (req, res) => {
  const batch = await Batch.findById(req.params.id);
  if (!batch) throw new AppError("Batch not found", 404);
  await verifySignatures(batch, "Batch");
  res.json(await listSignatures("Batch", batch._id));
});
