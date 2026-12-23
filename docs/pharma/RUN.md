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

## Seeded FIX-02 batches
- **B-2026-001** clean oral batch (cleared, granulated, yield 99.5%)
- **B-2026-002** oral with an OOS lab result (locked)
- **B-2026-003** sterile — blocked until deviation DEV-9001 closed **and** sterility/LAL/CCIT pass **and** lot cert; media fill line LINE-B is expired (filling blocked)
- **B-2026-004** oral — weighing balance BAL-004 calibration overdue (release blocked)
- **B-2026-005** oral — yield 95% (open yield investigation DEV-9002)
- **B-2026-006** oral — only an open CAPA-9001; release works once it is closed
