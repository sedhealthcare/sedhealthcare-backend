import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("condition is set by market: India 30C/75%, US 25C/60%", async () => {
  const analyst = await loginAs("analyst1");
  const ind = await api().post("/api/pharma/stability").set(H(analyst)).send({ product: "Paracetamol Tablets IP 500mg", market: "India", tests: ["Assay"], reason: "study" });
  assert.equal(ind.body.condition, "30C/75%RH");
  const us = await api().post("/api/pharma/stability").set(H(analyst)).send({ product: "Paracetamol Tablets IP 500mg", market: "US", tests: ["Assay"], reason: "study" });
  assert.equal(us.body.condition, "25C/60%RH");
});

test("closing a timepoint with a missing test is blocked (409); succeeds once complete", async () => {
  const analyst = await loginAs("analyst1");
  const study = (await api().post("/api/pharma/stability").set(H(analyst)).send({ product: "P", market: "India", tests: ["Assay", "Dissolution"], reason: "study" })).body;
  const id = study._id;
  // record only one test at month 3
  await api().post(`/api/pharma/stability/${id}/test`).set(H(analyst)).send({ month: 3, testName: "Assay", done: true, reason: "assay done" });
  const blocked = await api().post(`/api/pharma/stability/${id}/close`).set(H(analyst)).send({ month: 3, reason: "close m3" });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "MISSING_TESTS");
  // complete the other test
  await api().post(`/api/pharma/stability/${id}/test`).set(H(analyst)).send({ month: 3, testName: "Dissolution", done: true, reason: "diss done" });
  const ok = await api().post(`/api/pharma/stability/${id}/close`).set(H(analyst)).send({ month: 3, reason: "close m3" });
  assert.equal(ok.status, 200);
});
