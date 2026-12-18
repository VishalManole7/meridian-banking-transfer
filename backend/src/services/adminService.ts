import { randomUUID } from "node:crypto";
import type { Database, QueryResultRow } from "../db/types.js";
import { NotFoundError, ValidationError } from "../errors.js";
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

export async function updateAccountStatus(
  db: Database,
  accountId: number,
  status: AccountStatus
): Promise<AccountDTO> {
  const { rows } = await db.query<AccountRow>(
    `UPDATE accounts
     SET status = $1
     WHERE id = $2
     RETURNING id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at`,
    [status, accountId]
  );

  if (rows.length === 0) {
    throw new NotFoundError(`Account ${accountId} not found`);
  }

  return formatAccountRow(rows[0]);
}

export async function issueTreasuryDeposit(
  db: Database,
  input: {
    to_account_id: number;
    amount: string | number;
    description?: string | null;
  }
): Promise<{ account: AccountDTO; transaction: TransactionDTO }> {
  let amountMinor: bigint;
  try {
    amountMinor = parseMoneyToMinorUnits(input.amount, {
      allowZero: false,
      fieldName: "Deposit amount",
    });
  } catch (err) {
    if (err instanceof MoneyValidationError) {
      throw new ValidationError(err.message);
    }
    throw err;
  }

  const amountStr = minorUnitsToDecimalString(amountMinor);
  const note =
    input.description && input.description.trim().length > 0
      ? input.description.trim()
      : "Treasury credit deposit";

  return db.withTransaction(async (client) => {
    const locked = await client.query<AccountRow>(
      `SELECT id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at
       FROM accounts
       WHERE id = $1
       FOR UPDATE`,
      [input.to_account_id]
    );

    if (locked.rows.length === 0) {
      throw new NotFoundError(`Account ${input.to_account_id} not found`);
    }

    const acc = locked.rows[0];
    if (acc.status === "FROZEN") {
      throw new ValidationError("Cannot credit a frozen account");
    }

    const currentMinor = dbNumericToMinorUnits(acc.balance);
    const nextBalance = minorUnitsToDecimalString(currentMinor + amountMinor);

    const updatedRes = await client.query<AccountRow>(
      `UPDATE accounts
       SET balance = $1::numeric
       WHERE id = $2
       RETURNING id, account_number, holder_name, email, account_type, status, balance::text AS balance, created_at`,
      [nextBalance, acc.id]
    );

    const txRes = await client.query<{
      id: number;
      reference_id: string;
      idempotency_key: string | null;
      from_account_id: number | null;
      to_account_id: number;
      amount: string;
      status: TransactionStatus;
      description: string | null;
      created_at: Date | string;
    }>(
      `INSERT INTO transactions (reference_id, from_account_id, to_account_id, amount, status, description)
       VALUES ($1, NULL, $2, $3::numeric, 'COMPLETED', $4)
       RETURNING id, reference_id, idempotency_key, from_account_id, to_account_id, amount::text AS amount, status, description, created_at`,
      [randomUUID(), acc.id, amountStr, note]
    );

    const txRow = txRes.rows[0];
    return {
      account: formatAccountRow(updatedRes.rows[0]),
      transaction: formatTransactionRow({
        ...txRow,
        from_account_number: null,
        from_holder_name: null,
        to_account_number: acc.account_number,
        to_holder_name: acc.holder_name,
      }),
    };
  });
}
