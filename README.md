# Meridian — Banking Money Transfer System

A production-grade full-stack Banking Money Transfer System built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + Zod**, and **PostgreSQL** (`pg` with atomic transactions, row-level locking, and strict per-account transfer isolation).

---

## Live Links & Demo Access

- **Live Application (Frontend):** https://meridian-banking-transfer.vercel.app
- **Live Backend Health Check:** https://meridian-banking-api.onrender.com/api/health
- **GitHub Repository:** https://github.com/VishalManole7/meridian-banking-transfer
- **Admin Portal (`/admin`):** `admin@meridianbank.com` / `Meridian@2026`

> *Note: The backend runs on Render's free tier; the first request after inactivity may take ~30–50 seconds to wake up.*

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express, TypeScript, Zod, Helmet, CORS
- **Database:** PostgreSQL (`pg` Pool with `SELECT ... FOR UPDATE`; includes an embedded `@electric-sql/pglite` mode for zero-config local evaluation and integration tests when `DATABASE_URL` is omitted or `USE_PGLITE=true`)
- **Testing:** Vitest + Supertest

---

## Architecture & Concurrency Design

1. **Exact Monetary Representation (No IEEE-754 Floats):**
   - PostgreSQL stores balances and amounts as `NUMERIC(15, 2)` with database-level constraints (`CHECK (balance >= 0)` on `accounts`, `CHECK (amount > 0)` on `transactions`).
   - Backend (`backend/src/utils/money.ts`) and frontend (`frontend/src/utils/money.ts`) parse decimal strings strictly into `BigInt` minor units (paise/cents) for all comparisons, additions, and subtractions—eliminating floating-point rounding drift.
   - Inputs with negative values or more than 2 decimal places are rejected with HTTP `400`.

2. **Atomic Transfers & Deadlock-Free Row Locking:**
   - Every `POST /api/transfers` runs inside a single PostgreSQL transaction (`BEGIN` ... `COMMIT` / `ROLLBACK`).
   - Both involved accounts are locked in **deterministic ascending ID order** (`WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE`) to prevent deadlocks and serialize concurrent transfers against the same account.
   - If `source.balance < amount`, the transaction rolls back immediately, returning HTTP `422` (`{ "error": "Insufficient balance" }`) without mutating either account.

3. **Idempotent Retries:**
   - Optional `Idempotency-Key` header is persisted with a `UNIQUE` constraint in `transactions.idempotency_key`.
   - Duplicate retries with the same payload return the stored transaction (`200 OK`, `idempotent: true`) without double-debiting; reusing the same key with different transfer parameters returns `409 Conflict`.

4. **Per-Account Isolation & Separate Admin Operations:**
   - Customer sign-in (`POST /api/auth/login`) and account creation (`POST /api/accounts`) issue signed HMAC session tokens (`CUSTOMER` role).
   - `POST /api/transfers` enforces `from_account_id === signedInCustomer.accountId` (`403 Forbidden` on cross-account debit attempts), and public payee listings (`GET /api/recipients`) omit private balances and emails.
   - `/admin` uses a separate administrator login (`POST /api/admin/login`, `ADMIN` role) for bank-wide reserve oversight, Treasury Deposits (`from_account_id = NULL`), and Freeze/Activate custody controls.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your local or hosted values (never commit `.env` to Git):

| Variable | Purpose |
| --- | --- |
| `PORT` | Backend HTTP port (default `4000`) |
| `NODE_ENV` | `development` or `production` |
| `CORS_ORIGIN` | Allowed frontend origin (e.g. `http://localhost:5173` locally or your Vercel URL) |
| `DATABASE_URL` | PostgreSQL connection string (leave empty locally to use embedded PGlite) |
| `PGSSL` | `true` for cloud PostgreSQL (Neon/Render), `false` locally |
| `USE_PGLITE` | `true` for embedded local PostgreSQL, `false` when using `DATABASE_URL` |
| `ADMIN_EMAIL` | Administrator portal login email |
| `ADMIN_PASSWORD` | Administrator portal login password |
| `ADMIN_TOKEN_SECRET` | Secret key used to sign session tokens |
| `VITE_API_URL` | Backend base URL for the Vite frontend |

> **Zero-config local mode:** If you don't have a local PostgreSQL server running, set `USE_PGLITE=true` (or omit `DATABASE_URL`) in `backend/.env` and the backend will automatically initialize a local embedded PostgreSQL database under `backend/.pglite/`.

---

## Local Setup & Run Steps

### 1. Install dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Start PostgreSQL (Option A: Docker, Option B: Embedded PGlite)
- **Option A (PostgreSQL via Docker):**
  ```bash
  docker compose up -d
  ```
  Then configure `backend/.env` with `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/banking_db`.
- **Option B (Embedded PostgreSQL / PGlite):**
  Set `USE_PGLITE=true` in `backend/.env` (or leave `DATABASE_URL` unset).

### 3. Start Backend & Frontend in Development
```bash
npm run dev
```
- Backend API runs on `http://localhost:4000` (auto-creates schema and seeds 4 sample accounts + 3 sample transactions if empty).
- Frontend UI runs on `http://localhost:5173` (proxying `/api/*` to `http://localhost:4000`).

### 4. Run Automated Tests & Production Builds
```bash
npm test
npm run build
```

---

## REST API Summary

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health & DB connectivity check (`{ status: "ok" }`) |
| `GET` | `/api/recipients` | Public payee directory (`id`, `account_number`, `holder_name`, `account_type`, `status` — no private balances) |
| `POST` | `/api/accounts` | Create account (`holder_name`, `account_type`, `email?`, `initial_balance >= 0`); returns `{ account, token }` |
| `POST` | `/api/auth/login` | Customer sign-in by email or `ACC-` number; returns `{ account, token }` |
| `GET` | `/api/auth/session` | Fetch authenticated customer's live account details |
| `GET` | `/api/accounts` | Admin-only list of all accounts with balances |
| `GET` | `/api/accounts/:id` | Fetch account details (restricted to account owner or Admin) |
| `GET` | `/api/accounts/:id/transactions` | Account ledger (`?filter=all\|sent\|received`), newest first (owner or Admin) |
| `GET` | `/api/transactions` | Customer-scoped transactions (or global ledger for Admin) |
| `POST` | `/api/transfers` | Atomic money transfer (enforces `from_account_id === signed-in customer` & `Idempotency-Key`) |
| `POST` | `/api/admin/login` | Administrator sign-in returning Bearer session token |
| `GET` | `/api/admin/summary` | Protected admin telemetry, reserve summary, and integrity check |
| `POST` | `/api/admin/deposits` | Protected admin treasury credit deposit (`from_account_id = NULL`) |
| `PATCH` | `/api/admin/accounts/:id/status` | Protected admin toggle (`ACTIVE` / `FROZEN`) |

---

## Deployment Guide

- **Frontend (Vercel):** Deploy `frontend/` with root directory `frontend`, build command `npm run build`, output directory `dist`, and `VITE_API_URL` set to your backend URL. `frontend/vercel.json` handles SPA rewrites.
- **Backend (Render / Railway / Fly.io):** Use `render.yaml` or deploy `backend/` with `npm run build` / `npm run start`, `DATABASE_URL` pointing to managed PostgreSQL, `PGSSL=true`, and `CORS_ORIGIN` set to your Vercel domain.

---

## Step-by-Step Sample Usage & Verification Flow

1. **Sign In or Open an Account:** Open https://meridian-banking-transfer.vercel.app (or `http://localhost:5173` locally). Select one of the seeded customer accounts (e.g., `Aarav Sharma · ACC-100001`), or click **Open a New Account** (`Meera Krishnan`, `SAVINGS`, `1500.00`) to create `ACC-100005` and sign in automatically.
2. **Transfer Money:** Navigate to **Transfer** (`/transfer`). Your `From Account` is locked to your signed-in account. Select a recipient (e.g., `Priya Patel · ACC-100002`), enter `2500.50`, add a note `"Project advance"`, and click **Send Money**.
3. **Verify Live Ledger Update:** Observe the confirmation banner, updated balance, and the new `COMPLETED` (`DEBIT`) transaction highlighted at the top of **Recent Transfers** without refreshing the page.
4. **Test Over-Balance Guard:** Attempt to send an amount greater than your available balance (e.g., `999999.00`). Both client-side validation and server enforcement (`422 Insufficient balance`) reject the transfer without mutating either balance.
5. **Verify Recipient Receipt & Statement Filters:** Use the top-right account menu → **Switch Customer Account** to sign in as `Priya Patel` (`ACC-100002`), then check **Overview** or **Ledger** (`/transactions`) and toggle `All` / `Sent` / `Received` to see the `CREDIT` entry.
6. **Verify Admin Portal (`/admin`):** Open **Admin Portal** (`/admin`), sign in with `admin@meridianbank.com` / `Meridian@2026`, inspect total reserves across all accounts, issue a **Treasury Deposit**, or test **Freeze / Activate** on an account.
