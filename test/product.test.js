import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("NDMA boundary: 0.03 ppm ok, above 0.03 → hold", async () => {
  const analyst = await loginAs("analyst1");
  const edge = await api().post("/api/pharma/products").set(H(analyst)).send({ name: "NDMA-Edge", ndmaPpm: 0.03, reason: "coa review" });
  assert.equal(edge.body.hold, false, "exactly 0.03 is within limit");
  const over = await api().post("/api/pharma/products").set(H(analyst)).send({ name: "NDMA-Over", ndmaPpm: 0.031, reason: "coa review" });
  assert.equal(over.body.hold, true);
});

test("seeded Metformin is on NDMA hold (0.05 ppm)", async () => {
  const analyst = await loginAs("analyst1");
  const list = await api().get("/api/pharma/products").set(H(analyst));
  const met = list.body.find((p) => p.name === "Metformin 500mg");
  assert.equal(met.hold, true);
});

test("unapproved solvent blocks the product", async () => {
  const analyst = await loginAs("analyst1");
  const list = await api().get("/api/pharma/products").set(H(analyst));
  const p = list.body.find((x) => x.name === "Solvent-Issue Tablet");
  assert.equal(p.blocked, true);
});

test("API CoA exposes a retest date", async () => {
  const analyst = await loginAs("analyst1");
  const list = await api().get("/api/pharma/products").set(H(analyst));
  const para = list.body.find((p) => p.name === "Paracetamol Tablets IP 500mg");
  const detail = await api().get(`/api/pharma/products/${para._id}`).set(H(analyst));
  assert.ok(detail.body.retestDate, "retest date present");
});

test("f2 boundary: 50.0 passes, 49.9 fails", async () => {
  const analyst = await loginAs("analyst1");
  const pass = await api().post("/api/pharma/products/f2").set(H(analyst)).send({ f2: 50.0 });
  assert.equal(pass.body.pass, true);
  const fail = await api().post("/api/pharma/products/f2").set(H(analyst)).send({ f2: 49.9 });
  assert.equal(fail.body.pass, false);
});

test("residue above limit blocks the equipment", async () => {
  const analyst = await loginAs("analyst1");
  const over = await api().post("/api/pharma/products/residue").set(H(analyst)).send({ equipmentCode: "BAL-001", residueMeasured: 12, residueLimit: 10, reason: "cleaning" });
  assert.equal(over.body.blocked, true);
  assert.equal(over.body.equipment.status, "blocked");
  const under = await api().post("/api/pharma/products/residue").set(H(analyst)).send({ residueMeasured: 5, residueLimit: 10, reason: "cleaning" });
  assert.equal(under.body.blocked, false);
});
