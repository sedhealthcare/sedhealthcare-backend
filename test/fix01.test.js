// FIX-01: 21 CFR Part 11 audit-trail / e-signature edge cases.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";
import ESignature from "../models/pharma/ESignature.js";
import Batch from "../models/pharma/Batch.js";
import { verifySignatures, isEmptyContentHash } from "../services/esignService.js";
import { EMPTY_SHA256 } from "../services/hashService.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

// AUD-9001: the hash is SHA-256 of EMPTY content — must never be a valid signature,
// even though the raw fixture labels it ACCEPT (explicit instruction overrides).
test("AUD-9001 empty-content hash is NOT accepted as a valid signature", async () => {
  assert.equal(isEmptyContentHash(EMPTY_SHA256), true);
  const sig = await ESignature.findOne({ recordType: "FIX-01", recordId: "AUD-9001" });
  assert.ok(sig, "AUD-9001 signature is present");
  assert.equal(sig.valid, false, "empty-content signature must be invalid");
});

test("verifySignatures invalidates any signature carrying the empty-content hash", async () => {
  const b = await Batch.create({ batchNo: "B-EMPTY-HASH", product: "X", market: "India", type: "oral", yieldPercent: 99.0 });
  // Inject an (incorrectly) valid empty-hash signature, then re-verify.
  await ESignature.create({ recordType: "Batch", recordId: String(b._id), meaning: "Approved", signerId: "x", signerName: "X", role: "QA", serverTime: new Date(), recordHash: EMPTY_SHA256, valid: true });
  const sigs = await verifySignatures(b, "Batch");
  assert.equal(sigs.find((s) => s.recordHash === EMPTY_SHA256).valid, false);
});

// AUD-9002: backdated client timestamp is ignored (server time used) and a
// whitespace / <5-char reason is rejected.
test("AUD-9002 backdated client time is ignored and blank reason rejected", async () => {
  const analyst = await loginAs("analyst1");
  // Whitespace-only reason ⇒ 400.
  const blank = await api().post("/api/pharma/audit").set(H(analyst))
    .send({ entity: "LabResult", entityId: "BATCH-2026-002", field: "assay_pct", action: "update", oldValue: "96.4", newValue: "98.5", reason: "   " });
  assert.equal(blank.status, 400);

  // Valid change with a backdated client timestamp ⇒ server stamps its own time.
  const res = await api().post("/api/pharma/audit").set(H(analyst))
    .send({ entity: "LabResult", entityId: "BATCH-2026-002", field: "assay_pct", action: "update", oldValue: "96.4", newValue: "98.5", reason: "corrected per investigation", clientTime: "2026-12-20T02:00:00Z", serverTime: "2020-01-01T00:00:00Z" });
  assert.equal(res.status, 201);
  assert.ok(new Date(res.body.serverTime).getFullYear() >= 2026, "server time is authoritative, not the client value");
});

// AUD-9004: deleting a GxP audit entry is refused even for an admin.
test("AUD-9004 audit-trail delete attempt is refused (403)", async () => {
  const admin = await loginAs("admin1");
  const entry = (await api().get("/api/pharma/audit").set(H(admin))).body[0];
  const del = await api().delete(`/api/pharma/audit/${entry._id}`).set(H(admin)).send({ reason: "purge attempt" });
  assert.equal(del.status, 403);
});
