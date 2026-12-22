import Equipment from "../../models/pharma/Equipment.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

export const listEquipment = handler(async (req, res) => {
  const items = await Equipment.find().sort({ kind: 1, code: 1 });
  // Decorate with live overdue flag.
  res.json(items.map((e) => ({ ...e.toObject(), overdue: e.isCalibrationOverdue(), pressureAlert: e.kind === "room" && e.pressurePa != null && e.pressurePa < 10 })));
});

export const createEquipment = handler(async (req, res) => {
  const { code, name, kind, calibrationDueDate, pressurePa, reason } = req.body || {};
  if (!code || !name) throw new AppError("code and name required");
  const eq = await Equipment.create({ code, name, kind: kind || "other", calibrationDueDate: calibrationDueDate || null, pressurePa: pressurePa ?? null });
  await audit({ entity: "Equipment", entityId: code, action: "create", newValue: { code, name, kind }, reason: reason || "Equipment registered", actor: req.user });
  res.status(201).json(eq);
});

// Attempt to use a balance for weighing — blocked if calibration overdue.
export const useBalance = handler(async (req, res) => {
  const eq = await Equipment.findById(req.params.id);
  if (!eq) throw new AppError("Equipment not found", 404);
  if (eq.kind !== "balance") throw new AppError("Not a balance", 400);
  if (eq.status === "blocked") throw new AppError(`Balance ${eq.code} is blocked: ${eq.blockedReason}`, 409, "EQUIPMENT_BLOCKED");
  if (eq.isCalibrationOverdue()) {
    eq.status = "overdue"; await eq.save();
    throw new AppError(`Balance ${eq.code} calibration overdue (due ${eq.calibrationDueDate.toISOString().slice(0,10)}) — use blocked`, 409, "CALIBRATION_OVERDUE");
  }
  await audit({ entity: "Equipment", entityId: eq.code, action: "use", newValue: { batchNo: req.body.batchNo || "" }, reason: req.body.reason || "Balance used for weighing", actor: req.user });
  res.json({ ok: true, equipment: eq.code });
});

// Record a room pressure reading — alert if < 10 Pa.
export const recordPressure = handler(async (req, res) => {
  const eq = await Equipment.findById(req.params.id);
  if (!eq) throw new AppError("Equipment not found", 404);
  if (eq.kind !== "room") throw new AppError("Not a room", 400);
  const pa = Number(req.body.pressurePa);
  if (Number.isNaN(pa)) throw new AppError("pressurePa must be numeric");
  const old = eq.pressurePa;
  eq.pressurePa = pa; await eq.save();
  const alert = pa < 10;
  await audit({ entity: "Equipment", entityId: eq.code, field: "pressurePa", action: "reading", oldValue: old, newValue: pa, reason: req.body.reason || "Pressure reading", actor: req.user });
  res.json({ equipment: eq.code, pressurePa: pa, alert, message: alert ? `ALERT: room ${eq.code} pressure ${pa} Pa below 10 Pa` : "Pressure within limit" });
});
