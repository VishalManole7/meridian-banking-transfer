import type { Database } from "./types.js";

export async function ensureSchema(db: Database): Promise<void> {
  await db.query(`
    CREATE SEQUENCE IF NOT EXISTS account_number_seq START 100001;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS accounts (
      id SERIAL PRIMARY KEY,
      account_number VARCHAR(24) UNIQUE NOT NULL,
      holder_name VARCHAR(120) NOT NULL,
      email VARCHAR(160),
      account_type VARCHAR(16) NOT NULL CHECK (account_type IN ('SAVINGS', 'CURRENT')),
      status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN')),
      balance NUMERIC(15, 2) NOT NULL CHECK (balance >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Safe migration for existing databases created prior to status column
  await db.query(`
    ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE';
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      reference_id VARCHAR(64) UNIQUE NOT NULL,
      idempotency_key VARCHAR(128) UNIQUE,
      from_account_id INT REFERENCES accounts(id),
      to_account_id INT NOT NULL REFERENCES accounts(id),
      amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
      status VARCHAR(16) NOT NULL CHECK (status IN ('COMPLETED', 'FAILED')),
      description VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_transactions_from_account
      ON transactions(from_account_id);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_transactions_to_account
      ON transactions(to_account_id);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_transactions_created_at
      ON transactions(created_at DESC, id DESC);
  `);
}
