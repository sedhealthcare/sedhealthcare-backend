# Pharma Quality — Batch Workflow

This describes how a batch moves from creation to release, what blocks a release,
and which role may do each step. It documents the behaviour that exists in the code.

## Batch lifecycle

```mermaid
flowchart TD
    A[Create batch] --> B[Line clearance]
    B --> B1{Signed by 2 users?}
    B1 -- No --> B
    B1 -- Yes --> C[Granulation]
    C --> D[Yield check]
    D --> D1{Yield 97.0 - 101.0?}
    D1 -- No --> DEV[Open investigation / deviation]
    D1 -- Yes --> E[Lab result entry]
    E --> E1{Result in spec?}
    E1 -- No --> OOS[OOS - locked until Phase I sign-off]
    E1 -- Yes --> F[QA review]
    F --> G{Release checks pass?}
    G -- No --> BLK[Release blocked]
    G -- Yes --> H[Batch released]
```

- **Line clearance needs two different users to sign** before granulation can start.
  A user cannot provide both signatures.
- **Yield** is checked on the raw value (no rounding). 97.0 and 101.0 pass; 96.99 and
  101.01 open an investigation.
- A lab result outside its spec is **OOS** and the batch is locked until a Phase I
  investigation is signed off.

## What blocks a release

A batch cannot be released while any of these is true:

```mermaid
flowchart LR
    REL[Release requested] --> C1{Open Critical/Major<br/>deviation or CAPA?}
    C1 -- Yes --> X[Blocked]
    C1 -- No --> C2{Any OOS result?}
    C2 -- Yes --> X
    C2 -- No --> C3{Sterile line:<br/>valid media fill?}
    C3 -- No --> X
    C3 -- Yes --> C4{Sterility / LAL / CCIT<br/>passed?}
    C4 -- No --> X
    C4 -- Yes --> C5{Cold chain OK?<br/>not over 8C > 2h}
    C5 -- No --> X
    C5 -- Yes --> C6{Lot release<br/>certificate present?}
    C6 -- No --> X
    C6 -- Yes --> OK[Release allowed]
```

| Blocker | Rule |
|---|---|
| Deviation / CAPA | An **open Critical or Major** deviation or CAPA blocks release until closed. |
| OOS | Any out-of-spec lab result blocks release until investigated and signed off. |
| Media fill | A **sterile** line needs a **valid (not expired)** media fill before filling/release. |
| Sterility | Sterility, LAL (endotoxin) and CCIT tests must **pass** for sterile products. |
| Cold chain | A cold-chain excursion (above 8 °C for over 2 hours) quarantines the batch. |
| Lot certificate | A lot release certificate must be present for sterile/biologic release. |

## Roles per step

| Step | Roles allowed |
|---|---|
| Create batch | Production, Admin |
| Line clearance (each signature) | Production, QA Approver, Admin |
| Granulation | Production, Admin |
| Yield entry | Production, Analyst, Admin |
| Sterile steps (media fill check, setup) | Production, QA Approver, Admin |
| Filling | Production, Admin |
| Lab result entry | Analyst, Admin |
| Phase I (OOS) sign-off | QA Approver, Admin |
| Deviation — raise | Analyst, Production, QA Approver, Admin |
| Deviation / CAPA — close | QA Approver, Admin |
| **Batch release** | QA Approver, Admin |
| Audit trail — edit / delete | **Nobody** (always 403; append-only) |

> E-signatures block **self-approval**: the user who created or signed a record cannot
> also approve it. Stale concurrent edits are rejected.

## Sample seeded batches

Synthetic demo data. B-2026-001…005 mirror the FIX-02 fixtures; B-2026-006 is an extra
batch added to show a release that works once its only blocker is closed.

| Batch | Product | Expected result | Why |
|---|---|---|---|
| B-2026-001 | Metformin HCl 500 mg Tablets | **Release allowed** | All checks pass; clean reference batch. |
| B-2026-002 | Atorvastatin 20 mg Tablets | **Release blocked** | Yield out of range → open investigation. |
| B-2026-003 | Ceftriaxone 1 g Sterile Injection | **Release blocked** | Sterile batch: open deviation **and** media fill **and** sterility must all be cleared first. |
| B-2026-004 | Adalimumab 40 mg/0.8 mL Prefilled Syringe | **Release blocked** | Overdue equipment calibration (plus biologic lot checks). |
| B-2026-005 | Losartan Potassium API | **Release allowed** | API batch with CoA and retest date; checks pass. |
| B-2026-006 | (extra demo batch) | **Blocked, then allowed** | Has only an **open CAPA**. Close the CAPA and release succeeds — demonstrates the CAPA gate. |

See [`COVERAGE.md`](COVERAGE.md) for the full test-case mapping and
[`RUN.md`](RUN.md) for how to run and seed.
