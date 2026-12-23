import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

test("login succeeds with correct credentials", async () => {
  const res = await api().post("/api/pharma/auth/login").send({ username: "analyst1", password: "Pharma@123" });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, "Analyst");
});

test("unauthorised role on a protected action returns 403", async () => {
  // Analyst cannot release a batch (QA-only).
  const token = await loginAs("analyst1");
  const list = await api().get("/api/pharma/batches?batchNo=B-2026-001").set("Authorization", `Bearer ${token}`);
  const id = list.body[0]._id;
  const res = await api().post(`/api/pharma/batches/${id}/release`).set("Authorization", `Bearer ${token}`).send({ password: "Pharma@123", reason: "attempt release" });
  assert.equal(res.status, 403);
  assert.equal(res.body.code, "FORBIDDEN");
});

test("no token returns 401", async () => {
  const res = await api().get("/api/pharma/batches");
  assert.equal(res.status, 401);
});

test("account locks after exactly 5 failed logins", async () => {
  for (let i = 1; i <= 4; i++) {
    const r = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: "wrong" });
    assert.equal(r.status, 401, `attempt ${i} should be 401`);
  }
  // 5th failure locks the account
  const fifth = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: "wrong" });
  assert.equal(fifth.status, 423);
  assert.equal(fifth.body.code, "LOCKED");
  // even the correct password is now refused
  const correct = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: "Pharma@123" });
  assert.equal(correct.status, 423);
});

test("admin can unlock, then login works again", async () => {
  const admin = await loginAs("admin1");
  const users = await api().get("/api/pharma/admin/users").set("Authorization", `Bearer ${admin}`);
  const locked = users.body.find((u) => u.username === "locktest");
  assert.equal(locked.locked, true);
  const unlock = await api().post(`/api/pharma/admin/users/${locked.id}/unlock`).set("Authorization", `Bearer ${admin}`).send({ reason: "cleared by admin" });
  assert.equal(unlock.status, 200);
  const relogin = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: "Pharma@123" });
  assert.equal(relogin.status, 200);
});

test("idle timeout returns 440 after inactivity window", async () => {
  const token = await loginAs("analyst1");
  const ok = await api().get("/api/pharma/batches").set("Authorization", `Bearer ${token}`);
  assert.equal(ok.status, 200);
  process.env.PHARMA_IDLE_MS = "1"; // shrink window
  await new Promise((r) => setTimeout(r, 20));
  const timedOut = await api().get("/api/pharma/batches").set("Authorization", `Bearer ${token}`);
  assert.equal(timedOut.status, 440);
  assert.equal(timedOut.body.code, "IDLE_TIMEOUT");
  process.env.PHARMA_IDLE_MS = String(15 * 60 * 1000); // restore
});
