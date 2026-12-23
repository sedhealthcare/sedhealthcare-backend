// Guarded remote-seed behaviour. Runs ONLY against the in-memory test DB — never a live one.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { setup, teardown } from "./helpers.js";
import { seedGateDecision, runGuardedSeed, snapshotCounts, GUARDED_MODELS } from "../seed/pharmaSeed.js";

before(setup);
after(teardown);

const LOCAL = "mongodb://127.0.0.1:27018/sedhealthcare_pharma_test";
const REMOTE = "mongodb+srv://user:pass@cluster0.abcde.mongodb.net/sedhealthcare";

test("gate: a local URI is always allowed", () => {
  assert.equal(seedGateDecision(LOCAL, {}).mode, "local");
  assert.equal(seedGateDecision(LOCAL, { allowRemote: false }).mode, "local");
});

test("gate: a remote URI is refused without the command-line flag", () => {
  assert.throws(() => seedGateDecision(REMOTE, { allowRemote: false }), /not local/i);
});

test("gate: a remote URI is refused when the flag came only from .env", () => {
  assert.throws(() => seedGateDecision(REMOTE, { allowRemoteFromEnvFile: true }), /command line, not in \.env/i);
});

test("gate: a remote URI is allowed with ALLOW_REMOTE_PHARMA_SEED=yes on the command line", () => {
  assert.equal(seedGateDecision(REMOTE, { allowRemote: true }).mode, "remote");
});

test("runGuardedSeed (remote mode) seeds pharma and leaves users/doctors/appointments untouched", async () => {
  // Plant sentinel records in the guarded (existing-app) collections.
  await mongoose.connection.collection("users").insertOne({ email: "sentinel-user@demo.test", _sentinel: true });
  await mongoose.connection.collection("doctors").insertOne({ name: "Sentinel Doctor", _sentinel: true });
  await mongoose.connection.collection("appointments").insertOne({ note: "sentinel appt", _sentinel: true });

  const before = await snapshotCounts();
  assert.equal(before.guarded.users, 1);
  assert.equal(before.guarded.doctors, 1);
  assert.equal(before.guarded.appointments, 1);

  const logs = [];
  const res = await runGuardedSeed({ remote: true, log: (...a) => logs.push(a.join(" ")) });

  // Guarded collections unchanged; pharma collections populated.
  assert.equal(res.guardedUnchanged, true);
  assert.equal(res.after.guarded.users, 1);
  assert.equal(res.after.guarded.doctors, 1);
  assert.equal(res.after.guarded.appointments, 1);
  assert.ok(res.after.pharma.pharmabatches >= 6, "pharma batches were seeded");
  assert.ok(res.after.pharma.pharmausers >= 8, "pharma users were seeded");

  // The sentinel docs still exist (not deleted/altered).
  assert.ok(await GUARDED_MODELS.users.findOne({ email: "sentinel-user@demo.test" }));

  // Output shows the db name + counts, and NEVER the host/credentials.
  const out = logs.join("\n");
  assert.match(out, /Database:/);
  assert.match(out, /unchanged/i);
  assert.ok(!/mongodb/i.test(out), "must not print a connection string");
  assert.ok(!out.includes("27018"), "must not print the port");
  assert.ok(!out.includes("@"), "must not print host/credentials");
});
