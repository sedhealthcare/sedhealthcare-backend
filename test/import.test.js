import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { fileURLToPath } from "url";
import { setup, teardown, api, loginAs } from "./helpers.js";

before(setup);
after(teardown);

const H = (t) => ({ Authorization: `Bearer ${t}` });
const FX = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "seed", "fixtures");

test("instrument CSV with a valid checksum is accepted", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/imports").set(H(analyst))
    .field("instrument", "HPLC-01").field("reason", "import").attach("file", path.join(FX, "instrument_good.csv"));
  assert.equal(res.status, 201);
  assert.equal(res.body.accepted, true);
  assert.equal(res.body.status, "Accepted");
});

test("tampered CSV (checksum mismatch) is quarantined", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/imports").set(H(analyst))
    .field("instrument", "HPLC-01").field("reason", "import").attach("file", path.join(FX, "instrument_tampered.csv"));
  assert.equal(res.status, 202);
  assert.equal(res.body.quarantined, true);
  assert.equal(res.body.status, "Quarantined");
});

test("instrument XML with a valid checksum is accepted", async () => {
  const analyst = await loginAs("analyst1");
  const res = await api().post("/api/pharma/imports").set(H(analyst))
    .field("instrument", "GC-02").field("reason", "import").attach("file", path.join(FX, "instrument_good.xml"));
  assert.equal(res.status, 201);
  assert.equal(res.body.accepted, true);
});
