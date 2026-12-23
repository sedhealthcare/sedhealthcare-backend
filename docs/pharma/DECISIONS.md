# Pharma Quality Module — Decisions & Spec

`docs/pharma/` did not exist in either repo, so this file was created from the build brief.
It records the defaults chosen (the brief said: *inspect, choose sensible defaults, record them, continue*).

## 0. Context / where things live
- Target app is **SedHealthcare** = two repos: `sedhealthcare-backend` (Express 5 + Mongoose 9, ES modules) and `sedhealthcare-frontend` (React 19 + Vite + Tailwind + react-router 7).
- The Pharma module is added **inside** these existing apps, under a `pharma/` namespace, without touching existing patient/admin features.
- Canonical docs (`DECISIONS.md`, `COVERAGE.md`) live in **`sedhealthcare-backend/docs/pharma/`**.
- Branch `feature/pharma-module` in both repos. Not pushed/merged/deployed.

## 1. Local database (never prod)
- No system MongoDB present → use **`mongodb-memory-server`** bound to a fixed local port `27018`, data persisted to gitignored `./.localdb`.
- `.env` (gitignored) has `MONGO_URI=mongodb://127.0.0.1:27018/sedhealthcare_pharma_test`, `USE_MEMORY_DB=1`.
- `config/localMongo.js#isLocalUri` refuses any `+srv`, `mongodb.net`, `render.com`, cloud host. Seed and tests **assert local** before writing.
- Pharma seed is a **separate** file `seed/pharmaSeed.js`; it never imports/touches `seed/seedData.js`.

## 2. Roles & auth (pharma users only)
- Separate identity from patient OTP auth. `PharmaUser { username, name, email, role, passwordHash, failedLogins, locked, lockedReason }`.
- Roles: **Analyst, QA (QA Approver), Production, Regulatory, Admin**.
- `POST /api/pharma/auth/login {username,password}` (bcrypt). Unauthorized role on any route ⇒ **403**.
- **Lockout:** 5 consecutive failed logins ⇒ `locked=true`; further logins ⇒ 423 until an Admin unlocks (`POST /api/pharma/admin/users/:id/unlock`). Decision: lock is sticky (admin unlock) rather than time-based, so it is deterministic to test.
- **Idle timeout 15 min:** server-side session (`PharmaSession {jti,userId,lastActivityAt}`). Each authed request checks `now-lastActivityAt > PHARMA_IDLE_MS (900000)` ⇒ 440 "Session expired (idle timeout)"; else refreshes activity. Absolute token expiry 8h. Window overridable by env for tests.

## 3. Audit trail (domain 2)
- `AuditLog { entity, entityId, field, action, oldValue, newValue, reason, userId, userName, role, serverTime }`.
- **Server time only** (`new Date()`); any client `time`/`serverTime` in the body is ignored.
- **reason required, ≥5 chars after trim**, else 400.
- **Immutable:** no update/delete endpoints; schema `pre('findOneAndUpdate'|'updateOne'|'deleteOne'|'findOneAndDelete'|'deleteMany')` hooks throw. Admin included — no exception.
- Every state-changing pharma write records an entry via `services/auditService.record()`.

## 4. E-signature (domain 3)
- `ESignature { recordType, recordId, meaning, signerId, signerName, role, serverTime, recordHash, valid }`.
- To sign: **re-enter password** (bcrypt verify) + `meaning`. Store signer name, server time, meaning, **SHA-256 of the canonical record** at signing.
- **Later changes invalidate:** `verifySignatures(record)` recomputes the canonical hash; mismatch ⇒ `valid=false` (persisted) and surfaced on reads.
- **Block self-approval:** an approval signature's signer must differ from the record's author and from an existing signer of the same record (used for dual line-clearance too).
- **Stale concurrent edit:** optimistic concurrency. Mutations accept `expectedRev`; if `record.rev !== expectedRev` ⇒ **409** and no write. `rev` increments on every change.
- Canonical hash = SHA-256 over a stable JSON projection of the record's business fields (helper `hashService.canonicalHash`).

## 5. Batches / eBMR (domain 4)
- `Batch { batchNo, product, market, type(oral|sterile), status, rev, createdByRole, stages{lineClearance:{signatures[], cleared}, granulation{started}}, yieldPercent, investigationId, release{...} }`.
- **Line clearance signed by two *different* users** before granulation. Starting granulation without 2 valid, distinct signatures ⇒ 409.
- **Yield 97.0–101.0 inclusive passes**; outside ⇒ auto-open an **Investigation** (Deviation, category "Yield", severity Major) and block release.

## 6. Deviation & CAPA (domain 5)
- `Deviation { number, batchNo, product, severity(Critical|Major|Minor), category, status(Open|Closed), ... }`, `CAPA { number, batchNo, product, severity, status(Open|Closed) }`.
- **Batch release blocked** if any linked **Open Critical/Major deviation** OR any linked **Open CAPA** exists. Minor open deviation does not block.

## 7. Lab (domain 6)
- `LabSpec { product, market(India|US), method(IP|USP), analyte, lower, upper, unit, decimals=1 }` — **India⇒IP, US⇒USP** selected by market.
- `LabResult { batchNo, product, market, analyte, raw, value(rounded 1dp, half-up), result(Pass|OOS|OOT), refStandardId, locked, phase1SignOffId }`.
- Assay entry **rounds to 1 decimal** (half-up). Outside spec ⇒ **OOS**, record+batch **locked until Phase I sign-off** (e-sig). `>` mean+3·SD of prior results ⇒ **OOT alert** (not a lock). `ReferenceStandard` **expired ⇒ block** entry. Product that is an **injection not registered** for the market ⇒ flag `unregisteredInjection`.

## 8. Equipment (domain 7)
- `Equipment { name, kind(balance|room|other), calibrationDueDate, status, pressurePa }`.
- **Overdue balance** (calibrationDueDate < today) ⇒ using it (as weighing instrument in a batch/lab action) is **blocked (409)**.
- **Room pressure < 10 Pa ⇒ alert** (`EquipmentAlert`, non-blocking).

## 9. Product rules (domain 8)
- `Product { name, market, isInjection, registered, ndmaPpm, solvent, solventApproved, apiCoA{retestDate}, f2, residueLimit, residueMeasured }`.
- **NDMA > 0.03 ppm ⇒ hold**; **unapproved solvent ⇒ blocked**; API CoA exposes **retest date**; **f2 ≥ 50.0 ⇒ pass**; **residue > limit ⇒ blocks equipment** (equipment set to `blocked`).

## 10. Sterile & biologics (domain 9)
- Sterile fields on `Batch` (type=sterile) + `MediaFill { line, validUntil }`: **expired media fill ⇒ block filling**.
- `sterility, LAL, CCIT` results must all be **Pass** to release. **Cold-chain**: any excursion `>8°C for >2h` ⇒ **quarantine**. **Lot release certificate required** to release. **Genealogy** (parent lots/components) shown via `GET /batches/:id/genealogy`.

## 11. Stability (domain 10)
- `StabilityStudy { product, market, condition, timepoints[{month, pulled, tests[{name,done}], closed}] }`.
- Condition by market: **India 30°C/75% RH, US 25°C/60% RH**. Pull schedule 0/3/6/9/12/18/24 months (default). **Closing a timepoint with any missing test ⇒ 409**.

## 12. Packaging (domain 11)
- `PackagingRun { batchNo, market, qrCode, scheduleH1Warning, serialData, variancePercent, released }`.
- **India** requires **QR code + Schedule H1 warning**; **US** requires **serial data export**. **Variance > 0.5% ⇒ release locked**.

## 13. Clinical (domain 12)
- `ClinicalSite { name, approvals{ec, regulatory}, registryId, activated }`, `SafetyEvent { site, type(SAE|SUSAR), onsetAt, deadlineAt, reportedAt, xml }`.
- **Block site activation** until EC + regulatory approvals **and** registry ID exist. **Deadline timers**: SUSAR fatal 7 days, other 15 days from onset. **XML export** of a safety event.

## 14. Regulatory (domain 13)
- `RegulatoryDoc { docType(CoPP|TestLicence|...), fileName, md5(client), computedMd5, pageCount, searchable, locked, expiryDate, sizeBytes, nameOnDoc, expectedName, riskLevel(low|high), route }`.
- Reject on submit: **expired CoPP**, **name mismatch**, **bad MD5** (client≠computed), **missing file**, **locked PDF**, **non-searchable**, **>100 MB**. Each ⇒ 400 with specific message.
- **Test licence routing:** `low-risk ⇒ route "Fast-track (State)"`, `high-risk ⇒ route "Full review (Central)"`.

## 15. Import (domain 14)
- `ImportFile { instrument, kind(csv|xml), checksum(client), computedChecksum, status(Accepted|Quarantined) }`.
- Instrument CSV/XML with **matching checksum ⇒ Accepted**; **mismatch ⇒ Quarantined** (tampered).

## 16. Seed data (FIX-02) — see DATA RULES in brief
- Re-runnable; **resets only pharma collections**, never patient/admin data.
- 5 FIX-02 batches `B-2026-001..005` + `B-2026-006`.
  - **B-2026-003**: sterile, stays **blocked** until deviation closed **AND** media fill valid **AND** sterility Pass.
  - **B-2026-006**: only an **open CAPA**; release works once CAPA closed.
  - **B-2026-004**: shows **overdue calibration** (its weighing balance overdue).
- **AUD-9001**: FIX-01 says hash is "for empty content"; we **generate a real SHA-256 of empty content** (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`).
- Matrix vs CSV conflict ⇒ **use CSV**, recorded here when it happens.
- **FIX-03 missing** ⇒ generate small synthetic files (a searchable PDF, a non-searchable PDF, a valid instrument CSV, a tampered CSV) under `seed/fixtures/`.
- Users: one per role + a 2nd Analyst + 2nd QA + a dedicated **lockout** user.

## 17. Frontend / test-tool affordances
- `/pharma/*` routes, a Pharma menu, unique `data-testid` on interactive elements and status chips, explicit **empty / loading / error** states.
- Vite dev server **proxies `/api` to the backend** so a single tunnel URL works; `server.allowedHosts` permits `.trycloudflare.com` **in dev only**.

## 18. Out of scope
- **TC-006** is explicitly out of scope (per brief).
- Real external gateways (bureau/KYC/payment) — not part of pharma.

## 19. Conflicts / notes (appended during build)
- **Express 5 latent bug fixed:** the original `server.js` had `app.options("*", cors())`, which
  throws under Express 5 (path-to-regexp v8 rejects a bare `"*"`). Removed — global `cors()`
  already answers preflight. App was refactored to `app.js` (exports the app) + `server.js`
  (connect + listen) so tests can import the app.
- **Mongoose 9:** middleware is async/throw style (no `next` callback) — audit immutability hooks
  use `throw`. Boolean fields reject `""` casts, so computed booleans are coerced with `!!`.
- **Seed counters** are pre-advanced above the manually-seeded numbers (B-2026-001..006, DEV-9001/2,
  CAPA-9001) so `getNextId` never collides.
- **FIX-01 AUD-9001** is seeded as a legacy e-signature fixture whose `recordHash` is the real
  SHA-256 of empty content (`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`).
- **FIX-03** synthetic files generated into `seed/fixtures/` by `npm run fixtures:pharma`
  (searchable PDF, non-searchable PDF, locked PDF, good + tampered instrument CSV, good XML).
- **Matrix vs CSV conflict:** none encountered (no matrix/CSV existed). Rule recorded for if one is added.
- **E-signature canonical hash** covers batch *data* (identity, yield, sterile test results), not
  workflow flags (lineClearanceDone/status), so completing a signed workflow step does not
  self-invalidate the signatures; editing signed data (e.g. yield) does invalidate them.
- **Pre-existing frontend lint:** `main` already fails `npm run lint` with 27 errors (new eslint 10 /
  react-hooks 7 rules on existing patient/admin code). Left unchanged; all new `pharma/*` files are clean.

## Pre-deployment change-request (matrix alignment)
- **Source docs still missing:** `India_US_Pharma_QA_Validation_Matrix_v2`, `FIX-01`, `FIX-02` are
  not in `docs/pharma`. Our IDs were renamed `TC-` → **`PH-`** to avoid colliding with the matrix's
  numbering; `COVERAGE.md` carries a matrix→PH mapping (only TC-010/014/017/020 supplied, so only
  those are mapped).
- **Matrix TC-010 (yield):** range check uses the **raw** value (no rounding) — 96.99 and 101.01
  open an investigation; 97.0/101.0 pass. (Already raw; locked with tests.)
- **Matrix TC-014 (assay):** half-up rounding vs 98.0 lower spec ⇒ 97.94→OOS, 97.96→pass; OOT is a
  ±3 SD control chart — test drives a history of 99.8/100.1/100.4 (mean 100.1, SD 0.3) so 98.6 ⇒ OOT.
- **Matrix TC-017 (SAE):** deadline now market-aware — **India SAE 14 days**, US fatal-SUSAR 7 /
  other 15. `market` added to SafetyEvent (default US to preserve prior behaviour).
- **Matrix TC-020 (test licence):** low-risk ⇒ instant prior-intimation acknowledgement; high-risk
  (`riskLevel=high` **or** biological/cytotoxic category) ⇒ 45 **working-day** CDSCO review (weekends skipped).
- **Seed passwords (item 7):** `PHARMA_SEED_PASSWORD` env var; **required in production** (seed throws
  without it), dev/test default `Pharma@123`. Console never prints a non-default password.

## Source files received (matrix + FIX-01 + FIX-02)
- All three files now in `docs/pharma` and read. Full 24-row matrix→PH map in `COVERAGE.md`.
- **Seed reconciled to FIX-02 exactly** (B-2026-001..005): products Metformin HCl / Atorvastatin /
  Ceftriaxone / Adalimumab / Losartan API, with per-batch IP/USP specs, assay results, yields, f2,
  calibration due dates, reference-standard expiries (WS-09 expired), cold-chain, genealogy and
  dispositions. B-2026-006 kept as the extra open-CAPA batch. Generic rule-demonstrator fixtures
  (Paracetamol/Metformin 500mg/Solvent-Issue/Unregistered Injection + RS-PARA-*) retained for unit tests.
- **FIX-01 AUD-9001 empty-content hash is rejected** (not a valid signature): seed `valid:false`,
  `sign()` throws `EMPTY_RECORD_HASH`, `verifySignatures()` invalidates it. The raw fixture's
  `ACCEPT` label is overridden by the explicit instruction.
- **Matrix vs FIX-02:** no numeric disagreement. TC-012's generic USP 97.5–102.5 example differs from
  B-2026-005's per-batch API spec 98.5–101.0 — **FIX-02 used** (different product class: API).
- **Isolation confirmed:** all pharma models are `Pharma*` collections; the seed clears only pharma
  collections + pharma-named counters, never existing data; nothing seeds on startup; production uses
  `MONGO_URI` (Render) because `ensureLocalMongo` is a no-op unless `USE_MEMORY_DB=1` + a local URI.

## Guarded remote seed (opt-in, one-time)
- The lock stays **on by default**: a non-local `MONGO_URI` is refused. A remote DB is allowed only
  when `ALLOW_REMOTE_PHARMA_SEED=yes` is passed **on the command line** — the flag is captured before
  `dotenv` loads, so a value placed in `.env` is explicitly rejected (never stored there).
- Remote mode prints only the **database name** + counts (`users`, `doctors`, `appointments`, each
  pharma collection) before and after; **never** the host/address or credentials.
- The seed writes/deletes only `Pharma*` collections + `pharma_*` counters, and **verifies** the
  guarded counts are unchanged afterwards — aborting if any differ (`runGuardedSeed`).
- `PHARMA_SEED_PASSWORD` is still required in production and is now resolved **first** in `seed()`,
  before any delete, so a missing password fails without touching data.
- Tested locally only (`test/remoteseed.test.js` — gate decisions + a remote-mode run against the
  in-memory DB with sentinel users/doctors/appointments proving they are untouched). I did **not**
  connect to any live database.
