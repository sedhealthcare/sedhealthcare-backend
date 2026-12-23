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

export const seed = async () => {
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
  const seedPassword = resolveSeedPassword();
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
  await Product.create([
    { name: "Paracetamol Tablets IP 500mg", market: "India", ndmaPpm: 0.0, solvent: "Ethanol", solventApproved: true, apiCoA: { lotNo: "API-PARA-01", retestDate: days(400) }, f2: 62.3, residueLimit: 10, residueMeasured: 4 },
    { name: "Metformin 500mg", market: "India", ndmaPpm: 0.05, solvent: "Water", solventApproved: true, apiCoA: { lotNo: "API-MET-01", retestDate: days(300) } }, // NDMA hold
    { name: "Solvent-Issue Tablet", market: "India", ndmaPpm: 0.0, solvent: "Benzene", solventApproved: false }, // unapproved solvent block
    { name: "Ceftriaxone Injection", market: "India", isInjection: true, registered: true, ndmaPpm: 0.0 },
    { name: "Unregistered Injection X", market: "India", isInjection: true, registered: false, ndmaPpm: 0.0 }, // unregistered injection flag
  ].map((p) => ({ ...p, hold: p.ndmaPpm > 0.03, holdReason: p.ndmaPpm > 0.03 ? `NDMA ${p.ndmaPpm} ppm > 0.03 ppm limit` : "", blocked: !!(p.solvent && !p.solventApproved), blockedReason: (p.solvent && !p.solventApproved) ? `Unapproved solvent: ${p.solvent}` : "" })));

  // ---- Equipment (domain 7) ----
  const balOk = await Equipment.create({ code: "BAL-001", name: "Analytical Balance 1", kind: "balance", calibrationDueDate: days(90) });
  const balOverdue = await Equipment.create({ code: "BAL-004", name: "Dispensing Balance 4", kind: "balance", calibrationDueDate: days(-10), status: "overdue" }); // overdue → B-2026-004
  await Equipment.create({ code: "ROOM-01", name: "Granulation Room", kind: "room", pressurePa: 12 });
  await Equipment.create({ code: "ROOM-LOW", name: "Sampling Booth", kind: "room", pressurePa: 7 }); // <10 Pa alert

  // ---- Reference standards (domain 6) ----
  await ReferenceStandard.create({ code: "RS-PARA-OK", name: "Paracetamol RS", expiryDate: days(200) });
  await ReferenceStandard.create({ code: "RS-PARA-EXP", name: "Paracetamol RS (old)", expiryDate: days(-5) }); // expired → block

  // ---- Lab specs (domain 6): India⇒IP, US⇒USP ----
  await LabSpec.create([
    { product: "Paracetamol Tablets IP 500mg", market: "India", method: "IP", analyte: "Assay", lower: 98.0, upper: 102.0 },
    { product: "Paracetamol Tablets IP 500mg", market: "US", method: "USP", analyte: "Assay", lower: 95.0, upper: 105.0 },
    { product: "Metformin 500mg", market: "India", method: "IP", analyte: "Assay", lower: 95.0, upper: 105.0 },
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

  // ---- FIX-02 batches ----
  // B-2026-001: clean oral batch, line clearance (2 signers), granulation, in-range yield.
  const b1 = await makeCleared({ batchNo: "B-2026-001", product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", status: "InProcess", lineClearanceDone: true, granulationStarted: true, yieldPercent: 99.5, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id), rev: 2 }, prod1, qa1);

  // B-2026-002: oral batch with an OOS lab result locked → release blocked.
  const b2 = await Batch.create({ batchNo: "B-2026-002", product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", status: "UnderInvestigation", lineClearanceDone: true, granulationStarted: true, yieldPercent: 100.2, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id) });
  await LabResult.create({ batchNo: "B-2026-002", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", raw: 94.3, value: 94.3, method: "IP", result: "OOS", locked: true });

  // B-2026-003: sterile, blocked until deviation closed AND media fill AND sterility cleared.
  const b3 = await Batch.create({ batchNo: "B-2026-003", product: "Ceftriaxone Injection", market: "India", type: "sterile", status: "Quarantine", lineClearanceDone: true, granulationStarted: false, sterilityResult: "Pending", lalResult: "Pending", ccitResult: "Pending", lotReleaseCert: "", createdById: String(prod1._id), createdByRole: "Production" });
  await Deviation.create({ number: "DEV-9001", batchNo: "B-2026-003", product: "Ceftriaxone Injection", severity: "Critical", category: "Sterility", status: "Open", title: "Sterility assurance deviation" });

  // B-2026-004: oral batch showing overdue calibration (its weighing balance is overdue).
  const b4 = await Batch.create({ batchNo: "B-2026-004", product: "Metformin 500mg", market: "India", type: "oral", status: "InProcess", lineClearanceDone: true, granulationStarted: true, yieldPercent: 99.0, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOverdue._id) });

  // B-2026-005: yield out of range → investigation (Major deviation) + blocked.
  const b5 = await Batch.create({ batchNo: "B-2026-005", product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", status: "UnderInvestigation", lineClearanceDone: true, granulationStarted: true, yieldPercent: 95.0, investigationId: "DEV-9002", createdById: String(prod1._id), createdByRole: "Production" });
  await Deviation.create({ number: "DEV-9002", batchNo: "B-2026-005", product: "Paracetamol Tablets IP 500mg", severity: "Major", category: "Yield", status: "Open", title: "Yield 95.0% out of range" });

  // B-2026-006: only an open CAPA → release works after closure.
  const b6 = await makeCleared({ batchNo: "B-2026-006", product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", status: "InProcess", lineClearanceDone: true, granulationStarted: true, yieldPercent: 100.0, createdById: String(prod1._id), createdByRole: "Production", weighingEquipmentId: String(balOk._id), rev: 2 }, prod1, qa1);
  await CAPA.create({ number: "CAPA-9001", batchNo: "B-2026-006", product: "Paracetamol Tablets IP 500mg", severity: "Major", status: "Open", title: "Process improvement CAPA" });

  // Creation audit entries so the audit screen is populated.
  for (const b of [b1, b2, b3, b4, b5, b6]) {
    await auditNow({ entity: "Batch", entityId: b.batchNo, action: "create", oldValue: null, newValue: b.canonical(), reason: "Seeded batch record (FIX-02)", userId: String(prod1._id), userName: prod1.name, role: "Production" });
  }

  // ---- FIX-01 AUD-9001: legacy signature whose hash is of EMPTY content (real SHA-256). ----
  await ESignature.create({ recordType: "FIX-01", recordId: "AUD-9001", meaning: "Legacy record signature (empty content)", signerId: String(admin1._id), signerName: admin1.name, role: "Admin", serverTime: new Date(), recordHash: EMPTY_SHA256, valid: true });
  await auditNow({ entity: "ESignature", entityId: "AUD-9001", action: "import", newValue: { recordHash: EMPTY_SHA256 }, reason: "FIX-01 legacy signature import (empty-content hash)", userId: String(admin1._id), userName: admin1.name, role: "Admin" });

  // ---- A stability study + a clinical site (so those screens have data) ----
  await StabilityStudy.create({ product: "Paracetamol Tablets IP 500mg", batchNo: "B-2026-001", market: "India", condition: conditionForMarket("India"), timepoints: DEFAULT_PULL_MONTHS.map((m) => ({ month: m, pulled: m <= 3, closed: m === 0, tests: ["Assay", "Dissolution", "Related Substances"].map((n) => ({ name: n, done: m === 0 })) })) });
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
      const uri = await ensureLocalMongo();
      if (!isLocalUri(uri || process.env.MONGO_URI)) {
        throw new Error(`Refusing to seed: MONGO_URI is not local → ${process.env.MONGO_URI}`);
      }
      await mongoose.connect(uri || process.env.MONGO_URI);
      console.log("Seeding pharma data into", mongoose.connection.name, "@", mongoose.connection.host + ":" + mongoose.connection.port);
      const out = await seed();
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
      process.exit(1);
    }
  })();
}
