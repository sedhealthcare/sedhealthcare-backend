# Pharma Quality — Coverage

Legend — **Status**: Built / Partial / Not built. **Result**: automated API test result
(`backend/test/*.test.js`, run with `npm test`) + verified in the UI browser flow.
All 91 API tests pass. PH-006 is **out of scope** per the brief.

These are **our own** test IDs, prefixed **PH-** (to avoid colliding with the source matrix's
`TC-` numbering). The source matrix `India_US_Pharma_QA_Validation_Matrix_v2.xlsx` and the
`FIX-01` / `FIX-02` fixtures are now present in `docs/pharma` and have been reconciled — see the
**Matrix mapping** section for the full 24-row matrix→PH map, the differences fixed, and the
matrix-vs-FIX-02 reconciliation.

| PH ID | Rule | Screen | Status | Result |
|----|------|--------|--------|--------|
| PH-001 | Unauthorised API ⇒ 403 (role gate) | Login / all | Built | Pass (`auth` 403) |
| PH-002 | Lock after exactly 5 failed logins | Login / Users | Built | Pass (`auth`) |
| PH-003 | Idle timeout 15 min ⇒ 440 | all | Built | Pass (`auth`) |
| PH-004 | Admin unlock restores login | Users | Built | Pass (`auth`) |
| PH-005 | Audit reason blank / <5 chars rejected; =5 passes | Audit | Built | Pass (`audit`) |
| PH-006 | — | — | **Out of scope** | — |
| PH-007 | Audit uses server time; records old→new | Audit | Built | Pass (`audit`) |
| PH-008 | Audit immutable — no edit/delete, even Admin | Audit | Built | Pass (`audit`) |
| PH-009 | E-signature requires password re-entry | Batch detail | Built | Pass (`esign`) |
| PH-010 | Block self-approval | Batch detail | Built | Pass (`esign`) |
| PH-011 | Later changes invalidate signatures | Batch detail | Built | Pass (`esign`) |
| PH-012 | Reject stale concurrent edit (409) | Batch detail | Built | Pass (`esign`) |
| PH-013 | Line clearance by 2 different users before granulation | Batch detail | Built | Pass (`batch`) |
| PH-014 | Yield 97.0–101.0 passes; outside opens investigation; **no rounding** before check (matrix TC-010) | Batch detail | Built | Pass (`batch`, edges 97.0/101.0/96.9/96.99/101.01/101.1) |
| PH-015 | Open Critical/Major deviation blocks release | Batch detail / Deviations | Built | Pass (`batch`) |
| PH-016 | Open CAPA blocks release; release works after closure | Batch detail / Deviations | Built | Pass (`batch`) |
| PH-017 | IP spec for India, USP for US | Lab | Built | Pass (`lab`) |
| PH-018 | Assay 1-decimal rounding (half-up); 97.94→97.9=OOS, 97.96→98.0=pass (matrix TC-014) | Lab | Built | Pass (`lab`, 99.45→99.5; 97.94/97.96) |
| PH-019 | OOS locks until Phase I sign-off | Lab | Built | Pass (`lab`) |
| PH-020 | OOT alert beyond ±3 SD; 98.6 vs control mean 100.1/SD 0.3 (matrix TC-014) | Lab | Built | Pass (`lab`) |
| PH-021 | Expired reference standard blocks entry | Lab | Built | Pass (`lab`) |
| PH-022 | Flag unregistered injections | Lab | Built | Pass (`lab`) |
| PH-023 | Overdue balance blocked | Equipment | Built | Pass (`equipment`) |
| PH-024 | Room pressure below 10 Pa alert (10 Pa OK) | Equipment | Built | Pass (`equipment`, boundary 9.9/10) |
| PH-025 | NDMA above 0.03 ppm ⇒ hold (0.03 OK) | Products | Built | Pass (`product`, boundary) |
| PH-026 | Unapproved solvent blocked | Products | Built | Pass (`product`) |
| PH-027 | API CoA shows retest date | Products | Built | Pass (`product`) |
| PH-028 | f2 ≥ 50.0 passes (49.9 fails) | Products | Built | Pass (`product`, boundary) |
| PH-029 | Residue above limit blocks equipment | Products | Built | Pass (`product`) |
| PH-030 | Expired media fill blocks filling | Batch detail | Built | Pass (`sterile`) |
| PH-031 | Sterility + LAL + CCIT must pass to release | Batch detail | Built | Pass (`sterile`) |
| PH-032 | >8 °C for >2 h ⇒ quarantine | Batch detail | Built | Pass (`sterile`) |
| PH-033 | Lot release certificate required | Batch detail | Built | Pass (`sterile`) |
| PH-034 | Batch genealogy | Batch detail | Built | Pass (`batch`) |
| PH-035 | Stability India 30°C/75%, US 25°C/60% | Stability | Built | Pass (`stability`) |
| PH-036 | Can't close a timepoint with missing tests | Stability | Built | Pass (`stability`) |
| PH-037 | India packaging: QR + Schedule H1 warning | Packaging | Built | Pass (`packaging`) |
| PH-038 | US packaging: serial data export | Packaging | Built | Pass (`packaging`) |
| PH-039 | Variance above 0.5% locks release (0.5% OK) | Packaging | Built | Pass (`packaging`, boundary) |
| PH-040 | Block site activation until approvals + registry ID | Clinical | Built | Pass (`clinical`) |
| PH-041 | Safety event deadlines — US SUSAR-fatal 7d / else 15d; **India SAE 14d** (matrix TC-017) | Clinical | Built | Pass (`clinical`) |
| PH-042 | Safety event XML export | Clinical | Built | Pass (`clinical`) |
| PH-043 | Reject expired CoPP | Regulatory | Built | Pass (`regulatory`) |
| PH-044 | Reject name mismatch | Regulatory | Built | Pass (`regulatory`) |
| PH-045 | Reject bad MD5 | Regulatory | Built | Pass (`regulatory`) |
| PH-046 | Reject missing file | Regulatory | Built | Pass (`regulatory`) |
| PH-047 | Reject locked PDF | Regulatory | Built | Pass (`regulatory`) |
| PH-048 | Reject non-searchable PDF | Regulatory | Built | Pass (`regulatory`) |
| PH-049 | Reject PDF over 100 MB | Regulatory | Built | Pass (`regulatory`, threshold boundary) |
| PH-050 | Test licence — low=instant prior-intimation ack; high (biological/cytotoxic)=45 working-day CDSCO review (matrix TC-020) | Regulatory | Built | Pass (`regulatory`) |
| PH-051 | Accept instrument CSV/XML with valid checksum | Data Import | Built | Pass (`import`) |
| PH-052 | Quarantine tampered file (checksum mismatch) | Data Import | Built | Pass (`import`) |
| PH-053 | Admin/QA manage reference standards (create/edit, audited, role-gated; Analyst ⇒ 403) | Master Data | Built | Pass (`masterdata`) |
| PH-054 | Admin/QA/Production manage media fills; renewing an expired fill unblocks filling | Master Data | Built | Pass (`masterdata`) |
| PH-055 | Admin deactivates a user → login blocked (403); reactivate restores login | Admin Console / Users | Built | Pass (`admin`) |
| PH-056 | Deactivating an already-inactive user ⇒ 409; non-Admin deactivate ⇒ 403; self-deactivate ⇒ 400 | Users | Built | Pass (`admin`) |
| PH-057 | Admin password reset: old credential fails, new works, plaintext never audited; <8 chars ⇒ 400 | Users | Built | Pass (`admin`) |
| PH-058 | Admin Console aggregates users + master data with live counts/alert flags (Admin only) | Admin Console | Built | Pass (browser smoke) |

## Matrix mapping (India_US_Pharma_QA_Validation_Matrix_v2 → PH)

All three source files are now present in `docs/pharma`
(`India_US_Pharma_QA_Validation_Matrix_v2.xlsx`, `FIX01_Part11_AuditTrail_EdgeCases.json`,
`FIX02_CoA_eBMR_LIMS_TestFixtures.csv`) and have been read. Full 24-row mapping:

| Matrix TC | Requirement (from matrix) | Maps to PH | Status / test |
|-----------|---------------------------|------------|---------------|
| TC-001 | Immutable audit trail (user, NTP time, old→new, mandatory reason; delete/edit blocked 403) | PH-005, PH-007, PH-008 | Built · Pass (`audit`, `fix01`) |
| TC-002 | Clock-skew/backdating ignored (server time authoritative); whitespace/<5-char reason rejected | PH-005, PH-007 | Built · Pass (`audit`, `fix01` AUD-9002) |
| TC-003 | E-signature binding & re-authentication; post-sign mutation invalidates the hash | PH-009, PH-011 | Built · Pass (`esign`) |
| TC-004 | Four-eyes self-approval block + optimistic concurrency lock | PH-010, PH-012 | Built · Pass (`esign`) |
| TC-005 | RBAC 403 + account lockout (5 attempts) + 15-min idle timeout | PH-001, PH-002, PH-003 | Built · Pass (`auth`) |
| TC-006 | Backup/restore SHA-256 retention verification | — | **Out of scope** (per brief) |
| TC-007 | Instrument/ERP ingest + checksum; tampered payload quarantined | PH-051, PH-052 | Built · Pass (`import`) |
| TC-008 | Deviation/CAPA batch-release hold gate (B-2026-003) | PH-015, PH-016 | Built · Pass (`batch`, `fix02`) |
| TC-009 | Overdue-calibration balance block + cleanroom <10 Pa alert (B-2026-004) | PH-023, PH-024 | Built · Pass (`equipment`, `fix02`) |
| TC-010 | eBMR line clearance (sequential) + yield 97.0–101.0; 96.99/101.01 fail; **no rounding** | PH-013, PH-014 | Built · Pass (`batch`) |
| TC-011 | India Schedule-H1 + QR; US DSCSA serial export; >0.5% reconciliation variance locks | PH-037, PH-038, PH-039 | Built · Pass (`packaging`) — serial export is a simplified list, not full EPCIS XML (see notes) |
| TC-012 | Dual spec IP (98.0–102.0) vs USP (97.5–102.5); expired reference standard (WS-09) blocked | PH-017, PH-021 | Built · Pass (`lab`, `fix02`) |
| TC-013 | Two-phase OOS (96.4) lock, no overwrite/average; unregistered CDS injection flagged | PH-019, PH-022 | Built · Pass (`lab`, `fix02`) |
| TC-014 | Rounding boundary 97.94→OOS / 97.96→pass; OOT 98.6 vs mean 100.1 / SD 0.3 | PH-018, PH-020 | Built · Pass (`lab`) |
| TC-015 | Stability India Zone IVb (30/75) & US Zone II (25/60); incomplete timepoint closure blocked | PH-035, PH-036 | Built · Pass (`stability`) |
| TC-016 | Trial site activation gate (EC/IRB + CTRI/NCT registry + IND/CT clearance) | PH-040 | Built · Pass (`clinical`) |
| TC-017 | SAE SLA — US 7-day (fatal SUSAR)/15-day; **India 14-day**; E2B(R3) XML export | PH-041, PH-042 | Built · Pass (`clinical`) |
| TC-018 | SUGAM expired CoPP + legal-entity name mismatch rejection | PH-043, PH-044 | Built · Pass (`regulatory`) |
| TC-019 | eCTD broken MD5 / missing leaf / locked / non-OCR / >100 MB rejection | PH-045, PH-046, PH-047, PH-048, PH-049 | Built · Pass (`regulatory`) |
| TC-020 | Test licence — low-risk prior-intimation ack; high-risk (bio/cytotoxic) 45-working-day CDSCO | PH-050 | Built · Pass (`regulatory`) |
| TC-021 | API NDMA ≤0.03 (0.045 holds) + unapproved recovered solvent blocked + CoA retest date | PH-025, PH-026, PH-027 | Built · Pass (`product`, `fix02`) |
| TC-022 | Dissolution f2 49.9 fail / 50.0 pass + cleaning PDE residue blocks equipment | PH-028, PH-029 | Built · Pass (`product`, `fix02`) |
| TC-023 | Media-fill expiry locks filling; sterility/LAL/CCIT gate release (B-2026-003) | PH-030, PH-031, PH-033 | Built · Pass (`sterile`, `fix02`) |
| TC-024 | MCB→WCB genealogy + cold-chain >8 °C/>2 h quarantine + CDL/CBER lot-release lock (B-2026-004) | PH-032, PH-033, PH-034 | Built · Pass (`sterile`, `batch`, `fix02`) |

**Coverage: 23 of 24 matrix TCs built & passing; TC-006 out of scope.**

### Differences found & fixed this round
- **Seed data** now mirrors `FIX-02` exactly for **B-2026-001…005** (products, markets, IP/USP specs,
  assay results, yields, f2, calibration due dates, reference-standard expiries, deviations,
  sterility/cold-chain, genealogy, dispositions). B-2026-006 kept as the extra "open CAPA only" batch.
  Verified by `test/fix02.test.js`.
- **FIX-01 AUD-9001** (SHA-256 of *empty* content) is **no longer accepted** as a valid signature:
  the seed stores it `valid:false`, `esignService.sign()` refuses an empty-content hash
  (`EMPTY_RECORD_HASH`), and `verifySignatures()` invalidates it. Verified by `test/fix01.test.js`.
- No **rule/limit** differences remained: the matrix's numeric rules (yield no-rounding, assay
  rounding/OOT, SAE India 14-day, test-licence 45-working-day) were already aligned in the prior
  round and the matrix confirms them.

### Matrix vs FIX-02 (item 5)
- **No numeric disagreement** between the matrix and FIX-02 — they are consistent.
- Where the matrix gives a *generic* example spec (TC-012: USP 97.5–102.5) and FIX-02 carries a
  *per-batch* spec for a different product (B-2026-005 Losartan **API** = 98.5–101.0), **FIX-02's
  per-batch value is used** (that batch is an API, not the finished oral solid in the TC-012 example).
- Fixture-vs-instruction (not matrix-vs-FIX-02): `FIX-01` labels AUD-9001 `ACCEPT`, but the change
  request says the empty-content hash must not be accepted — **we follow the instruction** and reject it.

## Notes / honest caveats
- **US serialization (TC-011)** — India Schedule-H1 + QR, and the >0.5% reconciliation-variance
  lock, are fully enforced. The US serial *export* returns the serial list rather than a full
  DSCSA/EPCIS XML envelope (GTIN+SN+Lot+Expiry schema). Functionally demonstrates the rule; a
  production system would emit conformant EPCIS.
- **Seed passwords** come from `PHARMA_SEED_PASSWORD`; in `NODE_ENV=production` the seed
  **refuses to run** without it (no well-known default), and the console never prints a real secret.
  In dev/test it falls back to the local-only default `Pharma@123`.
- **PDF searchability** is detected by a documented heuristic (`/BaseFont` present ⇒ text
  layer). Robust for the synthetic fixtures; a production system would use full text extraction.
- **PDF >100 MB** rule uses a configurable threshold (`REG_MAX_PDF_BYTES`, default 100 MB).
  The test exercises the boundary at a small threshold rather than uploading a 100 MB file.
- **Regulatory name/expiry/MD5** compare client-supplied metadata against server-computed
  file facts (md5, size, pages, searchable, locked). File-structure checks are fully server-side.
- **Admin** is not a global action superuser (by design, for crisp 403 tests): it manages users
  and can read everything, but domain actions still enforce their own role + e-signature rules.
- The reason-rule guard runs before mutations for JSON requests; for the two multipart routes
  (Regulatory, Import) the reason is validated by the audit layer after the file is processed.
- Pre-existing frontend lint debt (27 errors on `main`, unrelated to this module) is unchanged;
  all new `pharma/*` files are lint-clean. See the delivery report.
