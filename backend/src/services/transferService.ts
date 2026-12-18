import { randomUUID } from "node:crypto";
import type { Database, DbClient, QueryResultRow } from "../db/types.js";
import {
  ConflictError,
  InsufficientBalanceError,
  NotFoundError,
  ValidationError,
} from "../errors.js";
import {
  dbNumericToMinorUnits,
  minorUnitsToDecimalString,
  MoneyValidationError,
  parseMoneyToMinorUnits,
} from "../utils/money.js";
import {
  formatAccountRow,
  type AccountDTO,
  type AccountStatus,
  type AccountType,
} from "./accountService.js";
import {
  formatTransactionRow,
  type TransactionDTO,
  type TransactionStatus,
} from "./transactionService.js";

interface LockedAccountRow extends QueryResultRow {
  id: number;
  account_number: string;
  holder_name: string;
  email: string | null;
  account_type: AccountType;
  status: AccountStatus;
  balance: string;
  created_at: Date | string;
}

interface ExistingTxRow extends QueryResultRow {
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

export interface TransferInput {
  from_account_id: number;
  to_account_id: number;
  amount: string | number;
  description?: string | null;
}

export interface TransferResult {
  transaction: TransactionDTO;
  from_account: AccountDTO;
  to_account: AccountDTO;
  idempotent: boolean;
}

async function fetchStoredIdempotentTransfer(
  client: DbClient,
  idempotencyKey: string,
  expectedFromId: number,
  expectedToId: number,
  expectedAmountStr: string
): Promise<TransferResult | null> {
  const txRes = await client.query<ExistingTxRow>(
    `SELECT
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
     WHERE t.idempotency_key = $1`,
    [idempotencyKey]
  );

  if (txRes.rows.length === 0) {
    return null;
  }

  const row = txRes.rows[0];
  const storedTx = formatTransactionRow(row);
  if (
    storedTx.from_account_id !== expectedFromId ||
    storedTx.to_account_id !== expectedToId ||
    storedTx.amount !== expectedAmountStr
  ) {
    throw new ConflictError(
      "Idempotency-Key was already used for a different transfer payload"
    );
  }

  const accRes = await client.query<LockedAccountRow>(
    `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
     FROM accounts
     WHERE id IN ($1, $2)`,
    [expectedFromId, expectedToId]
  );

  const fromAccRow = accRes.rows.find((a) => Number(a.id) === expectedFromId);
  const toAccRow = accRes.rows.find((a) => Number(a.id) === expectedToId);
  if (!fromAccRow || !toAccRow) {
    throw new NotFoundError("Associated account no longer exists");
  }

  return {
    transaction: storedTx,
    from_account: formatAccountRow(fromAccRow),
    to_account: formatAccountRow(toAccRow),
    idempotent: true,
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function executeTransfer(
  db: Database,
  input: TransferInput,
  idempotencyKey?: string
): Promise<TransferResult> {
  if (input.from_account_id === input.to_account_id) {
    throw new ValidationError("Source and destination accounts must be different");
  }

  let amountMinor: bigint;
  try {
    amountMinor = parseMoneyToMinorUnits(input.amount, {
      allowZero: false,
      fieldName: "Transfer amount",
    });
  } catch (err) {
    if (err instanceof MoneyValidationError) {
      throw new ValidationError(err.message);
    }
    throw err;
  }

  const amountStr = minorUnitsToDecimalString(amountMinor);
  const cleanKey =
    idempotencyKey && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;

  if (cleanKey) {
    const existing = await fetchStoredIdempotentTransfer(
      db,
      cleanKey,
      input.from_account_id,
      input.to_account_id,
      amountStr
    );
    if (existing) {
      return existing;
    }
  }

  const trimmedDescription =
    input.description && input.description.trim().length > 0
      ? input.description.trim()
      : null;

  try {
    return await db.withTransaction(async (client) => {
      if (cleanKey) {
        const existingInTx = await fetchStoredIdempotentTransfer(
          client,
          cleanKey,
          input.from_account_id,
          input.to_account_id,
          amountStr
        );
        if (existingInTx) {
          return existingInTx;
        }
      }

      // Lock accounts in ascending ID order to prevent deadlocks across concurrent transfers
      const [firstId, secondId] =
        input.from_account_id < input.to_account_id
          ? [input.from_account_id, input.to_account_id]
          : [input.to_account_id, input.from_account_id];

      const locked = await client.query<LockedAccountRow>(
        `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
         FROM accounts
         WHERE id IN ($1, $2)
         ORDER BY id ASC
         FOR UPDATE`,
        [firstId, secondId]
      );

      const fromRow = locked.rows.find(
        (r) => Number(r.id) === input.from_account_id
      );
      const toRow = locked.rows.find(
        (r) => Number(r.id) === input.to_account_id
      );

      if (!fromRow) {
        throw new NotFoundError(
          `Source account ${input.from_account_id} not found`
        );
      }
      if (!toRow) {
        throw new NotFoundError(
          `Destination account ${input.to_account_id} not found`
        );
      }
      if (fromRow.status === "FROZEN") {
        throw new ValidationError("Source account is currently frozen");
      }
      if (toRow.status === "FROZEN") {
        throw new ValidationError("Destination account is currently frozen");
      }

      const fromBalanceMinor = dbNumericToMinorUnits(fromRow.balance);
      const toBalanceMinor = dbNumericToMinorUnits(toRow.balance);

      if (fromBalanceMinor < amountMinor) {
        throw new InsufficientBalanceError("Insufficient balance");
      }

      const nextFromBalance = minorUnitsToDecimalString(
        fromBalanceMinor - amountMinor
      );
      const nextToBalance = minorUnitsToDecimalString(
        toBalanceMinor + amountMinor
      );

      const updatedFromRes = await client.query<LockedAccountRow>(
        `UPDATE accounts
         SET balance = $1::numeric
         WHERE id = $2
         RETURNING id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at`,
        [nextFromBalance, fromRow.id]
      );

      const updatedToRes = await client.query<LockedAccountRow>(
        `UPDATE accounts
         SET balance = $1::numeric
         WHERE id = $2
         RETURNING id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at`,
        [nextToBalance, toRow.id]
      );

      const referenceId = randomUUID();
      const insertedTxRes = await client.query<{
        id: number;
        reference_id: string;
        idempotency_key: string | null;
        from_account_id: number;
        to_account_id: number;
        amount: string;
        status: TransactionStatus;
        description: string | null;
        created_at: Date | string;
      }>(
        `INSERT INTO transactions (
           reference_id,
           idempotency_key,
           from_account_id,
           to_account_id,
           amount,
           status,
           description
         )
         VALUES ($1, $2, $3, $4, $5::numeric, 'COMPLETED', $6)
         RETURNING id, reference_id, idempotency_key, from_account_id, to_account_id, amount::text AS amount, status, description, created_at`,
        [
          referenceId,
          cleanKey,
          fromRow.id,
          toRow.id,
          amountStr,
          trimmedDescription,
        ]
      );

      const txRow = insertedTxRes.rows[0];
      const formattedTx = formatTransactionRow({
        ...txRow,
        from_account_number: fromRow.account_number,
        from_holder_name: fromRow.holder_name,
        to_account_number: toRow.account_number,
        to_holder_name: toRow.holder_name,
      });

      return {
        transaction: formattedTx,
        from_account: formatAccountRow(updatedFromRes.rows[0]),
        to_account: formatAccountRow(updatedToRes.rows[0]),
        idempotent: false,
      };
    });
  } catch (err) {
    if (cleanKey && isPgUniqueViolation(err)) {
      const existing = await fetchStoredIdempotentTransfer(
        db,
        cleanKey,
        input.from_account_id,
        input.to_account_id,
        amountStr
      );
      if (existing) {
        return existing;
      }
    }
    throw err;
  }
}
