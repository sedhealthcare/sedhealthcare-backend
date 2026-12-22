import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });
const eqByCode = async (t, code) => (await api().get("/api/pharma/equipment").set(H(t))).body.find((e) => e.code === code);

test("overdue balance cannot be used (409)", async () => {
  const prod = await loginAs("prod1");
  const bal = await eqByCode(prod, "BAL-004");
  assert.equal(bal.overdue, true);
  const res = await api().post(`/api/pharma/equipment/${bal._id}/use`).set(H(prod)).send({ reason: "weigh" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "CALIBRATION_OVERDUE");
});

test("in-calibration balance can be used", async () => {
  const prod = await loginAs("prod1");
  const bal = await eqByCode(prod, "BAL-001");
  assert.equal(bal.overdue, false);
  const res = await api().post(`/api/pharma/equipment/${bal._id}/use`).set(H(prod)).send({ reason: "weigh" });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
});

test("room pressure below 10 Pa raises an alert; 10 Pa does not (boundary)", async () => {
  const prod = await loginAs("prod1");
  const room = await eqByCode(prod, "ROOM-01");
  const low = await api().post(`/api/pharma/equipment/${room._id}/pressure`).set(H(prod)).send({ pressurePa: 9.9, reason: "reading" });
  assert.equal(low.body.alert, true);
  const edge = await api().post(`/api/pharma/equipment/${room._id}/pressure`).set(H(prod)).send({ pressurePa: 10, reason: "reading" });
  assert.equal(edge.body.alert, false, "10 Pa is not below 10");
});
