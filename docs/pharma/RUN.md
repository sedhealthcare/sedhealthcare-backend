# Pharma Quality — Run & Test (local)

Two repos, both on branch `feature/pharma-module`. No system MongoDB needed — the backend
boots a bundled local MongoDB (`mongodb-memory-server`) on port 27018, data persisted to
`backend/.localdb` (gitignored). It never connects to Atlas/Render.

## Backend (`sedhealthcare-backend`)
```bash
npm install
npm run fixtures:pharma   # generate FIX-03 synthetic files (once; already committed)
npm run seed:pharma       # reset ONLY pharma data + seed FIX-02 batches & users
npm run dev               # API on http://localhost:5001  (nodemon)
npm test                  # 65 API tests (own ephemeral in-memory DB)
```
`.env` (local only, gitignored) sets `MONGO_URI=mongodb://127.0.0.1:27018/sedhealthcare_pharma_test`,
`PORT=5001`, `USE_MEMORY_DB=1`.

## Frontend (`sedhealthcare-frontend`)
```bash
npm install
npm run dev     # http://localhost:5173  — Pharma portal at /pharma/login
npm run build   # production build
```
The Vite dev server proxies `/api` → `http://localhost:5001`, so one tunnel URL serves app + API.
`.trycloudflare.com` hosts are allowed in dev only. Override backend with `VITE_BACKEND_ORIGIN`.

## Test users — password `Pharma@123`
| username | role | note |
|---|---|---|
| analyst1 / analyst2 | Analyst | two analysts |
| qa1 / qa2 | QA | two QA approvers |
| prod1 | Production | |
| reg1 | Regulatory | |
| admin1 | Admin | user management |
| locktest | Analyst | dedicated lockout testing (don't rely on it elsewhere) |

Passwords come from `PHARMA_SEED_PASSWORD`. Locally it defaults to `Pharma@123`; in
`NODE_ENV=production` the seed **refuses to run** unless `PHARMA_SEED_PASSWORD` is set
(e.g. `PHARMA_SEED_PASSWORD='…' NODE_ENV=production npm run seed:pharma`).

## Seeding a remote (demo) database — guarded, opt-in, one-time
By default the seed refuses any non-local `MONGO_URI`. To seed a **remote** database you must
pass the flag **on the command line** (it is rejected if it only appears in `.env`):

```
ALLOW_REMOTE_PHARMA_SEED=yes PHARMA_SEED_PASSWORD='…' NODE_ENV=production \
  MONGO_URI='<remote-uri>' node seed/pharmaSeed.js
```

In remote mode the seed:
- prints only the **database name** and the record counts for `users`, `doctors`,
  `appointments` and each pharma collection **before** writing — never the address or password;
- writes/deletes **only** the `Pharma*` collections and the `pharma_*` counters;
- prints the counts again **after**, and **aborts** if `users`, `doctors` or `appointments` changed.

`PHARMA_SEED_PASSWORD` is still required in production, and is checked **first** — before any
data is cleared — so a missing password fails without touching anything.

## Seeded FIX-02 batches (mirror `FIX02_CoA_eBMR_LIMS_TestFixtures.csv` exactly)
- **B-2026-001** Metformin HCl 500mg Tablets · India/IP · assay 99.6, f2 58.4, yield 99.2 → **release-eligible**
- **B-2026-002** Atorvastatin 20mg Tablets · US/USP · assay 96.4 (OOS, locked), yield 96.99 (fail), f2 49.9 (fail) → **hold**
- **B-2026-003** Ceftriaxone 1g Sterile Injection · India & US · open Critical DEV-9001 + sterility Pending + media fill LINE-B expired → **blocked** until deviation closed **and** media fill requalified **and** sterility/LAL/CCIT pass + lot cert
- **B-2026-004** Adalimumab 40mg/0.8mL PFS (biologic) · balance BAL-004 cal overdue (2026-12-01) + cold-chain 9.4 °C excursion + lot-release pending; MCB→WCB→DS genealogy → **quarantine/locked**
- **B-2026-005** Losartan Potassium API · US & India · expired ref std WS-09 (2026-11-30) + NDMA 0.045 ppm + unapproved recovered solvent; CoA retest date 2028-12-21 → **hold**
- **B-2026-006** extra batch — only an open CAPA-9001; release works once it is closed
