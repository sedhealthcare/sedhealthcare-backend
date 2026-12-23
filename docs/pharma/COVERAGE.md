# Pharma Quality — Coverage

Legend — **Status**: Built / Partial / Not built. **Result**: automated API test result
(`backend/test/*.test.js`, run with `npm test`) + verified in the UI browser flow.
All 82 API tests pass. PH-006 is **out of scope** per the brief.

These are **our own** test IDs, prefixed **PH-** (renamed from the earlier `TC-` to avoid
colliding with the source matrix's numbering). The source matrix
`India_US_Pharma_QA_Validation_Matrix_v2` and the `FIX-01` / `FIX-02` fixtures were **not
supplied** in `docs/pharma` (see the Matrix mapping section below), so these PH IDs were
defined from the build brief (recorded in `DECISIONS.md`).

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

> **Source file status:** `India_US_Pharma_QA_Validation_Matrix_v2`, `FIX-01` and `FIX-02`
> are **not present** in `docs/pharma` (only `COVERAGE.md`, `DECISIONS.md`, `RUN.md` are).
> They were never supplied to this build. The four matrix rows whose exact definitions were
> given in the pre-deployment change-request (TC-010, TC-014, TC-017, TC-020) are mapped in
> full below and enforced + tested. The remaining matrix rows are listed for completeness but
> **cannot be mapped authoritatively until the matrix file is added** — marked *not supplied*.

| Matrix TC | Matrix rule (as supplied) | Maps to PH | Status / test |
|-----------|---------------------------|------------|---------------|
| TC-001 | *not supplied* | — | Pending matrix file |
| TC-002 | *not supplied* | — | Pending matrix file |
| TC-003 | *not supplied* | — | Pending matrix file |
| TC-004 | *not supplied* | — | Pending matrix file |
| TC-005 | *not supplied* | — | Pending matrix file |
| TC-006 | *not supplied* | — | Pending matrix file |
| TC-007 | *not supplied* | — | Pending matrix file |
| TC-008 | *not supplied* | — | Pending matrix file |
| TC-009 | *not supplied* | — | Pending matrix file |
| **TC-010** | Yield 96.99 and 101.01 open an investigation; 97.0 and 101.0 pass; **no rounding** before the check | **PH-014** | Built · Pass (`batch`, edges 96.99/101.01/97.0/101.0) |
| TC-011 | *not supplied* | — | Pending matrix file |
| TC-012 | *not supplied* | — | Pending matrix file |
| TC-013 | *not supplied* | — | Pending matrix file |
| **TC-014** | Assay 97.94 = OOS, 97.96 = pass (half-up vs 98.0 lower); 98.6 raises OOT (mean 100.1, SD 0.3) | **PH-018 / PH-019 / PH-020** | Built · Pass (`lab`) |
| TC-015 | *not supplied* | — | Pending matrix file |
| TC-016 | *not supplied* | — | Pending matrix file |
| **TC-017** | SAE reporting deadlines — US: 7-day (fatal SUSAR) / 15-day (other); **India: 14-day** | **PH-041** | Built · Pass (`clinical`) |
| TC-018 | *not supplied* | — | Pending matrix file |
| TC-019 | *not supplied* | — | Pending matrix file |
| **TC-020** | Test licence — low-risk = instant prior-intimation acknowledgement; high-risk (biological/cytotoxic) = 45 working-day CDSCO review | **PH-050** | Built · Pass (`regulatory`) |
| TC-021 | *not supplied* | — | Pending matrix file |
| TC-022 | *not supplied* | — | Pending matrix file |
| TC-023 | *not supplied* | — | Pending matrix file |
| TC-024 | *not supplied* | — | Pending matrix file |

## Notes / honest caveats
- **Source docs missing** — `India_US_Pharma_QA_Validation_Matrix_v2`, `FIX-01`, `FIX-02` are
  absent from `docs/pharma`; see the Matrix mapping section. Only TC-010/014/017/020 are mapped.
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
