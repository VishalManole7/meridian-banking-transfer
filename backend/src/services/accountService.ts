import type { Database, QueryResultRow } from "../db/types.js";
import { NotFoundError, ValidationError } from "../errors.js";
import {
  MoneyValidationError,
  normalizeDecimalString,
} from "../utils/money.js";

export type AccountType = "SAVINGS" | "CURRENT";
export type AccountStatus = "ACTIVE" | "FROZEN";

export interface AccountDTO {
  id: number;
  account_number: string;
  holder_name: string;
  email: string | null;
  account_type: AccountType;
  status: AccountStatus;
  balance: string;
  created_at: string;
}

interface AccountRow extends QueryResultRow {
  id: number;
  account_number: string;
  holder_name: string;
  email: string | null;
  account_type: AccountType;
  status: AccountStatus;
  balance: string;
  created_at: Date | string;
}

export function formatAccountRow(row: AccountRow): AccountDTO {
  return {
    id: Number(row.id),
    account_number: String(row.account_number),
    holder_name: String(row.holder_name),
    email: row.email ? String(row.email) : null,
    account_type: row.account_type,
    status: row.status ?? "ACTIVE",
    balance: normalizeDecimalString(String(row.balance), { allowZero: true }),
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(String(row.created_at)).toISOString(),
  };
}

export interface RecipientDTO {
  id: number;
  account_number: string;
  holder_name: string;
  account_type: AccountType;
  status: AccountStatus;
}

export async function listAccounts(db: Database): Promise<AccountDTO[]> {
  const { rows } = await db.query<AccountRow>(
    `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
     FROM accounts
     ORDER BY id ASC`
  );
  return rows.map(formatAccountRow);
}

export async function listRecipients(db: Database): Promise<RecipientDTO[]> {
  const { rows } = await db.query<{
    id: number;
    account_number: string;
    holder_name: string;
    account_type: AccountType;
    status: AccountStatus;
  }>(
    `SELECT id, account_number, holder_name, account_type, status
     FROM accounts
     ORDER BY id ASC`
  );
  return rows.map((r) => ({
    id: Number(r.id),
    account_number: String(r.account_number),
    holder_name: String(r.holder_name),
    account_type: r.account_type,
    status: r.status ?? "ACTIVE",
  }));
}

export async function getAccountById(
  db: Database,
  id: number
): Promise<AccountDTO> {
  const { rows } = await db.query<AccountRow>(
    `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
     FROM accounts
     WHERE id = $1`,
    [id]
  );
  if (rows.length === 0) {
    throw new NotFoundError(`Account ${id} not found`);
  }
  return formatAccountRow(rows[0]);
}

export async function findAccountByIdentifier(
  db: Database,
  identifier: string
): Promise<AccountDTO> {
  const clean = identifier.trim();
  const { rows } = await db.query<AccountRow>(
    `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
     FROM accounts
     WHERE LOWER(account_number) = LOWER($1)
        OR LOWER(email) = LOWER($1)
     ORDER BY id ASC
     LIMIT 1`,
    [clean]
  );
  if (rows.length === 0) {
    throw new NotFoundError("No account matches that email or account number");
  }
  return formatAccountRow(rows[0]);
}

export interface CreateAccountInput {
  holder_name: string;
  account_type: AccountType;
  email?: string | null;
  initial_balance: string | number;
}

export async function createAccount(
  db: Database,
  input: CreateAccountInput
): Promise<AccountDTO> {
  let normalizedBalance: string;
  try {
    normalizedBalance = normalizeDecimalString(input.initial_balance, {
      allowZero: true,
      fieldName: "Initial balance",
    });
  } catch (err) {
    if (err instanceof MoneyValidationError) {
      throw new ValidationError(err.message);
    }
    throw err;
  }

  const trimmedEmail =
    input.email && input.email.trim().length > 0 ? input.email.trim() : null;

  const { rows } = await db.query<AccountRow>(
    `INSERT INTO accounts (account_number, holder_name, email, account_type, status, balance)
     VALUES ('ACC-' || nextval('account_number_seq')::text, $1, $2, $3, 'ACTIVE', $4::numeric)
     RETURNING id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at`,
    [input.holder_name.trim(), trimmedEmail, input.account_type, normalizedBalance]
  );

  return formatAccountRow(rows[0]);
}
