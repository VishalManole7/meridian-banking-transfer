# Meridian — Banking Money Transfer System

A production-grade full-stack Banking Money Transfer System built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + Zod**, and **PostgreSQL** (`pg` with atomic transactions and row-level locking).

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

---

## Environment Variables

Copy `.env.example` to `.env` (or configure your hosting provider):

```env
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/banking_db
PGSSL=false
USE_PGLITE=false
VITE_API_URL=http://localhost:4000
```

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

1. **Inspect Seeded Accounts:** Open the dashboard (`http://localhost:5173`) to see 4 seeded accounts (e.g., Aarav Sharma `₹50,000.00`, Priya Patel `₹25,000.00`, Rohan Verma `₹10,000.00`, Ananya Iyer `₹75,000.00`) and initial ledger history.
2. **Create a New Account:** Click **Create Account**, enter holder name `Meera Krishnan`, type `SAVINGS`, initial balance `1500.00`, and submit. Verify the new `ACC-100005` card appears immediately.
3. **Transfer Money:** In the **Transfer Funds** card, select Aarav Sharma as source, Meera Krishnan as destination, enter `2500.50`, add a note `"Project advance"`, and click **Send Money**.
4. **Verify Live Ledger Update:** Observe the confirmation banner, updated balances (`₹47,499.50` and `₹4,000.50`), and the new `COMPLETED` transaction highlighted at the top of **Transaction History** without refreshing the page.
5. **Test Over-Balance Guard:** Try transferring `999999.00` from Rohan Verma (`₹10,000.00`). Both frontend validation and backend enforcement (`422 Insufficient balance`) block the transfer and keep all balances untouched.
6. **Filter Account Ledger:** Click any account card and toggle `All` / `Sent` / `Received` in Transaction History to inspect account-scoped `DEBIT` and `CREDIT` entries.
