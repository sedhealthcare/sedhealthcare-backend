import LabSpec from "../../models/pharma/LabSpec.js";
import LabResult from "../../models/pharma/LabResult.js";
import ReferenceStandard from "../../models/pharma/ReferenceStandard.js";
import Product from "../../models/pharma/Product.js";
import Batch from "../../models/pharma/Batch.js";
import { handler, AppError, assertRev } from "./_helpers.js";
import { record as audit } from "../../services/auditService.js";
import { sign } from "../../services/esignService.js";

// Round half-up to n decimals (assay values are positive).
export const roundTo = (x, n = 1) => {
  const f = 10 ** n;
  return Math.round((x + Number.EPSILON) * f) / f;
};

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const stddev = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};

export const listSpecs = handler(async (req, res) => {
  const q = {};
  if (req.query.product) q.product = req.query.product;
  if (req.query.market) q.market = req.query.market;
  res.json(await LabSpec.find(q));
});

export const createSpec = handler(async (req, res) => {
  const { product, market, analyte, lower, upper, unit, reason } = req.body || {};
  if (!product || !market || !analyte || lower == null || upper == null) throw new AppError("product, market, analyte, lower, upper required");
  const method = market === "India" ? "IP" : "USP"; // India⇒IP, US⇒USP
  const spec = await LabSpec.create({ product, market, method, analyte, lower, upper, unit: unit || "%" });
  await audit({ entity: "LabSpec", entityId: spec._id, action: "create", newValue: { product, market, method, analyte, lower, upper }, reason: reason || "Spec created", actor: req.user });
  res.status(201).json(spec);
});

export const listResults = handler(async (req, res) => {
  const q = {};
  if (req.query.batchNo) q.batchNo = req.query.batchNo;
  res.json(await LabResult.find(q).sort({ createdAt: -1 }));
});

// Enter an assay result with all domain-6 rules.
export const enterResult = handler(async (req, res) => {
  const { batchNo, product, market, analyte, value, refStandardCode, reason } = req.body || {};
  if (!batchNo || !product || !market || !analyte || value == null) throw new AppError("batchNo, product, market, analyte, value required");

  const spec = await LabSpec.findOne({ product, market, analyte });
  if (!spec) throw new AppError(`No ${market === "India" ? "IP" : "USP"} spec for ${product}/${analyte} in ${market}`, 400, "NO_SPEC");

  // Reference standard expiry blocks entry.
  let refStandardId = null;
  if (refStandardCode) {
    const ref = await ReferenceStandard.findOne({ code: refStandardCode });
    if (!ref) throw new AppError(`Reference standard ${refStandardCode} not found`, 400, "NO_REF_STD");
    if (ref.isExpired()) throw new AppError(`Reference standard ${refStandardCode} expired on ${ref.expiryDate.toISOString().slice(0,10)} — entry blocked`, 409, "REF_STD_EXPIRED");
    refStandardId = String(ref._id);
  }

  const raw = Number(value);
  if (Number.isNaN(raw)) throw new AppError("value must be numeric");
  const rounded = roundTo(raw, spec.decimals ?? 1);

  // Spec check.
  const inSpec = rounded >= spec.lower && rounded <= spec.upper;

  // OOT: beyond mean ± 3·SD of prior in-spec results.
  const prior = await LabResult.find({ product, market, analyte, result: { $ne: "OOS" } });
  const vals = prior.map((p) => p.value);
  let oot = false;
  if (vals.length >= 3) {
    const m = mean(vals), sd = stddev(vals);
    if (sd > 0 && Math.abs(rounded - m) > 3 * sd) oot = true;
  }

  const result = !inSpec ? "OOS" : (oot ? "OOT" : "Pass");

  // Unregistered injection flag.
  const prod = await Product.findOne({ name: product, market });
  const unregisteredInjection = !!(prod && prod.isInjection && !prod.registered);

  const doc = await LabResult.create({
    batchNo, product, market, analyte, raw, value: rounded, method: spec.method,
    result, oot, locked: result === "OOS", refStandardId, unregisteredInjection,
  });

  // OOS also locks the batch under investigation.
  if (result === "OOS") {
    await Batch.updateOne({ batchNo }, { $set: { status: "UnderInvestigation" } });
  }

  await audit({ entity: "LabResult", entityId: doc._id, action: "create",
    newValue: { batchNo, analyte, raw, value: rounded, result, oot, unregisteredInjection },
    reason: reason || "Assay result entered", actor: req.user });

  res.status(201).json({
    ...doc.toObject(),
    message: result === "OOS" ? "OOS — result and batch locked until Phase I sign-off"
      : oot ? "OOT alert — value beyond 3 SD of history" : "Pass",
  });
});

// Phase I investigation sign-off (QA e-sig) unlocks an OOS result.
export const phase1SignOff = handler(async (req, res) => {
  const doc = await LabResult.findById(req.params.id);
  if (!doc) throw new AppError("Result not found", 404);
  if (doc.result !== "OOS") throw new AppError("Only OOS results require Phase I sign-off", 400);
  assertRev(doc, req.body);
  doc.authorId = ""; // lab result has no single author; sign allowed by QA
  const sig = await sign({ record: doc, recordType: "LabResult", meaning: "Phase I OOS sign-off", actor: req.user, password: req.body.password });
  doc.locked = false; doc.phase1SignOffId = String(sig._id); doc.rev += 1;
  await doc.save();
  await audit({ entity: "LabResult", entityId: doc._id, field: "locked", action: "sign-off", oldValue: true, newValue: false, reason: req.body.reason || "Phase I OOS sign-off", actor: req.user });
  res.json(doc);
});
