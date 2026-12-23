import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs, batchIdByNo } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

const newBatch = async (prod) => (await api().post("/api/pharma/batches").set(H(prod))
  .send({ product: "Paracetamol Tablets IP 500mg", market: "India", type: "oral", reason: "batch for test" })).body._id;

test("granulation blocked without two line-clearance signatures (409)", async () => {
  const prod = await loginAs("prod1");
  const id = await newBatch(prod);
  const res = await api().post(`/api/pharma/batches/${id}/granulation`).set(H(prod)).send({ reason: "start granulation" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "NO_LINE_CLEARANCE");
});

test("granulation allowed after two signatures", async () => {
  const prod = await loginAs("prod1");
  const qa1 = await loginAs("qa1");
  const qa2 = await loginAs("qa2");
  const id = await newBatch(prod);
  await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa1)).send({ password: "Pharma@123", reason: "line clear 1" });
  await api().post(`/api/pharma/batches/${id}/line-clearance`).set(H(qa2)).send({ password: "Pharma@123", reason: "line clear 2" });
  const res = await api().post(`/api/pharma/batches/${id}/granulation`).set(H(prod)).send({ reason: "start granulation" });
  assert.equal(res.status, 200);
  assert.equal(res.body.granulationStarted, true);
});

test("yield boundaries: 97.0 and 101.0 pass, outside opens investigation", async () => {
  const prod = await loginAs("prod1");
  const mk = async (y) => {
    const id = await newBatch(prod);
    const r = await api().post(`/api/pharma/batches/${id}/yield`).set(H(prod)).send({ yieldPercent: y, reason: "yield record" });
    return r.body;
  };
  assert.equal((await mk(97.0)).inRange, true, "97.0 is in range");
  assert.equal((await mk(101.0)).inRange, true, "101.0 is in range");
  const low = await mk(96.9);
  assert.equal(low.inRange, false);
  assert.ok(low.investigation && low.investigation.severity === "Major", "opens Major investigation");
  const high = await mk(101.1);
  assert.equal(high.inRange, false);
  assert.ok(high.investigation, "101.1 opens investigation");
});

// Matrix TC-010: must NOT round before checking — 96.99 and 101.01 open an
// investigation; 97.0 and 101.0 (exact edges) pass.
test("yield is not rounded before the range check: 96.99 and 101.01 open investigation", async () => {
  const prod = await loginAs("prod1");
  const mk = async (y) => {
    const id = await newBatch(prod);
    const r = await api().post(`/api/pharma/batches/${id}/yield`).set(H(prod)).send({ yieldPercent: y, reason: "yield record" });
    return r.body;
  };
  const justLow = await mk(96.99);
  assert.equal(justLow.inRange, false, "96.99 must fail (no rounding up to 97.0)");
  assert.ok(justLow.investigation, "96.99 opens investigation");
  const justHigh = await mk(101.01);
  assert.equal(justHigh.inRange, false, "101.01 must fail (no rounding down to 101.0)");
  assert.ok(justHigh.investigation, "101.01 opens investigation");
  assert.equal((await mk(97.0)).inRange, true, "97.0 edge passes");
  assert.equal((await mk(101.0)).inRange, true, "101.0 edge passes");
});

test("release blocked by open Critical deviation (B-2026-003)", async () => {
  const qa = await loginAs("qa2");
  const id = await batchIdByNo(qa, "B-2026-003");
  const res = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa)).send({ password: "Pharma@123", reason: "release attempt" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "RELEASE_BLOCKED");
});

test("release blocked by open CAPA, succeeds after closure (B-2026-006)", async () => {
  const qa1 = await loginAs("qa1");
  const qa2 = await loginAs("qa2");
  const id = await batchIdByNo(qa2, "B-2026-006");
  // blocked while CAPA open
  const blocked = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "release attempt" });
  assert.equal(blocked.status, 409);
  // close the CAPA
  const capa = (await api().get("/api/pharma/capa?batchNo=B-2026-006").set(H(qa1))).body[0];
  const close = await api().post(`/api/pharma/capa/${capa._id}/close`).set(H(qa1)).send({ reason: "CAPA effectiveness verified" });
  assert.equal(close.status, 200);
  // now release succeeds (qa2 is not the author, not a prior release signer)
  const ok = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "batch release" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.status, "Released");
});

test("release blocked when weighing balance calibration overdue (B-2026-004)", async () => {
  const qa = await loginAs("qa2");
  const id = await batchIdByNo(qa, "B-2026-004");
  const res = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa)).send({ password: "Pharma@123", reason: "release attempt" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "CALIBRATION_OVERDUE");
});

test("genealogy endpoint returns components", async () => {
  const admin = await loginAs("admin1");
  const id = await batchIdByNo(admin, "B-2026-001");
  const res = await api().get(`/api/pharma/batches/${id}/genealogy`).set(H(admin));
  assert.equal(res.status, 200);
  assert.equal(res.body.batchNo, "B-2026-001");
  assert.ok(Array.isArray(res.body.components));
});
