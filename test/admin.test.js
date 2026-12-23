import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs, PASSWORD } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

const userId = async (token, username) => {
  const res = await api().get("/api/pharma/admin/users").set(H(token));
  return res.body.find((u) => u.username === username)?.id;
};

test("Admin can deactivate a user: login then blocked, reactivate restores it", async () => {
  const admin = await loginAs("admin1");
  const id = await userId(admin, "analyst2");

  const off = await api().post(`/api/pharma/admin/users/${id}/deactivate`).set(H(admin))
    .send({ reason: "offboarding analyst2" });
  assert.equal(off.status, 200);
  assert.equal(off.body.active, false);

  // A deactivated account cannot log in.
  const login = await api().post("/api/pharma/auth/login").send({ username: "analyst2", password: PASSWORD });
  assert.equal(login.status, 403);

  const on = await api().post(`/api/pharma/admin/users/${id}/activate`).set(H(admin))
    .send({ reason: "reinstate analyst2" });
  assert.equal(on.status, 200);
  assert.equal(on.body.active, true);

  // Login works again after reactivation.
  const relogin = await api().post("/api/pharma/auth/login").send({ username: "analyst2", password: PASSWORD });
  assert.equal(relogin.status, 200);
});

test("deactivating an already-inactive user is rejected (409)", async () => {
  const admin = await loginAs("admin1");
  const id = await userId(admin, "qa2");
  await api().post(`/api/pharma/admin/users/${id}/deactivate`).set(H(admin)).send({ reason: "temp disable qa2" });
  const again = await api().post(`/api/pharma/admin/users/${id}/deactivate`).set(H(admin)).send({ reason: "temp disable qa2" });
  assert.equal(again.status, 409);
  // cleanup
  await api().post(`/api/pharma/admin/users/${id}/activate`).set(H(admin)).send({ reason: "restore qa2" });
});

test("a non-Admin cannot deactivate a user (403)", async () => {
  const admin = await loginAs("admin1");
  const qa = await loginAs("qa1");
  const id = await userId(admin, "analyst1");
  const res = await api().post(`/api/pharma/admin/users/${id}/deactivate`).set(H(qa)).send({ reason: "should be blocked" });
  assert.equal(res.status, 403);
});

test("Admin cannot deactivate their own account (400)", async () => {
  const admin = await loginAs("admin1");
  const id = await userId(admin, "admin1");
  const res = await api().post(`/api/pharma/admin/users/${id}/deactivate`).set(H(admin)).send({ reason: "self disable attempt" });
  assert.equal(res.status, 400);
});

test("Admin reset-password: old credential fails, new works; password never audited", async () => {
  const admin = await loginAs("admin1");
  const id = await userId(admin, "locktest");
  const newPw = "Renewed@999";

  const res = await api().post(`/api/pharma/admin/users/${id}/reset-password`).set(H(admin))
    .send({ password: newPw, reason: "reset after verification" });
  assert.equal(res.status, 200);

  const oldLogin = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: PASSWORD });
  assert.equal(oldLogin.status, 401);
  const newLogin = await api().post("/api/pharma/auth/login").send({ username: "locktest", password: newPw });
  assert.equal(newLogin.status, 200);

  // The plaintext password must never appear in the audit trail.
  const audit = await api().get(`/api/pharma/audit?entity=PharmaUser&entityId=${id}`).set(H(admin));
  const blob = JSON.stringify(audit.body);
  assert.ok(!blob.includes(newPw), "plaintext password must not be in audit");
  assert.ok(audit.body.some((a) => a.action === "reset-password"), "reset-password is audited");
});

test("reset-password rejects a password under 8 characters (400)", async () => {
  const admin = await loginAs("admin1");
  const id = await userId(admin, "analyst1");
  const res = await api().post(`/api/pharma/admin/users/${id}/reset-password`).set(H(admin))
    .send({ password: "short", reason: "too short password" });
  assert.equal(res.status, 400);
});
