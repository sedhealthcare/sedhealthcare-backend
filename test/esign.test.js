import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs, batchIdByNo } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

const newBatch = async (prod) => {
  const res = await api().post("/api/pharma/batches").set(H(prod))
    .send({ product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", reason: "new batch for esign test" });
  return res.body._id;
};

test("signing requires correct password (wrong → 401)", async () => {
  const prod = await loginAs("prod1");
  const qa = await loginAs("qa1");
  const id = await newBatch(prod);
  const res = await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa))
    .send({ password: "WRONG", reason: "line clearance" });
  assert.equal(res.status, 401);
  assert.equal(res.body.code, "ESIGN_PASSWORD");
});

test("self-approval is blocked (author cannot sign own record)", async () => {
  const prod = await loginAs("prod1");
  const id = await newBatch(prod); // created by prod1
  const res = await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(prod))
    .send({ password: "Pharma@123", reason: "line clearance" });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, "SELF_APPROVAL");
});

test("two DIFFERENT users complete line clearance", async () => {
  const prod = await loginAs("prod1");
  const qa1 = await loginAs("qa1");
  const qa2 = await loginAs("qa2");
  const id = await newBatch(prod);
  const r1 = await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa1)).send({ password: "Pharma@123", reason: "line clearance 1" });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.lineClearanceDone, false, "one signature is not enough");
  const r2 = await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa2)).send({ password: "Pharma@123", reason: "line clearance 2" });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.lineClearanceDone, true, "two distinct signatures complete clearance");
});

test("same user cannot sign the same step twice (409)", async () => {
  const prod = await loginAs("prod1");
  const qa1 = await loginAs("qa1");
  const id = await newBatch(prod);
  await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa1)).send({ password: "Pharma@123", reason: "line clearance 1" });
  const dup = await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa1)).send({ password: "Pharma@123", reason: "line clearance again" });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, "DUPLICATE_SIGNER");
});

test("later changes invalidate existing signatures", async () => {
  const prod = await loginAs("prod1");
  const admin = await loginAs("admin1");
  // B-2026-001 has two valid seeded line-clearance signatures
  const id = await batchIdByNo(admin, "B-2026-001");
  const before = await api().get(`/api/pharma/batches/${id}`).set(H(admin));
  assert.ok(before.body.signatures.every((s) => s.valid), "seeded signatures start valid");
  // change the batch (yield is part of the canonical hash)
  await api().post(`/api/pharma/batches/${id}/yield`).set(H(prod)).send({ yieldPercent: 98.1, reason: "yield re-measure" });
  const after = await api().get(`/api/pharma/batches/${id}`).set(H(admin));
  assert.ok(after.body.signatures.every((s) => s.valid === false), "signatures invalidated after change");
});

test("stale concurrent edit is rejected (409)", async () => {
  const prod = await loginAs("prod1");
  const admin = await loginAs("admin1");
  const id = await batchIdByNo(admin, "B-2026-004");
  const cur = await api().get(`/api/pharma/batches/${id}`).set(H(admin));
  const staleRev = cur.body.rev - 1;
  const res = await api().post(`/api/pharma/batches/${id}/yield`).set(H(prod)).send({ yieldPercent: 100, expectedRev: staleRev, reason: "stale write" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "STALE_EDIT");
});
