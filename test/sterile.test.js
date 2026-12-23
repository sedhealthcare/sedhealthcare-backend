import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setup, teardown, api, loginAs, batchIdByNo } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });

test("expired media fill blocks filling (409)", async () => {
  const prod = await loginAs("prod1");
  const id = await batchIdByNo(prod, "B-2026-003");
  const res = await api().post(`/api/pharma/batches/${id}/filling`).set(H(prod)).send({ line: "LINE-B", reason: "start filling" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "MEDIA_FILL_EXPIRED");
});

test("valid media fill allows filling", async () => {
  const prod = await loginAs("prod1");
  const id = await batchIdByNo(prod, "B-2026-003");
  const res = await api().post(`/api/pharma/batches/${id}/filling`).set(H(prod)).send({ line: "LINE-A", reason: "start filling" });
  assert.equal(res.status, 200);
  assert.equal(res.body.fillingStarted, true);
});

test("cold-chain excursion >8C for >2h moves batch to quarantine", async () => {
  const prod = await loginAs("prod1");
  const id = await batchIdByNo(prod, "B-2026-003");
  const res = await api().post(`/api/pharma/batches/${id}/sterile`).set(H(prod))
    .send({ coldChainExcursions: [{ tempC: 9, durationHrs: 3 }], reason: "excursion logged" });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, "Quarantine");
});

test("sterile batch releases only after deviation closed and all tests pass + lot cert (full clear of B-2026-003)", async () => {
  const prod = await loginAs("prod1");
  const qa1 = await loginAs("qa1");
  const qa2 = await loginAs("qa2");
  const id = await batchIdByNo(qa2, "B-2026-003");

  // 1) still blocked (critical deviation + tests pending)
  let r = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "release" });
  assert.equal(r.status, 409);

  // 2) close the critical deviation
  const dev = (await api().get("/api/pharma/deviations?batchNo=B-2026-003").set(H(qa1))).body[0];
  await api().post(`/api/pharma/deviations/${dev._id}/close`).set(H(qa1)).send({ reason: "root cause addressed" });

  // 3) pass sterility/LAL/CCIT + attach lot cert, clear any excursions
  await api().post(`/api/pharma/batches/${id}/sterile`).set(H(prod))
    .send({ sterilityResult: "Pass", lalResult: "Pass", ccitResult: "Pass", lotReleaseCert: "LRC-003", coldChainExcursions: [], reason: "all sterile tests passed" });

  // 4) release now succeeds (qa2 is not author, no prior release signature)
  r = await api().post(`/api/pharma/batches/${id}/release`).set(H(qa2)).send({ password: "Pharma@123", reason: "sterile batch release" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, "Released");
});
