# Pharma Quality — Coverage

Legend — **Status**: Built / Partial / Not built. **Result**: automated API test result
(`backend/test/*.test.js`, run with `npm test`) + verified in the UI browser flow.
All 65 API tests pass. TC-006 is **out of scope** per the brief.

The original `docs/pharma` test matrix/CSV did not exist, so these TC IDs were defined
from the build brief (recorded in `DECISIONS.md`).

| TC | Rule | Screen | Status | Result |
|----|------|--------|--------|--------|
| TC-001 | Unauthorised API ⇒ 403 (role gate) | Login / all | Built | Pass (`auth` 403) |
| TC-002 | Lock after exactly 5 failed logins | Login / Users | Built | Pass (`auth`) |
| TC-003 | Idle timeout 15 min ⇒ 440 | all | Built | Pass (`auth`) |
| TC-004 | Admin unlock restores login | Users | Built | Pass (`auth`) |
| TC-005 | Audit reason blank / <5 chars rejected; =5 passes | Audit | Built | Pass (`audit`) |
| TC-006 | — | — | **Out of scope** | — |
| TC-007 | Audit uses server time; records old→new | Audit | Built | Pass (`audit`) |
| TC-008 | Audit immutable — no edit/delete, even Admin | Audit | Built | Pass (`audit`) |
| TC-009 | E-signature requires password re-entry | Batch detail | Built | Pass (`esign`) |
| TC-010 | Block self-approval | Batch detail | Built | Pass (`esign`) |
| TC-011 | Later changes invalidate signatures | Batch detail | Built | Pass (`esign`) |
| TC-012 | Reject stale concurrent edit (409) | Batch detail | Built | Pass (`esign`) |
| TC-013 | Line clearance by 2 different users before granulation | Batch detail | Built | Pass (`batch`) |
| TC-014 | Yield 97.0–101.0 passes; outside opens investigation | Batch detail | Built | Pass (`batch`, boundaries 97.0/101.0/96.9/101.1) |
| TC-015 | Open Critical/Major deviation blocks release | Batch detail / Deviations | Built | Pass (`batch`) |
| TC-016 | Open CAPA blocks release; release works after closure | Batch detail / Deviations | Built | Pass (`batch`) |
| TC-017 | IP spec for India, USP for US | Lab | Built | Pass (`lab`) |
| TC-018 | Assay 1-decimal rounding (half-up) | Lab | Built | Pass (`lab`, 99.45→99.5) |
| TC-019 | OOS locks until Phase I sign-off | Lab | Built | Pass (`lab`) |
| TC-020 | OOT alert above 3 SD | Lab | Built | Pass (`lab`) |
| TC-021 | Expired reference standard blocks entry | Lab | Built | Pass (`lab`) |
| TC-022 | Flag unregistered injections | Lab | Built | Pass (`lab`) |
| TC-023 | Overdue balance blocked | Equipment | Built | Pass (`equipment`) |
| TC-024 | Room pressure below 10 Pa alert (10 Pa OK) | Equipment | Built | Pass (`equipment`, boundary 9.9/10) |
| TC-025 | NDMA above 0.03 ppm ⇒ hold (0.03 OK) | Products | Built | Pass (`product`, boundary) |
| TC-026 | Unapproved solvent blocked | Products | Built | Pass (`product`) |
| TC-027 | API CoA shows retest date | Products | Built | Pass (`product`) |
| TC-028 | f2 ≥ 50.0 passes (49.9 fails) | Products | Built | Pass (`product`, boundary) |
| TC-029 | Residue above limit blocks equipment | Products | Built | Pass (`product`) |
| TC-030 | Expired media fill blocks filling | Batch detail | Built | Pass (`sterile`) |
| TC-031 | Sterility + LAL + CCIT must pass to release | Batch detail | Built | Pass (`sterile`) |
| TC-032 | >8 °C for >2 h ⇒ quarantine | Batch detail | Built | Pass (`sterile`) |
| TC-033 | Lot release certificate required | Batch detail | Built | Pass (`sterile`) |
| TC-034 | Batch genealogy | Batch detail | Built | Pass (`batch`) |
| TC-035 | Stability India 30°C/75%, US 25°C/60% | Stability | Built | Pass (`stability`) |
| TC-036 | Can't close a timepoint with missing tests | Stability | Built | Pass (`stability`) |
| TC-037 | India packaging: QR + Schedule H1 warning | Packaging | Built | Pass (`packaging`) |
| TC-038 | US packaging: serial data export | Packaging | Built | Pass (`packaging`) |
| TC-039 | Variance above 0.5% locks release (0.5% OK) | Packaging | Built | Pass (`packaging`, boundary) |
| TC-040 | Block site activation until approvals + registry ID | Clinical | Built | Pass (`clinical`) |
| TC-041 | Safety event deadlines (SUSAR-fatal 7d, else 15d) | Clinical | Built | Pass (`clinical`) |
| TC-042 | Safety event XML export | Clinical | Built | Pass (`clinical`) |
| TC-043 | Reject expired CoPP | Regulatory | Built | Pass (`regulatory`) |
| TC-044 | Reject name mismatch | Regulatory | Built | Pass (`regulatory`) |
| TC-045 | Reject bad MD5 | Regulatory | Built | Pass (`regulatory`) |
| TC-046 | Reject missing file | Regulatory | Built | Pass (`regulatory`) |
| TC-047 | Reject locked PDF | Regulatory | Built | Pass (`regulatory`) |
| TC-048 | Reject non-searchable PDF | Regulatory | Built | Pass (`regulatory`) |
| TC-049 | Reject PDF over 100 MB | Regulatory | Built | Pass (`regulatory`, threshold boundary) |
| TC-050 | Test licence routing (low→State, high→Central) | Regulatory | Built | Pass (`regulatory`) |
| TC-051 | Accept instrument CSV/XML with valid checksum | Data Import | Built | Pass (`import`) |
| TC-052 | Quarantine tampered file (checksum mismatch) | Data Import | Built | Pass (`import`) |
| TC-053 | Admin/QA manage reference standards (create/edit, audited, role-gated; Analyst ⇒ 403) | Master Data | Built | Pass (`masterdata`) |
| TC-054 | Admin/QA/Production manage media fills; renewing an expired fill unblocks filling | Master Data | Built | Pass (`masterdata`) |
| TC-055 | Admin deactivates a user → login blocked (403); reactivate restores login | Admin Console / Users | Built | Pass (`admin`) |
| TC-056 | Deactivating an already-inactive user ⇒ 409; non-Admin deactivate ⇒ 403; self-deactivate ⇒ 400 | Users | Built | Pass (`admin`) |
| TC-057 | Admin password reset: old credential fails, new works, plaintext never audited; <8 chars ⇒ 400 | Users | Built | Pass (`admin`) |
| TC-058 | Admin Console aggregates users + master data with live counts/alert flags (Admin only) | Admin Console | Built | Pass (browser smoke) |

## Notes / honest caveats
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
