import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";
import { roundTo } from "../controllers/pharma/labController.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("assay value rounds to 1 decimal (half-up)", () => {
  assert.equal(roundTo(99.44, 1), 99.4);
  assert.equal(roundTo(99.45, 1), 99.5); // boundary half-up
  assert.equal(roundTo(100.05, 1), 100.1);
});

test("in-spec result passes; India uses IP spec", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-2026-001", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", value: 100.0, refStandardCode: "RS-PARA-OK", reason: "assay test" });
  assert.equal(res.status, 201);
  assert.equal(res.body.result, "Pass");
  assert.equal(res.body.method, "IP");
});

test("boundary: value just outside spec is OOS and locks", async () => {
  const analyst = await loginAs("analyst1");
  // India IP spec is 98.0–102.0; 97.9 rounds to 97.9 → OOS
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-2026-007", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", value: 97.94, refStandardCode: "RS-PARA-OK", reason: "assay oos" });
  assert.equal(res.body.result, "OOS");
  assert.equal(res.body.locked, true);
});

test("OOS unlocks after QA Phase I sign-off", async () => {
  const analyst = await loginAs("analyst1");
  const qa = await loginAs("qa1");
  const oos = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-2026-008", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", value: 90.0, reason: "assay oos" });
  const id = oos.body._id;
  const res = await api().post(`/api/pharma/lab/results/${id}/phase1`).set(H(qa)).send({ password: "Pharma@123", reason: "phase I investigation complete" });
  assert.equal(res.status, 200);
  assert.equal(res.body.locked, false);
  assert.ok(res.body.phase1SignOffId);
});

test("expired reference standard blocks entry (409)", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-2026-009", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", value: 100.0, refStandardCode: "RS-PARA-EXP", reason: "assay" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "REF_STD_EXPIRED");
});

test("OOT alert when value is beyond 3 SD of history", async () => {
  const analyst = await loginAs("analyst1");
  const base = { product: "Metformin 500mg", market: "India", analyte: "Assay", reason: "assay history" };
  // tight history ~100.0 (spec 95–105), then a within-spec but aberrant value
  for (const v of [100.0, 100.1, 99.9, 100.0, 100.1]) {
    await api().post("/api/pharma/lab/results").set(H(analyst)).send({ ...base, batchNo: "B-MET-H", value: v });
  }
  const res = await api().post("/api/pharma/lab/results").set(H(analyst)).send({ ...base, batchNo: "B-MET-H", value: 104.0 });
  assert.equal(res.body.result, "OOT");
  assert.equal(res.body.oot, true);
});

// Matrix TC-014: assay 97.94 = OOS, 97.96 = pass (half-up rounding against 98.0
// lower spec), and 98.6 raises an OOT alert against a control chart of mean 100.1 / SD 0.3.
test("assay OOS/pass boundary and OOT alert (mean 100.1, SD 0.3)", async () => {
  const qa = await loginAs("qa1");
  const analyst = await loginAs("analyst1");

  // Dedicated specs so the OOT history is exactly the matrix control chart.
  await api().post("/api/pharma/lab/specs").set(H(qa)).send({ product: "TC14 Boundary", market: "India", analyte: "Assay", lower: 98.0, upper: 102.0, reason: "tc14 boundary spec" });
  await api().post("/api/pharma/lab/specs").set(H(qa)).send({ product: "TC14 Trend", market: "India", analyte: "Assay", lower: 98.0, upper: 102.0, reason: "tc14 trend spec" });

  const enter = (product, value, batchNo) => api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ product, market: "India", analyte: "Assay", value, batchNo, reason: "tc14 assay" });

  // 97.94 → 97.9 → below 98.0 → OOS; 97.96 → 98.0 → in spec → pass.
  const oos = await enter("TC14 Boundary", 97.94, "B-TC14-A");
  assert.equal(oos.body.result, "OOS");
  const pass = await enter("TC14 Boundary", 97.96, "B-TC14-B");
  assert.equal(pass.body.result, "Pass");

  // Control chart: 99.8, 100.1, 100.4 ⇒ mean 100.1, sample SD 0.3. Then 98.6 is
  // 1.5 below the mean = 5 SD ⇒ beyond ±3 SD ⇒ OOT (but still in spec).
  for (const v of [99.8, 100.1, 100.4]) {
    const r = await enter("TC14 Trend", v, "B-TC14-H");
    assert.equal(r.body.result, "Pass");
  }
  const oot = await enter("TC14 Trend", 98.6, "B-TC14-H");
  assert.equal(oot.body.result, "OOT");
  assert.equal(oot.body.oot, true);
});

test("unregistered injection is flagged", async () => {
  const analyst = await loginAs("analyst1");
  const qa = await loginAs("qa1");
  // need a spec for the injection to enter a result
  await api().post("/api/pharma/lab/specs").set(H(qa)).send({ product: "Unregistered Injection X", market: "India", analyte: "Assay", lower: 95, upper: 105, reason: "assay spec setup" });
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-INJ-1", product: "Unregistered Injection X", market: "India", analyte: "Assay", value: 100.0, reason: "assay" });
  assert.equal(res.body.unregisteredInjection, true);
});
