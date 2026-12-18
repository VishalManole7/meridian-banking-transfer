import type { Database, QueryResultRow } from "../db/types.js";
import { NotFoundError } from "../errors.js";
import { normalizeDecimalString } from "../utils/money.js";

export type TransactionStatus = "COMPLETED" | "FAILED";
export type TransactionDirection = "DEBIT" | "CREDIT" | "TRANSFER";
export type TransactionFilter = "all" | "sent" | "received";

export interface TransactionDTO {
  id: number;
  reference_id: string;
  idempotency_key: string | null;
  from_account_id: number | null;
  from_account_number: string | null;
  from_holder_name: string | null;
  to_account_id: number;
  to_account_number: string;
  to_holder_name: string;
  amount: string;
  status: TransactionStatus;
  direction: TransactionDirection;
  description: string | null;
  created_at: string;
}

interface TransactionJoinRow extends QueryResultRow {
  id: number;
  reference_id: string;
  idempotency_key: string | null;
  from_account_id: number | null;
  from_account_number: string | null;
  from_holder_name: string | null;
  to_account_id: number;
  to_account_number: string;
  to_holder_name: string;
  amount: string;
  status: TransactionStatus;
  description: string | null;
  created_at: Date | string;
}

export function formatTransactionRow(
  row: TransactionJoinRow,
  perspectiveAccountId?: number
): TransactionDTO {
  const fromId =
    row.from_account_id === null || row.from_account_id === undefined
      ? null
      : Number(row.from_account_id);
  const toId = Number(row.to_account_id);

  let direction: TransactionDirection = "TRANSFER";
  if (perspectiveAccountId !== undefined) {
    direction = fromId === perspectiveAccountId ? "DEBIT" : "CREDIT";
  } else if (fromId === null) {
    direction = "CREDIT";
  }

  return {
    id: Number(row.id),
    reference_id: String(row.reference_id),
    idempotency_key: row.idempotency_key ? String(row.idempotency_key) : null,
    from_account_id: fromId,
    from_account_number: row.from_account_number
      ? String(row.from_account_number)
      : null,
    from_holder_name: row.from_holder_name ? String(row.from_holder_name) : null,
    to_account_id: toId,
    to_account_number: String(row.to_account_number),
    to_holder_name: String(row.to_holder_name),
    amount: normalizeDecimalString(String(row.amount), { allowZero: false }),
    status: row.status,
    direction,
    description: row.description ? String(row.description) : null,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(String(row.created_at)).toISOString(),
  };
}

const BASE_SELECT = `
  SELECT
    t.id,
    t.reference_id,
    t.idempotency_key,
    t.from_account_id,
    fa.account_number AS from_account_number,
    fa.holder_name AS from_holder_name,
    t.to_account_id,
    ta.account_number AS to_account_number,
    ta.holder_name AS to_holder_name,
    t.amount::text AS amount,
    t.status,
    t.description,
    t.created_at
  FROM transactions t
  LEFT JOIN accounts fa ON fa.id = t.from_account_id
  INNER JOIN accounts ta ON ta.id = t.to_account_id
`;

export async function listAllTransactions(
  db: Database,
  limit = 100
): Promise<TransactionDTO[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 500);
  const { rows } = await db.query<TransactionJoinRow>(
    `${BASE_SELECT}
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT $1`,
    [safeLimit]
  );
  return rows.map((row) => formatTransactionRow(row));
}

export async function listAccountTransactions(
  db: Database,
  accountId: number,
  filter: TransactionFilter = "all"
): Promise<TransactionDTO[]> {
  const accountExists = await db.query<{ id: number }>(
    `SELECT id FROM accounts WHERE id = $1`,
    [accountId]
  );
  if (accountExists.rows.length === 0) {
    throw new NotFoundError(`Account ${accountId} not found`);
  }

  let whereClause = `(t.from_account_id = $1 OR t.to_account_id = $1)`;
  if (filter === "sent") {
    whereClause = `t.from_account_id = $1`;
  } else if (filter === "received") {
    whereClause = `t.to_account_id = $1`;
  }

  const { rows } = await db.query<TransactionJoinRow>(
    `${BASE_SELECT}
     WHERE ${whereClause}
     ORDER BY t.created_at DESC, t.id DESC`,
    [accountId]
  );

  return rows.map((row) => formatTransactionRow(row, accountId));
}
