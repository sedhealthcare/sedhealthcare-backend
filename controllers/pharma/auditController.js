import AuditLog from "../../models/pharma/AuditLog.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listAudit = handler(async (req, res) => {
  const { entity, entityId } = req.query;
  const q = {};
  if (entity) q.entity = entity;
  if (entityId) q.entityId = String(entityId);
  const logs = await AuditLog.find(q).sort({ serverTime: -1 }).limit(500);
  res.json(logs);
});

// Demonstrates the reason rule (and lets the UI add manual annotations).
export const addAudit = handler(async (req, res) => {
  const { entity, entityId, field, action, oldValue, newValue, reason } = req.body || {};
  if (!entity || !entityId || !action) throw new AppError("entity, entityId, action required");
  const entry = await audit({ entity, entityId, field, action, oldValue, newValue, reason, actor: req.user });
  res.status(201).json(entry);
});

// Audit entries are immutable — these endpoints always refuse, proving the rule.
export const refuseEditAudit = handler(async (req, res) => {
  const entry = await AuditLog.findById(req.params.id);
  if (!entry) throw new AppError("Not found", 404);
  try {
    entry.reason = "tampered";
    await entry.save(); // schema pre('save') blocks non-new docs
    throw new AppError("Unexpected: audit was mutable", 500);
  } catch (e) {
    throw new AppError("Audit entries are immutable and cannot be edited, even by Admin", 403, "IMMUTABLE");
  }
});

export const refuseDeleteAudit = handler(async (req, res) => {
  try {
    await AuditLog.deleteOne({ _id: req.params.id }); // schema pre hook throws
    throw new AppError("Unexpected: audit was deletable", 500);
  } catch (e) {
    throw new AppError("Audit entries are immutable and cannot be deleted, even by Admin", 403, "IMMUTABLE");
  }
});
