// Re-runnable Pharma seed. Resets ONLY pharma collections — never patient/admin data,
// and never seed/seedData.js's doctors/labs/pharmacy. Refuses non-local MONGO_URI.
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { ensureLocalMongo, isLocalUri, stopLocalMongo } from "../config/localMongo.js";
import { canonicalHash, EMPTY_SHA256 } from "../services/hashService.js";

import PharmaUser from "../models/pharma/PharmaUser.js";
import PharmaSession from "../models/pharma/PharmaSession.js";
import ESignature from "../models/pharma/ESignature.js";
import AuditLog from "../models/pharma/AuditLog.js";
import Batch from "../models/pharma/Batch.js";
import Deviation from "../models/pharma/Deviation.js";
import CAPA from "../models/pharma/CAPA.js";
import LabSpec from "../models/pharma/LabSpec.js";
import LabResult from "../models/pharma/LabResult.js";
import ReferenceStandard from "../models/pharma/ReferenceStandard.js";
import Equipment from "../models/pharma/Equipment.js";
import Product from "../models/pharma/Product.js";
import MediaFill from "../models/pharma/MediaFill.js";
import StabilityStudy, { conditionForMarket, DEFAULT_PULL_MONTHS } from "../models/pharma/StabilityStudy.js";
import PackagingRun from "../models/pharma/PackagingRun.js";
import ClinicalSite from "../models/pharma/ClinicalSite.js";
import SafetyEvent from "../models/pharma/SafetyEvent.js";
import RegulatoryDoc from "../models/pharma/RegulatoryDoc.js";
import ImportFile from "../models/pharma/ImportFile.js";
import Counter from "../models/Counter.js";
// Existing (non-pharma) models — counted as "guarded"; the seed must never change them.
import User from "../models/User.js";
import Doctor from "../models/Doctor.js";
import Appointment from "../models/Appointment.js";

// Capture the remote-seed flag BEFORE dotenv runs, so we can tell a command-line value
// (allowed) from one that was placed in .env (never allowed). dotenv does not override
// an already-set process.env value, so this preserves the command-line case.
const ALLOW_REMOTE_AT_LOAD = process.env.ALLOW_REMOTE_PHARMA_SEED;

dotenv.config();

const DAY = 86400000;
const now = new Date();
const days = (n) => new Date(now.getTime() + n * DAY);
// Test-user password comes from PHARMA_SEED_PASSWORD. In production that env var
// is REQUIRED (we refuse to seed well-known credentials); in dev/test it falls
// back to a fixed local-only default.
const DEV_DEFAULT_PASSWORD = "Pharma@123";
export const resolveSeedPassword = () => {
  const fromEnv = (process.env.PHARMA_SEED_PASSWORD || "").trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === "production")
    throw new Error("Refusing to seed pharma users in production without PHARMA_SEED_PASSWORD set");
  return DEV_DEFAULT_PASSWORD;
};
// Kept for dev/test convenience (helpers log-in with this when no env override).
export const DEFAULT_PASSWORD = DEV_DEFAULT_PASSWORD;

// ---- Collections the seed is ALLOWED to touch (all Pharma*; pharma_* counters handled
// inside seed()). Everything else — notably users/doctors/appointments — must be untouched.
export const PHARMA_MODELS = [
  PharmaUser, PharmaSession, ESignature, AuditLog, Batch, Deviation, CAPA, LabSpec, LabResult,
  ReferenceStandard, Equipment, Product, MediaFill, StabilityStudy, PackagingRun, ClinicalSite,
  SafetyEvent, RegulatoryDoc, ImportFile,
];
// Guarded (must NEVER change) existing-app collections.
export const GUARDED_MODELS = { users: User, doctors: Doctor, appointments: Appointment };

// Decide whether a seed may run against this URI. Local is always allowed. A remote URI
// is allowed ONLY when ALLOW_REMOTE_PHARMA_SEED=yes was passed on the command line (never .env).
export const seedGateDecision = (uri, { allowRemote = false, allowRemoteFromEnvFile = false } = {}) => {
  if (isLocalUri(uri)) return { mode: "local" };
  if (allowRemoteFromEnvFile) {
    throw new Error("ALLOW_REMOTE_PHARMA_SEED must be set on the command line, not in .env.");
  }
  if (!allowRemote) {
    throw new Error("Refusing to seed: MONGO_URI is not local. To seed a remote database, run with ALLOW_REMOTE_PHARMA_SEED=yes on the command line (never in .env).");
  }
  return { mode: "remote" };
};

const fmtCounts = (o) => Object.entries(o).map(([k, v]) => `${k}=${v}`).join(", ");

// Counts for the guarded collections + each pharma collection. Returns only the database
// NAME and plain numbers — never the host, address or credentials.
export const snapshotCounts = async () => {
  const guarded = {};
  for (const [k, M] of Object.entries(GUARDED_MODELS)) guarded[k] = await M.countDocuments({});
  const pharma = {};
  for (const M of PHARMA_MODELS) pharma[M.collection.name] = await M.countDocuments({});
  return { db: mongoose.connection.name, guarded, pharma };
};

// Run seed() inside a safety envelope: in remote mode print db name + counts before and
// after, and verify the guarded collections (users/doctors/appointments) did not change.
// Throws (aborting) if any guarded collection count changed.
export const runGuardedSeed = async ({ remote = false, log = console.log } = {}) => {
  const before = await snapshotCounts();
  if (remote) {
    log("⚠️  REMOTE pharma seed (ALLOW_REMOTE_PHARMA_SEED=yes) — writing only to pharma collections.");
    log("   Database:", before.db);
    log("   Guarded before (must NOT change):", fmtCounts(before.guarded));
    log("   Pharma before:", fmtCounts(before.pharma));
  }

  const out = await seed();

  const after = await snapshotCounts();
  const changed = Object.keys(before.guarded).filter((k) => before.guarded[k] !== after.guarded[k]);
  const guardedUnchanged = changed.length === 0;
  if (remote) {
    log("   Pharma after:", fmtCounts(after.pharma));
    log("   Guarded after:", fmtCounts(after.guarded));
    log(guardedUnchanged
      ? "✅ users, doctors and appointments are unchanged."
      : "❌ GUARDED COLLECTIONS CHANGED: " + changed.join(", "));
  }
  if (!guardedUnchanged) {
    throw new Error("Aborted: guarded collections changed during seed (" + changed.join(", ") + ").");
  }
  return { before, after, guardedUnchanged, out };
};

export const seed = async () => {
  // Resolve the seed password FIRST — in production this throws without
  // PHARMA_SEED_PASSWORD, so we fail before deleting/clearing anything.
  const seedPassword = resolveSeedPassword();

  // ---- Clear ONLY pharma collections ----
  await Promise.all([
    PharmaUser.deleteMany({}), PharmaSession.deleteMany({}), ESignature.deleteMany({}),
    Batch.deleteMany({}), Deviation.deleteMany({}), CAPA.deleteMany({}),
    LabSpec.deleteMany({}), LabResult.deleteMany({}), ReferenceStandard.deleteMany({}),
    Equipment.deleteMany({}), Product.deleteMany({}), MediaFill.deleteMany({}),
    StabilityStudy.deleteMany({}), PackagingRun.deleteMany({}), ClinicalSite.deleteMany({}),
    SafetyEvent.deleteMany({}), RegulatoryDoc.deleteMany({}), ImportFile.deleteMany({}),
  ]);
  // Audit log is immutable at the model layer → clear via raw driver (DB reset only).
  await mongoose.connection.db.collection("pharmaauditlogs").deleteMany({});
  await Counter.deleteMany({ name: { $in: ["pharma_batch", "pharma_dev", "pharma_capa"] } });
  // Pre-advance the counters ABOVE the manually-seeded numbers so auto-generated
  // ids (getNextId increments first) never collide: seeded DEV-9001/9002, CAPA-9001,
  // B-2026-001..006. getNextId returns prefix+value, so next batch is B-2026-101 etc.
  await Counter.findOneAndUpdate({ name: "pharma_batch" }, { value: 100 }, { upsert: true });
  await Counter.findOneAndUpdate({ name: "pharma_dev" }, { value: 9100 }, { upsert: true });
  await Counter.findOneAndUpdate({ name: "pharma_capa" }, { value: 9100 }, { upsert: true });

  // ---- Users: one per role + 2nd Analyst/QA + dedicated lockout user ----
  const hash = await bcrypt.hash(seedPassword, 10);
  const U = async (username, name, role) => PharmaUser.create({ username, name, role, passwordHash: hash, email: `${username}@sedhealthcare.test` });
  const analyst1 = await U("analyst1", "Aisha Analyst", "Analyst");
  const analyst2 = await U("analyst2", "Arun Analyst", "Analyst");      // 2nd Analyst
  const qa1 = await U("qa1", "Qadir QA", "QA");
  const qa2 = await U("qa2", "Queenie QA", "QA");                        // 2nd QA
  const prod1 = await U("prod1", "Pooja Production", "Production");
  const reg1 = await U("reg1", "Raj Regulatory", "Regulatory");
  const admin1 = await U("admin1", "Adam Admin", "Admin");
  await U("locktest", "Lucky Lockout", "Analyst");                       // dedicated lockout user

  const actor = (u) => ({ id: String(u._id), name: u.name, role: u.role });
  const auditNow = (e) => AuditLog.create({ ...e, serverTime: new Date() });

  // ---- Products (domain 8) ----
  // Generic rule-demonstrator products (kept) + the five FIX-02 CoA products.
  await Product.create([
    // -- demonstrators kept for unit tests --
    { name: "Paracetamol Tablets IP 500mg", market: "India", ndmaPpm: 0.0, solvent: "Ethanol", solventApproved: true, apiCoA: { lotNo: "API-PARA-01", retestDate: days(400) }, f2: 62.3, residueLimit: 10, residueMeasured: 4 },
    { name: "Metformin 500mg", market: "India", ndmaPpm: 0.05, solvent: "Water", solventApproved: true, apiCoA: { lotNo: "API-MET-01", retestDate: days(300) } }, // NDMA hold
    { name: "Solvent-Issue Tablet", market: "India", ndmaPpm: 0.0, solvent: "Benzene", solventApproved: false }, // unapproved solvent block
    { name: "Unregistered Injection X", market: "India", isInjection: true, registered: false, ndmaPpm: 0.0 }, // unregistered injection flag
    // -- FIX-02 products (exact CoA values) --
    { name: "Metformin HCl 500mg Tablets", market: "India", ndmaPpm: 0.0, solvent: "Water", solventApproved: true, f2: 58.4, apiCoA: { lotNo: "API-MET-500", retestDate: days(500) }, residueLimit: 10, residueMeasured: 3 }, // B-2026-001
    { name: "Atorvastatin 20mg Tablets", market: "US", ndmaPpm: 0.0, solvent: "Methanol", solventApproved: true, f2: 49.9 }, // B-2026-002 (f2 fails similarity)
    { name: "Ceftriaxone 1g Sterile Injection", market: "India", isInjection: true, registered: true, ndmaPpm: 0.0 }, // B-2026-003
    { name: "Adalimumab 40mg/0.8mL Prefilled Syringe", market: "India", isInjection: true, registered: true, ndmaPpm: 0.0 }, // B-2026-004 (biologic)
    { name: "Losartan Potassium API", market: "US", ndmaPpm: 0.045, solvent: "Recovered Methanol", solventApproved: false, apiCoA: { lotNo: "API-LOS-05", retestDate: new Date("2028-12-21") } }, // B-2026-005: NDMA>0.03 hold + unapproved recovered solvent
  ].map((p) => ({ ...p, hold: p.ndmaPpm > 0.03, holdReason: p.ndmaPpm > 0.03 ? `NDMA ${p.ndmaPpm} ppm > 0.03 ppm limit` : "", blocked: !!(p.solvent && !p.solventApproved), blockedReason: (p.solvent && !p.solventApproved) ? `Unapproved solvent: ${p.solvent}` : "" })));

  // ---- Equipment (domain 7) ----
  const balOk = await Equipment.create({ code: "BAL-001", name: "Analytical Balance 1", kind: "balance", calibrationDueDate: days(90) });
  // FIX-02 B-2026-004 balance: calibration due 2026-12-01 (overdue as of today).
  const balOverdue = await Equipment.create({ code: "BAL-004", name: "Dispensing Balance 4", kind: "balance", calibrationDueDate: new Date("2026-12-01"), status: "overdue" });
  await Equipment.create({ code: "ROOM-01", name: "Granulation Room", kind: "room", pressurePa: 12 });
  await Equipment.create({ code: "ROOM-LOW", name: "Sampling Booth", kind: "room", pressurePa: 7 }); // <10 Pa alert

  // ---- Reference standards (domain 6) ----
  await ReferenceStandard.create({ code: "RS-PARA-OK", name: "Paracetamol RS", expiryDate: days(200) });
  await ReferenceStandard.create({ code: "RS-PARA-EXP", name: "Paracetamol RS (old)", expiryDate: days(-5) }); // expired → block
  // FIX-02 per-batch working standards (absolute expiries). WS-09 is expired (B-2026-005).
  await ReferenceStandard.create([
    { code: "WS-01", name: "Metformin WS", expiryDate: new Date("2027-06-30") },     // B-2026-001
    { code: "WS-02", name: "Atorvastatin WS", expiryDate: new Date("2027-05-01") },  // B-2026-002
    { code: "WS-03", name: "Ceftriaxone WS", expiryDate: new Date("2027-08-20") },   // B-2026-003
    { code: "WS-04", name: "Adalimumab WS", expiryDate: new Date("2027-09-30") },    // B-2026-004
    { code: "WS-09", name: "Losartan WS (expired)", expiryDate: new Date("2026-11-30") }, // B-2026-005 EXPIRED
  ]);

  // ---- Lab specs (domain 6): India⇒IP, US⇒USP ----
  await LabSpec.create([
    // demonstrators kept for unit tests
    { product: "Paracetamol Tablets IP 500mg", market: "India", method: "IP", analyte: "Assay", lower: 98.0, upper: 102.0 },
    { product: "Paracetamol Tablets IP 500mg", market: "US", method: "USP", analyte: "Assay", lower: 95.0, upper: 105.0 },
    { product: "Metformin 500mg", market: "India", method: "IP", analyte: "Assay", lower: 95.0, upper: 105.0 },
    // FIX-02 specs (exact min/max)
    { product: "Metformin HCl 500mg Tablets", market: "India", method: "IP", analyte: "Assay", lower: 98.0, upper: 102.0 },
    { product: "Atorvastatin 20mg Tablets", market: "US", method: "USP", analyte: "Assay", lower: 97.5, upper: 102.5 },
    { product: "Ceftriaxone 1g Sterile Injection", market: "India", method: "IP", analyte: "Assay", lower: 95.0, upper: 105.0 },
    { product: "Ceftriaxone 1g Sterile Injection", market: "US", method: "USP", analyte: "Assay", lower: 95.0, upper: 105.0 },
    { product: "Adalimumab 40mg/0.8mL Prefilled Syringe", market: "India", method: "IP", analyte: "Assay", lower: 90.0, upper: 110.0 },
    { product: "Losartan Potassium API", market: "US", method: "USP", analyte: "Assay", lower: 98.5, upper: 101.0 },
    { product: "Losartan Potassium API", market: "India", method: "IP", analyte: "Assay", lower: 98.5, upper: 101.0 },
  ]);

  // ---- Media fills (domain 9) ----
  await MediaFill.create({ line: "LINE-A", lastRunDate: days(-60), validUntil: days(120) });   // valid
  await MediaFill.create({ line: "LINE-B", lastRunDate: days(-250), validUntil: days(-20) });   // expired → blocks filling

  // helper: create a batch and two valid line-clearance signatures
  const makeCleared = async (batch, signerA, signerB) => {
    const b = await Batch.create(batch);
    const recordHash = canonicalHash(b.canonical());
    await ESignature.create([
      { recordType: "Batch", recordId: String(b._id), meaning: "Line clearance", signerId: String(signerA._id), signerName: signerA.name, role: signerA.role, serverTime: new Date(), recordHash, valid: true },
      { recordType: "Batch", recordId: String(b._id), meaning: "Line clearance", signerId: String(signerB._id), signerName: signerB.name, role: signerB.role, serverTime: new Date(), recordHash, valid: true },
    ]);
    return b;
  };

  // ---- FIX-02 batches (B-2026-001..005 mirror the CoA/eBMR CSV exactly) ----
  // B-2026-001: Metformin HCl 500mg Tablets, India (IP). Assay 99.6, f2 58.4, yield 99.2,
  // cal valid, WS valid, no deviations ⇒ PASS_RELEASE_ELIGIBLE. Dual-signed line clearance.
  const b1 = await makeCleared({ batchNo: "B-2026-001", product: "Metformin HCl 500mg Tablets", market: "India", type: "oral", status: "InProcess", lineClearanceDone: true, granulationStarted: true, yieldPercent: 99.2, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id), rev: 2 }, prod1, qa1);
  await LabResult.create({ batchNo: "B-2026-001", product: "Metformin HCl 500mg Tablets", market: "India", analyte: "Assay", raw: 99.6, value: 99.6, method: "IP", result: "Pass", locked: false });

  // B-2026-002: Atorvastatin 20mg Tablets, US (USP 97.5–102.5). Assay 96.4 ⇒ OOS (locked),
  // yield 96.99 ⇒ out of range investigation, f2 49.9 ⇒ fails similarity.
  // ⇒ HOLD_OOS_PHASE1_AND_YIELD_AND_F2_FAIL.
  const b2 = await Batch.create({ batchNo: "B-2026-002", product: "Atorvastatin 20mg Tablets", market: "US", type: "oral", status: "UnderInvestigation", lineClearanceDone: true, granulationStarted: true, yieldPercent: 96.99, investigationId: "DEV-9003", createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id) });
  await LabResult.create({ batchNo: "B-2026-002", product: "Atorvastatin 20mg Tablets", market: "US", analyte: "Assay", raw: 96.4, value: 96.4, method: "USP", result: "OOS", locked: true });
  await Deviation.create({ number: "DEV-9003", batchNo: "B-2026-002", product: "Atorvastatin 20mg Tablets", severity: "Major", category: "Yield", status: "Open", title: "Yield 96.99% below 97.0% lower bound" });

  // B-2026-003: Ceftriaxone 1g Sterile Injection, India & US. Open Critical deviation +
  // Sterility Pending + MediaFill Expired (LINE-B) ⇒ BLOCK. Stays blocked until the
  // deviation is closed AND the media fill is requalified AND sterility (+LAL/CCIT) pass.
  const b3 = await Batch.create({ batchNo: "B-2026-003", product: "Ceftriaxone 1g Sterile Injection", market: "India", type: "sterile", status: "Quarantine", lineClearanceDone: true, granulationStarted: false, sterilityResult: "Pending", lalResult: "Pending", ccitResult: "Pending", lotReleaseCert: "", createdById: String(prod1._id), createdByRole: "Production" });
  await Deviation.create({ number: "DEV-9001", batchNo: "B-2026-003", product: "Ceftriaxone 1g Sterile Injection", severity: "Critical", category: "Sterility", status: "Open", title: "Sterility assurance deviation" });

  // B-2026-004: Adalimumab 40mg/0.8mL PFS (biologic). Sterility/LAL/CCIT pass, but balance
  // calibration overdue (2026-12-01), cold-chain excursion 9.4°C and CDL/lot-release pending
  // ⇒ QUARANTINE_COLD_CHAIN_AND_LOCK_LOT_RELEASE. Full MCB→WCB→DS genealogy.
  const b4 = await Batch.create({ batchNo: "B-2026-004", product: "Adalimumab 40mg/0.8mL Prefilled Syringe", market: "India", type: "sterile", status: "Quarantine", lineClearanceDone: true, granulationStarted: false, yieldPercent: 97.8, sterilityResult: "Pass", lalResult: "Pass", ccitResult: "Pass", lotReleaseCert: "", coldChainExcursions: [{ tempC: 9.4, durationHrs: 3, at: new Date() }], genealogy: ["MCB-04", "WCB-04", "DS-04"], createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOverdue._id) });
  await LabResult.create({ batchNo: "B-2026-004", product: "Adalimumab 40mg/0.8mL Prefilled Syringe", market: "India", analyte: "Assay", raw: 101.8, value: 101.8, method: "IP", result: "Pass", locked: false });

  // B-2026-005: Losartan Potassium API, US (DMF) & India. Assay 99.8 in-spec, but expired
  // reference standard WS-09 (2026-11-30) + NDMA 0.045 ppm (>0.03) + unapproved recovered
  // solvent ⇒ HOLD_EXPIRED_REF_STD_AND_NITROSAMINE_OOS. Approved CoA retest date 2028-12-21.
  const b5 = await Batch.create({ batchNo: "B-2026-005", product: "Losartan Potassium API", market: "US", type: "oral", status: "Quarantine", lineClearanceDone: true, granulationStarted: true, yieldPercent: 98.1, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id) });
  await LabResult.create({ batchNo: "B-2026-005", product: "Losartan Potassium API", market: "US", analyte: "Assay", raw: 99.8, value: 99.8, method: "USP", result: "Pass", locked: false });

  // B-2026-006: the extra batch — only an open CAPA → release works after closure.
  const b6 = await makeCleared({ batchNo: "B-2026-006", product: "Metformin HCl 500mg Tablets", market: "India", type: "oral", status: "InProcess", lineClearanceDone: true, granulationStarted: true, yieldPercent: 100.0, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id), rev: 2 }, prod1, qa1);
  await CAPA.create({ number: "CAPA-9001", batchNo: "B-2026-006", product: "Metformin HCl 500mg Tablets", severity: "Major", status: "Open", title: "Process improvement CAPA" });

  // Creation audit entries so the audit screen is populated.
  for (const b of [b1, b2, b3, b4, b5, b6]) {
    await auditNow({ entity: "Batch", entityId: b.batchNo, action: "create", oldValue: null, newValue: b.canonical(), reason: "Seeded batch record (FIX-02)", userId: String(prod1._id), userName: prod1.name, role: "Production" });
  }

  // ---- FIX-01 AUD-9001: legacy signature whose hash is of EMPTY content. Per the change
  // request this MUST NOT be accepted as a valid signature, so it is stored invalid. ----
  await ESignature.create({ recordType: "FIX-01", recordId: "AUD-9001", meaning: "Legacy record signature (empty content) — rejected", signerId: String(admin1._id), signerName: admin1.name, role: "Admin", serverTime: new Date(), recordHash: EMPTY_SHA256, valid: false });
  await auditNow({ entity: "ESignature", entityId: "AUD-9001", action: "reject", newValue: { recordHash: EMPTY_SHA256, valid: false }, reason: "FIX-01 empty-content hash rejected — not a valid signature", userId: String(admin1._id), userName: admin1.name, role: "Admin" });

  // ---- A stability study + a clinical site (so those screens have data) ----
  await StabilityStudy.create({ product: "Metformin HCl 500mg Tablets", batchNo: "B-2026-001", market: "India", condition: conditionForMarket("India"), timepoints: DEFAULT_PULL_MONTHS.map((m) => ({ month: m, pulled: m <= 3, closed: m === 0, tests: ["Assay", "Dissolution", "Related Substances"].map((n) => ({ name: n, done: m === 0 })) })) });
  await ClinicalSite.create({ name: "Site 01 - Mumbai", protocol: "SED-001", approvals: { ec: true, regulatory: false }, registryId: "" });

  return {
    users: { analyst1: analyst1.username, analyst2: analyst2.username, qa1: qa1.username, qa2: qa2.username, prod1: prod1.username, reg1: reg1.username, admin1: admin1.username, locktest: "locktest" },
    batches: ["B-2026-001", "B-2026-002", "B-2026-003", "B-2026-004", "B-2026-005", "B-2026-006"],
  };
};

// CLI entry
if (process.argv[1] && process.argv[1].endsWith("pharmaSeed.js")) {
  (async () => {
    try {
      // Command-line flag only (captured before dotenv). If it appears solely in .env we refuse.
      const allowRemote = ALLOW_REMOTE_AT_LOAD === "yes";
      const allowRemoteFromEnvFile = ALLOW_REMOTE_AT_LOAD === undefined && process.env.ALLOW_REMOTE_PHARMA_SEED === "yes";

      const uri = await ensureLocalMongo(); // returns MONGO_URI unless USE_MEMORY_DB boots a local one
      const effectiveUri = uri || process.env.MONGO_URI;
      const { mode } = seedGateDecision(effectiveUri, { allowRemote, allowRemoteFromEnvFile });

      await mongoose.connect(effectiveUri);
      // Local mode may show host:port (it is local). Remote mode prints the db NAME only
      // (via runGuardedSeed) and never the address/credentials.
      if (mode === "local") {
        console.log("Seeding pharma data into", mongoose.connection.name, "@", mongoose.connection.host + ":" + mongoose.connection.port);
      }

      const { out } = await runGuardedSeed({ remote: mode === "remote" });

      console.log("✅ Pharma seed complete.");
      // Never print a real secret: show the dev default only, else point at the env var.
      const pwNote = (process.env.PHARMA_SEED_PASSWORD || "").trim()
        ? "password from $PHARMA_SEED_PASSWORD"
        : "password '" + DEFAULT_PASSWORD + "'";
      console.log("   Users (" + pwNote + "):", Object.values(out.users).join(", "));
      console.log("   Batches:", out.batches.join(", "));
      await mongoose.disconnect();
      await stopLocalMongo();
      process.exit(0);
    } catch (e) {
      console.error("❌ Seed failed:", e.message);
      try { await mongoose.disconnect(); } catch { /* ignore */ }
      try { await stopLocalMongo(); } catch { /* ignore */ }
      process.exit(1);
    }
  })();
}
