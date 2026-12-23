// FIX-02: the five seeded batches B-2026-001..005 must reproduce the CoA/eBMR CSV
// dispositions exactly. B-2026-006 is the extra "open CAPA only" batch (see batch.test.js).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs, batchIdByNo } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });
const getBatch = async (t, no) => (await api().get(`/api/pharma/batches/${await batchIdByNo(t, no)}`).set(H(t))).body;
const specFor = async (t, product, market) =>
  (await api().get(`/api/pharma/lab/specs?product=${encodeURIComponent(product)}&market=${market}`).set(H(t))).body[0];
const productByName = async (t, name) =>
  (await api().get("/api/pharma/products").set(H(t))).body.find((p) => p.name === name);

test("B-2026-001 Metformin HCl (India/IP) is PASS_RELEASE_ELIGIBLE", async () => {
  const qa = await loginAs("qa1");
  const b = await getBatch(qa, "B-2026-001");
  assert.equal(b.product, "Metformin HCl 500mg Tablets");
  assert.equal(b.market, "India");
  assert.equal(b.yieldPercent, 99.2);
  assert.equal(b.releasable, true, JSON.stringify(b.releaseBlockers));
  const spec = await specFor(qa, "Metformin HCl 500mg Tablets", "India");
  assert.equal(spec.lower, 98.0); assert.equal(spec.upper, 102.0); assert.equal(spec.method, "IP");
});

test("B-2026-002 Atorvastatin (US/USP) HOLD: OOS + yield 96.99 + f2 49.9", async () => {
  const qa = await loginAs("qa1");
  const b = await getBatch(qa, "B-2026-002");
  assert.equal(b.product, "Atorvastatin 20mg Tablets");
  assert.equal(b.market, "US");
  assert.equal(b.yieldPercent, 96.99);
  assert.equal(b.releasable, false);
  const blockers = b.releaseBlockers.join(" | ");
  assert.match(blockers, /OOS/i);
  assert.match(blockers, /Yield 96\.99/);
  const spec = await specFor(qa, "Atorvastatin 20mg Tablets", "US");
  assert.equal(spec.lower, 97.5); assert.equal(spec.upper, 102.5); assert.equal(spec.method, "USP");
  const prod = await productByName(qa, "Atorvastatin 20mg Tablets");
  assert.equal(prod.f2, 49.9); // fails f2 >= 50.0 similarity
});

test("B-2026-003 Ceftriaxone sterile stays BLOCKED until deviation + media fill + sterility cleared", async () => {
  const prod = await loginAs("prod1");
  const qa1 = await loginAs("qa1");
  const qa2 = await loginAs("qa2");
  const id = await batchIdByNo(qa2, "B-2026-003");

  // Blocked now: open Critical deviation + sterility pending + lot cert missing.
  const b = (await api().get(`/api/pharma/batches/${id}`).set(H(qa2))).body;
  assert.equal(b.product, "Ceftriaxone 1g Sterile Injection");
  assert.equal(b.releasable, false);
  const blk = b.releaseBlockers.join(" | ");
  assert.match(blk, /Critical deviation/i);
  assert.match(blk, /Sterility/i);

  // Media fill LINE-B is expired ⇒ filling blocked.
  const fill = await api().post(`/api/pharma/batches/${id}/filling`).set(H(prod)).send({ line: "LINE-B", reason: "start filling B3" });
  assert.equal(fill.status, 409);
  assert.equal(fill.body.code, "MEDIA_FILL_EXPIRED");

  // Still blocked after ONLY closing the deviation (sterility still pending).
  const dev = (await api().get("/api/pharma/deviations?batchNo=B-2026-003").set(H(qa1))).body[0];
  await api().post(`/api/pharma/deviations/${dev._id}/close`).set(H(qa1)).send({ reason: "root cause fixed and verified" });
  let rel = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "attempt release" });
  assert.equal(rel.status, 409, "still blocked until sterility cleared");

  // Clear sterility/LAL/CCIT + lot cert ⇒ releasable.
  await api().post(`/api/pharma/batches/${id}/sterile`).set(H(prod))
    .send({ sterilityResult: "Pass", lalResult: "Pass", ccitResult: "Pass", lotReleaseCert: "LRC-003", coldChainExcursions: [], reason: "all sterile tests passed" });
  rel = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "sterile release after full clearance" });
  assert.equal(rel.status, 200, JSON.stringify(rel.body));
  assert.equal(rel.body.status, "Released");
});

test("B-2026-004 Adalimumab biologic: cold-chain quarantine + lot-release lock + overdue cal + genealogy", async () => {
  const qa = await loginAs("qa1");
  const b = await getBatch(qa, "B-2026-004");
  assert.equal(b.product, "Adalimumab 40mg/0.8mL Prefilled Syringe");
  assert.equal(b.status, "Quarantine");
  assert.equal(b.sterilityResult, "Pass");
  assert.ok((b.coldChainExcursions || []).some((e) => e.tempC === 9.4));
  assert.equal(b.releasable, false);

  // Release blocked — overdue calibration is reported first.
  const id = await batchIdByNo(qa, "B-2026-004");
  const rel = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa)).send({ password: "Pharma@123", reason: "attempt release" });
  assert.equal(rel.status, 409);
  assert.equal(rel.body.code, "CALIBRATION_OVERDUE");

  // Genealogy MCB → WCB → DS renders.
  const gen = await api().get(`/api/pharma/batches/${id}/genealogy`).set(H(qa));
  assert.deepEqual(gen.body.components, ["MCB-04", "WCB-04", "DS-04"]);
});

test("B-2026-005 Losartan API HOLD: expired ref std WS-09 + NDMA 0.045 + unapproved recovered solvent", async () => {
  const qa = await loginAs("qa1");
  const analyst = await loginAs("analyst1");
  const b = await getBatch(qa, "B-2026-005");
  assert.equal(b.product, "Losartan Potassium API");

  // Product-level hold: NDMA > 0.03 and unapproved recovered solvent.
  const prod = await productByName(qa, "Losartan Potassium API");
  assert.equal(prod.hold, true);
  assert.equal(prod.blocked, true);

  // Expired reference standard WS-09 blocks a QC assay entry.
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-2026-005", product: "Losartan Potassium API", market: "US", analyte: "Assay", value: 99.8, refStandardCode: "WS-09", reason: "assay with WS-09" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "REF_STD_EXPIRED");

  // Approved CoA exposes a retest date (2028-12-21).
  const detail = (await api().get(`/api/pharma/products/${prod._id}`).set(H(qa))).body;
  assert.ok(detail.retestDate);
  assert.equal(new Date(detail.retestDate).toISOString().slice(0, 10), "2028-12-21");
});
