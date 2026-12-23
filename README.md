# SedHealthcare — Backend API

Express + MongoDB API for the SedHealthcare platform. It serves the patient app, the
admin dashboard, and the **Pharma Quality (GxP)** module.

- **Live app:** https://sedhealthcare-frontend.vercel.app (pharma login: https://sedhealthcare-frontend.vercel.app/pharma/login)
- **Live API:** https://sedhealthcare-backend.onrender.com/api (health check: `/api/health`)
- **Frontend repo:** `sedhealthcare-frontend`

## Features

- **Auth** — OTP-based login for patients and admins (demo OTP flow).
- **Doctors / Appointments / Lab tests / Pharmacy** — core patient services + admin management.
- **Pharma Quality module** (`/api/pharma`) — GxP workflows: batches/eBMR, deviations & CAPA,
  lab/QC, equipment, products, stability, packaging, clinical, regulatory, data import, an
  immutable audit trail, e-signatures, roles, and master data. See
  [`docs/pharma/WORKFLOW.md`](docs/pharma/WORKFLOW.md) and
  [`docs/pharma/COVERAGE.md`](docs/pharma/COVERAGE.md).

## Tech stack

- Node.js + Express 5, MongoDB via Mongoose, JWT auth, Jest-free testing with the Node test runner.
- Local development can run with a bundled in-memory MongoDB (no system MongoDB needed).

## Run locally

Prerequisites: Node.js 18+.

```bash
npm install
cp .env.example .env      # if present; otherwise create .env (see variables below)
npm run dev               # starts the API with nodemon
```

- API runs on `http://localhost:5001` by default (`/api/health` returns `{ "ok": true }`).
- For the Pharma module, seed demo data first: `npm run seed:pharma` (see **Seeding** below).

### Scripts

| Script | What it does |
|---|---|
| `npm start` | Start the API (`node server.js`). |
| `npm run dev` | Start with auto-reload (nodemon). |
| `npm test` | Run the API test suite (Node test runner). |
| `npm run seed:pharma` | Seed **pharma-only** demo data (safe; see below). |
| `npm run fixtures:pharma` | Generate synthetic regulatory/import fixture files. |
| `npm run seed` | Seed core (non-pharma) demo data. |

## Environment variables

Set these in `.env` locally and in the host dashboard in the cloud. **Names and purpose only —
never commit real values. `.env` is gitignored.**

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string. In the cloud this is the hosted database; locally it points at a local MongoDB. |
| `JWT_SECRET` | Secret used to sign and verify auth tokens. |
| `PORT` | Port the API listens on (host platforms set this automatically). |
| `NODE_ENV` | `development` or `production`. In `production` the pharma seed requires `PHARMA_SEED_PASSWORD`. |
| `USE_MEMORY_DB` | `1` to boot a bundled in-memory MongoDB for local dev; unset/`0` in the cloud (so the hosted `MONGO_URI` is used). |
| `MEMORY_DB_PORT` | Port for the bundled local MongoDB (local dev only). |
| `MEMORY_DB_PATH` | Folder where the bundled local MongoDB stores data (local dev only; gitignored). |
| `PHARMA_SEED_PASSWORD` | Password assigned to seeded pharma users. Required when seeding in production. Read only by the seed script, never by the running server. |
| `ALLOW_REMOTE_PHARMA_SEED` | Must equal `yes` **on the command line** to allow the pharma seed to run against a non-local database. Never place it in `.env`. |
| `PHARMA_IDLE_MS` | Optional. Pharma session idle-timeout in milliseconds (defaults to 15 minutes). |
| `REG_MAX_PDF_BYTES` | Optional. Maximum accepted regulatory PDF size in bytes (defaults to 100 MB). |

## Seeding pharma demo data (safe)

The pharma seed only ever touches the pharma collections (all `Pharma*` collections) and the
pharma counters. It **never** changes `users`, `doctors`, `appointments` or other existing data,
and it does **not** run on startup.

**Local (default):**

```bash
npm run seed:pharma
```

**A remote/shared database (opt-in, guarded):** the seed refuses a non-local database unless you
pass the flag on the command line (it is rejected if placed in `.env`). In remote mode it prints
the database name and record counts **before and after**, writes only pharma data, and aborts if
`users`/`doctors`/`appointments` change.

```bash
ALLOW_REMOTE_PHARMA_SEED=yes PHARMA_SEED_PASSWORD='<choose-a-password>' NODE_ENV=production \
  MONGO_URI='<your-database-uri>' node seed/pharmaSeed.js
```

> Use placeholders above. Do not paste a real password or database URI into any file.

## Deploy (Render)

The API is hosted on Render and redeploys when its production branch updates.

1. Merge your reviewed branch into the production branch (`main`).
2. In the Render service → **Environment**, confirm: `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`,
   and that `USE_MEMORY_DB` is **unset** (so the hosted database is used). Add `REG_MAX_PDF_BYTES`
   only if you want a non-default limit. `PHARMA_SEED_PASSWORD` is only needed if you will seed.
3. Render builds and runs `npm start`.
4. Verify: open `/api/health` (expect `{ "ok": true }`), then smoke-test a core endpoint.
5. Do **not** run the pharma seed against production unless you intend to load demo data.

## Rollback (Render)

1. In the Render service → **Deploys**, choose the previous successful deploy → **Rollback**.
   (Or revert the merge commit and let Render redeploy.)
2. The database is unaffected by a code rollback. If a pharma seed was run by mistake, the pharma
   data is isolated in `Pharma*` collections and can be removed without touching other data.
