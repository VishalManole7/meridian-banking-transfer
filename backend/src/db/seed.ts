import { randomUUID } from "node:crypto";
import type { Database } from "./types.js";

interface CountRow {
  count: number;
  [key: string]: unknown;
}

interface InsertedAccountRow {
  id: number;
  account_number: string;
  [key: string]: unknown;
}

export async function seedIfEmpty(db: Database): Promise<boolean> {
  const { rows } = await db.query<CountRow>(
    "SELECT COUNT(*)::int AS count FROM accounts"
  );
  if ((rows[0]?.count ?? 0) > 0) {
    return false;
  }

  await db.withTransaction(async (client) => {
    const doubleCheck = await client.query<CountRow>(
      "SELECT COUNT(*)::int AS count FROM accounts"
    );
    if ((doubleCheck.rows[0]?.count ?? 0) > 0) {
      return;
    }

    const seedAccounts = [
      {
        holder_name: "Aarav Sharma",
        email: "aarav.sharma@example.com",
        account_type: "SAVINGS",
        balance: "50000.00",
      },
      {
        holder_name: "Priya Patel",
        email: "priya.patel@example.com",
        account_type: "CURRENT",
        balance: "25000.00",
      },
      {
        holder_name: "Rohan Verma",
        email: "rohan.verma@example.com",
        account_type: "SAVINGS",
        balance: "10000.00",
      },
      {
        holder_name: "Ananya Iyer",
        email: "ananya.iyer@example.com",
        account_type: "CURRENT",
        balance: "75000.00",
      },
    ];

    const createdIds: number[] = [];
    for (const acc of seedAccounts) {
      const inserted = await client.query<InsertedAccountRow>(
        `INSERT INTO accounts (account_number, holder_name, email, account_type, balance)
         VALUES ('ACC-' || nextval('account_number_seq')::text, $1, $2, $3, $4::numeric)
         RETURNING id, account_number`,
        [acc.holder_name, acc.email, acc.account_type, acc.balance]
      );
      createdIds.push(inserted.rows[0].id);
    }

    const [aaravId, priyaId, rohanId, ananyaId] = createdIds;

    // Seed initial historical transactions (consistent with current balances)
    await client.query(
      `INSERT INTO transactions (reference_id, from_account_id, to_account_id, amount, status, description, created_at)
       VALUES
         ($1, $2, $3, $4::numeric, 'COMPLETED', $5, NOW() - INTERVAL '2 hours'),
         ($6, $7, $8, $9::numeric, 'COMPLETED', $10, NOW() - INTERVAL '45 minutes'),
         ($11, NULL, $12, $13::numeric, 'COMPLETED', $14, NOW() - INTERVAL '15 minutes')`,
      [
        randomUUID(),
        aaravId,
        priyaId,
        "4500.00",
        "Monthly vendor settlement",
        randomUUID(),
        ananyaId,
        rohanId,
        "2500.00",
        "Shared workspace reimbursement",
        randomUUID(),
        aaravId,
        "10000.00",
        "Opening treasury deposit",
      ]
    );
  });

  return true;
}
