import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("audit reason under 5 chars is rejected (400)", async () => {
  const t = await loginAs("analyst1");
  const res = await api().post("/api/pharma/audit").set(H(t))
    .send({ entity: "Note", entityId: "X1", action: "note", reason: "bad" });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "AUDIT_REASON");
});

test("blank reason is rejected (400)", async () => {
  const t = await loginAs("analyst1");
  const res = await api().post("/api/pharma/audit").set(H(t))
    .send({ entity: "Note", entityId: "X1", action: "note", reason: "   " });
  assert.equal(res.status, 400);
});

test("reason of exactly 5 chars passes (boundary) and uses server time", async () => {
  const t = await loginAs("analyst1");
  const before = Date.now();
  const res = await api().post("/api/pharma/audit").set(H(t))
    .send({ entity: "Note", entityId: "X1", action: "note", reason: "fixed", serverTime: "1999-01-01T00:00:00Z", oldValue: 1, newValue: 2 });
  assert.equal(res.status, 201);
  // client-supplied serverTime is ignored — real server time is used
  const st = new Date(res.body.serverTime).getTime();
  assert.ok(st >= before, "server time should be now, not the client value");
  assert.ok(new Date(res.body.serverTime).getFullYear() >= 2026);
});

test("audit entry cannot be edited, even by Admin (403 immutable)", async () => {
  const admin = await loginAs("admin1");
  const list = await api().get("/api/pharma/audit").set(H(admin));
  const id = list.body[0]._id;
  const res = await api().put(`/api/pharma/audit/${id}`).set(H(admin)).send({ reason: "tamper" });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, "IMMUTABLE");
});

test("audit entry cannot be deleted, even by Admin (403 immutable)", async () => {
  const admin = await loginAs("admin1");
  const list = await api().get("/api/pharma/audit").set(H(admin));
  const id = list.body[0]._id;
  const res = await api().delete(`/api/pharma/audit/${id}`).set(H(admin));
  assert.equal(res.status, 403);
});

test("mutating actions record old and new values", async () => {
  const prod = await loginAs("prod1");
  const list = await api().get("/api/pharma/batches?batchNo=B-2026-001").set(H(prod));
  const id = list.body[0]._id;
  await api().post(`/api/pharma/batches/${id}/yield`).set(H(prod)).send({ yieldPercent: 99.8, reason: "re-weigh correction" });
  const audit = await api().get("/api/pharma/audit?entity=Batch&entityId=B-2026-001").set(H(prod));
  const yieldEntry = audit.body.find((e) => e.field === "yieldPercent");
  assert.ok(yieldEntry, "yield change should be audited");
  assert.equal(yieldEntry.newValue, 99.8);
});
