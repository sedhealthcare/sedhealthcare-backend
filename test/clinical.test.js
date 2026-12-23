import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("site activation blocked until approvals + registry id exist", async () => {
  const reg = await loginAs("reg1");
  const site = (await api().post("/api/pharma/clinical/sites").set(H(reg)).send({ name: "Site X", ec: true, regulatory: false, reason: "new site" })).body;
  const blocked = await api().post(`/api/pharma/clinical/sites/${site._id}/activate`).set(H(reg)).send({ reason: "activate" });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "SITE_NOT_READY");

  await api().put(`/api/pharma/clinical/sites/${site._id}`).set(H(reg)).send({ regulatory: true, registryId: "CTRI/2026/01/000001", reason: "approvals in" });
  const ok = await api().post(`/api/pharma/clinical/sites/${site._id}/activate`).set(H(reg)).send({ reason: "activate" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.activated, true);
});

test("SUSAR fatal gets a 7-day deadline, SAE gets 15 days", async () => {
  const reg = await loginAs("reg1");
  const onset = "2026-12-01T00:00:00Z";
  const susar = (await api().post("/api/pharma/clinical/events").set(H(reg)).send({ type: "SUSAR", fatal: true, onsetAt: onset, reason: "event" })).body;
  const sae = (await api().post("/api/pharma/clinical/events").set(H(reg)).send({ type: "SAE", onsetAt: onset, reason: "event" })).body;
  const d = (x) => new Date(x.deadlineAt).toISOString().slice(0, 10);
  assert.equal(d(susar), "2026-12-08");
  assert.equal(d(sae), "2026-12-16");
});

// Matrix TC-017: India SAE reporting deadline is 14 days (beside US 7/15).
test("India SAE gets a 14-day deadline", async () => {
  const reg = await loginAs("reg1");
  const onset = "2026-12-01T00:00:00Z";
  const indiaSae = (await api().post("/api/pharma/clinical/events").set(H(reg))
    .send({ type: "SAE", market: "India", onsetAt: onset, reason: "india sae" })).body;
  const d = (x) => new Date(x.deadlineAt).toISOString().slice(0, 10);
  assert.equal(indiaSae.market, "India");
  assert.equal(d(indiaSae), "2026-12-15"); // 2026-12-01 + 14 days
  // US SAE for the same onset stays at 15 days.
  const usSae = (await api().post("/api/pharma/clinical/events").set(H(reg))
    .send({ type: "SAE", market: "US", onsetAt: onset, reason: "us sae" })).body;
  assert.equal(d(usSae), "2026-12-16");
});

test("safety event exports XML", async () => {
  const reg = await loginAs("reg1");
  const ev = (await api().post("/api/pharma/clinical/events").set(H(reg)).send({ type: "SAE", onsetAt: "2026-12-01T00:00:00Z", reason: "event" })).body;
  const xml = await api().get(`/api/pharma/clinical/events/${ev._id}/xml`).set(H(reg));
  assert.equal(xml.status, 200);
  assert.match(xml.headers["content-type"], /xml/);
  assert.match(xml.text, /<safetyReport>/);
});
