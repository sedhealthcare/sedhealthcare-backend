import ReferenceStandard from "../../models/pharma/ReferenceStandard.js";
import MediaFill from "../../models/pharma/MediaFill.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

// ---- Reference standards (QC master data) ----
export const listRefStandards = handler(async (req, res) => {
  const items = await ReferenceStandard.find().sort({ code: 1 });
  res.json(items.map((r) => ({ ...r.toObject(), expired: r.isExpired() })));
});

export const createRefStandard = handler(async (req, res) => {
  const { code, name, expiryDate } = req.body || {};
  if (!code || !name || !expiryDate) throw new AppError("code, name and expiryDate are required");
  if (await ReferenceStandard.findOne({ code })) throw new AppError(`Reference standard ${code} already exists`, 409);
  const r = await ReferenceStandard.create({ code: code.trim(), name: name.trim(), expiryDate: new Date(expiryDate) });
  await audit({ entity: "ReferenceStandard", entityId: r.code, action: "create", newValue: { code: r.code, name: r.name, expiryDate: r.expiryDate }, reason: req.body.reason || "Reference standard registered", actor: req.user });
  res.status(201).json({ ...r.toObject(), expired: r.isExpired() });
});

export const updateRefStandard = handler(async (req, res) => {
  const r = await ReferenceStandard.findById(req.params.id);
  if (!r) throw new AppError("Reference standard not found", 404);
  const before = { name: r.name, expiryDate: r.expiryDate };
  if (req.body.name !== undefined) r.name = req.body.name.trim();
  if (req.body.expiryDate !== undefined) r.expiryDate = new Date(req.body.expiryDate);
  await r.save();
  await audit({ entity: "ReferenceStandard", entityId: r.code, action: "update", oldValue: before, newValue: { name: r.name, expiryDate: r.expiryDate }, reason: req.body.reason || "Reference standard updated", actor: req.user });
  res.json({ ...r.toObject(), expired: r.isExpired() });
});

// ---- Media fills (aseptic line validity master data) ----
export const listMediaFills = handler(async (req, res) => {
  const items = await MediaFill.find().sort({ line: 1 });
  res.json(items.map((m) => ({ ...m.toObject(), expired: m.isExpired() })));
});

export const createMediaFill = handler(async (req, res) => {
  const { line, validUntil, lastRunDate } = req.body || {};
  if (!line || !validUntil) throw new AppError("line and validUntil are required");
  if (await MediaFill.findOne({ line })) throw new AppError(`Media fill for line ${line} already exists`, 409);
  const m = await MediaFill.create({ line: line.trim(), validUntil: new Date(validUntil), lastRunDate: lastRunDate ? new Date(lastRunDate) : null });
  await audit({ entity: "MediaFill", entityId: m.line, action: "create", newValue: { line: m.line, validUntil: m.validUntil }, reason: req.body.reason || "Media fill validity registered", actor: req.user });
  res.status(201).json({ ...m.toObject(), expired: m.isExpired() });
});

export const updateMediaFill = handler(async (req, res) => {
  const m = await MediaFill.findById(req.params.id);
  if (!m) throw new AppError("Media fill not found", 404);
  const before = { validUntil: m.validUntil, lastRunDate: m.lastRunDate };
  if (req.body.validUntil !== undefined) m.validUntil = new Date(req.body.validUntil);
  if (req.body.lastRunDate !== undefined) m.lastRunDate = req.body.lastRunDate ? new Date(req.body.lastRunDate) : null;
  await m.save();
  await audit({ entity: "MediaFill", entityId: m.line, action: "update", oldValue: before, newValue: { validUntil: m.validUntil, lastRunDate: m.lastRunDate }, reason: req.body.reason || "Media fill validity updated", actor: req.user });
  res.json({ ...m.toObject(), expired: m.isExpired() });
});
