import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("India run requires QR + Schedule H1 warning", async () => {
  const prod = await loginAs("prod1");
  const qa = await loginAs("qa1");
  const run = (await api().post("/api/pharma/packaging").set(H(prod)).send({ batchNo: "B-2026-001", market: "India", variancePercent: 0.1, reason: "packaging" })).body;
  const blocked = await api().post(`/api/pharma/packaging/${run._id}/release`).set(H(qa)).send({ reason: "release" });
  assert.equal(blocked.status, 409);
  assert.ok(blocked.body.message.includes("QR") || blocked.body.message.includes("H1"));

  const run2 = (await api().post("/api/pharma/packaging").set(H(prod)).send({ batchNo: "B-2026-001", market: "India", qrCode: "QR123", scheduleH1Warning: true, variancePercent: 0.1, reason: "packaging" })).body;
  const ok = await api().post(`/api/pharma/packaging/${run2._id}/release`).set(H(qa)).send({ reason: "release" });
  assert.equal(ok.status, 200);
});

test("US run requires serial data and supports export", async () => {
  const prod = await loginAs("prod1");
  const run = (await api().post("/api/pharma/packaging").set(H(prod)).send({ batchNo: "B-2026-002", market: "US", serialData: "S1,S2,S3", variancePercent: 0.2, reason: "packaging" })).body;
  const exp = await api().get(`/api/pharma/packaging/${run._id}/serial-export`).set(H(prod));
  assert.equal(exp.status, 200);
  assert.equal(exp.body.serials.length, 3);
});

test("variance boundary: 0.5% ok, above 0.5% locks release", async () => {
  const prod = await loginAs("prod1");
  const qa = await loginAs("qa1");
  const edge = (await api().post("/api/pharma/packaging").set(H(prod)).send({ batchNo: "B-2026-001", market: "India", qrCode: "Q", scheduleH1Warning: true, variancePercent: 0.5, reason: "packaging" })).body;
  const ok = await api().post(`/api/pharma/packaging/${edge._id}/release`).set(H(qa)).send({ reason: "release" });
  assert.equal(ok.status, 200, "0.5% is within limit");
  const over = (await api().post("/api/pharma/packaging").set(H(prod)).send({ batchNo: "B-2026-001", market: "India", qrCode: "Q", scheduleH1Warning: true, variancePercent: 0.6, reason: "packaging" })).body;
  const blocked = await api().post(`/api/pharma/packaging/${over._id}/release`).set(H(qa)).send({ reason: "release" });
  assert.equal(blocked.status, 409);
});
