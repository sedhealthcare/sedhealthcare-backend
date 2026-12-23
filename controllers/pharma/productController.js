import Product from "../../models/pharma/Product.js";
import Equipment from "../../models/pharma/Equipment.js";
import { handler, AppError } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";

const NDMA_LIMIT = 0.03; // ppm

// Re-evaluate hold/blocked flags from current attributes.
const evaluate = (p) => {
  p.hold = p.ndmaPpm > NDMA_LIMIT;
  p.holdReason = p.hold ? `NDMA ${p.ndmaPpm} ppm > ${NDMA_LIMIT} ppm limit` : "";
  p.blocked = !!(p.solvent && !p.solventApproved);
  p.blockedReason = p.blocked ? `Unapproved solvent: ${p.solvent}` : "";
  return p;
};

export const listProducts = handler(async (req, res) => {
  res.json(await Product.find().sort({ name: 1 }));
});

export const getProduct = handler(async (req, res) => {
  const p = await Product.findById(req.params.id);
  if (!p) throw new AppError("Product not found", 404);
  res.json({ ...p.toObject(), retestDate: p.apiCoA?.retestDate || null, f2Pass: p.f2 != null ? p.f2 >= 50.0 : null });
});

export const upsertProduct = handler(async (req, res) => {
  const b = req.body || {};
  if (!b.name) throw new AppError("name required");
  let p = await Product.findOne({ name: b.name, market: b.market || "India" });
  const old = p ? p.toObject() : null;
  if (!p) p = new Product({ name: b.name, market: b.market || "India" });
  ["isInjection", "registered", "ndmaPpm", "solvent", "solventApproved", "f2", "residueLimit", "residueMeasured"].forEach((k) => { if (b[k] !== undefined) p[k] = b[k]; });
  if (b.apiCoA) p.apiCoA = { lotNo: b.apiCoA.lotNo || p.apiCoA?.lotNo || "", retestDate: b.apiCoA.retestDate ?? p.apiCoA?.retestDate ?? null };
  evaluate(p);
  await p.save();
  await audit({ entity: "Product", entityId: p.name, action: old ? "update" : "create", oldValue: old && { ndmaPpm: old.ndmaPpm, solvent: old.solvent }, newValue: { ndmaPpm: p.ndmaPpm, solvent: p.solvent, hold: p.hold, blocked: p.blocked }, reason: b.reason || "Product data updated", actor: req.user });
  res.status(old ? 200 : 201).json({ ...p.toObject(), retestDate: p.apiCoA?.retestDate || null, f2Pass: p.f2 != null ? p.f2 >= 50.0 : null });
});

// f2 similarity: >= 50.0 passes.
export const checkF2 = handler(async (req, res) => {
  const f2 = Number(req.body.f2);
  if (Number.isNaN(f2)) throw new AppError("f2 must be numeric");
  res.json({ f2, pass: f2 >= 50.0, message: f2 >= 50.0 ? "Profiles similar (f2 ≥ 50.0)" : "Profiles dissimilar (f2 < 50.0)" });
});

// Cleaning residue: above limit blocks the equipment.
export const residueCheck = handler(async (req, res) => {
  const { equipmentCode, residueMeasured, residueLimit, reason } = req.body || {};
  if (residueMeasured == null || residueLimit == null) throw new AppError("residueMeasured and residueLimit required");
  const over = Number(residueMeasured) > Number(residueLimit);
  let equipment = null;
  if (equipmentCode) {
    equipment = await Equipment.findOne({ code: equipmentCode });
    if (!equipment) throw new AppError(`Equipment ${equipmentCode} not found`, 404);
    if (over) { equipment.status = "blocked"; equipment.blockedReason = `Cleaning residue ${residueMeasured} > limit ${residueLimit}`; await equipment.save(); }
  }
  await audit({ entity: "Equipment", entityId: equipmentCode || "-", field: "residue", action: "residue-check", newValue: { residueMeasured, residueLimit, over }, reason: reason || "Cleaning residue check", actor: req.user });
  res.json({ over, blocked: over, equipment, message: over ? `Residue ${residueMeasured} above limit ${residueLimit} — equipment blocked` : "Residue within limit" });
});
