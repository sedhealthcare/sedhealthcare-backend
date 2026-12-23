import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });
const future = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
const past = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);

test("QA can create a reference standard; duplicate code rejected", async () => {
  const qa = await loginAs("qa1");
  const res = await api().post("/api/pharma/lab/reference-standards").set(H(qa))
    .send({ code: "RS-NEW-1", name: "New RS", expiryDate: future, reason: "register standard" });
  assert.equal(res.status, 201);
  assert.equal(res.body.expired, false);
  const dup = await api().post("/api/pharma/lab/reference-standards").set(H(qa))
    .send({ code: "RS-NEW-1", name: "dup", expiryDate: future, reason: "register standard" });
  assert.equal(dup.status, 409);
});

test("Analyst cannot create a reference standard (403)", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/lab/reference-standards").set(H(analyst))
    .send({ code: "RS-X", name: "x", expiryDate: future, reason: "register standard" });
  assert.equal(res.status, 403);
});

test("editing a reference standard's expiry is audited (old→new)", async () => {
  const qa = await loginAs("qa1");
  const created = await api().post("/api/pharma/lab/reference-standards").set(H(qa))
    .send({ code: "RS-EDIT", name: "Edit RS", expiryDate: future, reason: "register standard" });
  const upd = await api().put(`/api/pharma/lab/reference-standards/${created.body._id}`).set(H(qa))
    .send({ expiryDate: past, reason: "extend/shorten expiry" });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.expired, true);
  const audit = await api().get("/api/pharma/audit?entity=ReferenceStandard&entityId=RS-EDIT").set(H(qa));
  assert.ok(audit.body.some((a) => a.action === "update"), "update is audited");
});

test("newly created non-expired reference standard is usable in lab entry", async () => {
  const qa = await loginAs("qa1");
  const analyst = await loginAs("analyst1");
  await api().post("/api/pharma/lab/reference-standards").set(H(qa))
    .send({ code: "RS-USE", name: "Usable", expiryDate: future, reason: "register standard" });
  const res = await api().post("/api/pharma/lab/results").set(H(analyst))
    .send({ batchNo: "B-RSUSE", product: "Paracetamol Tablets IP 500mg", market: "India", analyte: "Assay", value: 100.0, refStandardCode: "RS-USE", reason: "assay with new RS" });
  assert.equal(res.status, 201);
  assert.equal(res.body.result, "Pass");
});

test("QA/Production can create and edit a media fill", async () => {
  const prod = await loginAs("prod1");
  const created = await api().post("/api/pharma/media-fills").set(H(prod))
    .send({ line: "LINE-NEW", validUntil: future, reason: "register media fill" });
  assert.equal(created.status, 201);
  assert.equal(created.body.expired, false);
  const upd = await api().put(`/api/pharma/media-fills/${created.body._id}`).set(H(prod))
    .send({ validUntil: past, reason: "mark line lapsed" });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.expired, true);
});

test("renewing an expired media fill unblocks filling", async () => {
  const prod = await loginAs("prod1");
  // LINE-B is seeded expired → renew it, then filling on B-2026-003 should pass
  const fills = await api().get("/api/pharma/media-fills").set(H(prod));
  const lineB = fills.body.find((m) => m.line === "LINE-B");
  assert.equal(lineB.expired, true);
  await api().put(`/api/pharma/media-fills/${lineB._id}`).set(H(prod)).send({ validUntil: future, reason: "media fill requalified" });
  const b3 = (await api().get("/api/pharma/batches?batchNo=B-2026-003").set(H(prod))).body[0];
  const fill = await api().post(`/api/pharma/batches/${b3._id}/filling`).set(H(prod)).send({ line: "LINE-B", reason: "start filling after requal" });
  assert.equal(fill.status, 200);
});
