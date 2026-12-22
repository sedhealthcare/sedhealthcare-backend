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

test("unregistered injection is flagged", async () => {
  const analyst = await loginAs("analyst1");
  const qa = await loginAs("qa1");
  // need a spec for the injection to enter a result
  await api().post("/api/pharma/lab/specs").set(H(qa)).send({ product: "Unregistered Injection X", market: "India", analyte: "Assay", lower: 95, upper: 105, reason: "assay spec setup" });
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-INJ-1", product: "Unregistered Injection X", market: "India", analyte: "Assay", value: 100.0, reason: "assay" });
  assert.equal(res.body.unregisteredInjection, true);
});
