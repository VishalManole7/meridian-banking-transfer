import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createDatabase } from "../db/client.js";
import { ensureSchema } from "../db/schema.js";
import type { Database } from "../db/types.js";

describe("Banking Money Transfer REST API", () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = createDatabase({ usePglite: true });
    await ensureSchema(db);
    app = createApp(db);
  });

  afterEach(async () => {
    await db.close();
  });

  async function loginAsAdmin(): Promise<string> {
    const res = await request(app).post("/api/admin/login").send({
      email: "admin@meridianbank.com",
      password: "Meridian@2026",
    });
    expect(res.status).toBe(200);
    return res.body.token as string;
  }

  it("GET /api/health returns 200 OK", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("creates accounts with valid balances, returns customer token, and rejects negative or >2 decimal balances", async () => {
    const createRes = await request(app).post("/api/accounts").send({
      holder_name: "Alice Mercer",
      account_type: "SAVINGS",
      email: "alice@example.com",
      initial_balance: "1500.50",
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.token).toBeTruthy();
    expect(createRes.body.account).toMatchObject({
      holder_name: "Alice Mercer",
      account_type: "SAVINGS",
      email: "alice@example.com",
      balance: "1500.50",
      status: "ACTIVE",
    });
    expect(createRes.body.account.account_number).toMatch(/^ACC-\d+$/);

    const zeroRes = await request(app).post("/api/accounts").send({
      holder_name: "Bob Zero",
      account_type: "CURRENT",
      initial_balance: "0",
    });
    expect(zeroRes.status).toBe(201);
    expect(zeroRes.body.account.balance).toBe("0.00");

    const negRes = await request(app).post("/api/accounts").send({
      holder_name: "Negative Nancy",
      account_type: "SAVINGS",
      initial_balance: "-50.00",
    });
    expect(negRes.status).toBe(400);

    const precisionRes = await request(app).post("/api/accounts").send({
      holder_name: "Tiny Precision",
      account_type: "SAVINGS",
      initial_balance: "100.123",
    });
    expect(precisionRes.status).toBe(400);

    // Public recipients list hides balances and emails
    const recRes = await request(app).get("/api/recipients");
    expect(recRes.status).toBe(200);
    expect(recRes.body.recipients).toHaveLength(2);
    expect(recRes.body.recipients[0].balance).toBeUndefined();
    expect(recRes.body.recipients[0].email).toBeUndefined();
  });

  it("enforces strict per-account isolation on transfers, balances, and statements", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Customer One",
      account_type: "SAVINGS",
      initial_balance: "1000.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Customer Two",
      account_type: "CURRENT",
      initial_balance: "500.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;

    // Unauthenticated transfer is rejected
    const unauthTx = await request(app).post("/api/transfers").send({
      from_account_id: acc1.id,
      to_account_id: acc2.id,
      amount: "100.00",
    });
    expect(unauthTx.status).toBe(401);

    // Customer 1 cannot transfer FROM Customer 2's account (403 Forbidden)
    const crossTransfer = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc2.id,
        to_account_id: acc1.id,
        amount: "100.00",
      });
    expect(crossTransfer.status).toBe(403);

    // Customer 1 cannot read Customer 2's private account details or ledger (403)
    const crossAcc = await request(app)
      .get(`/api/accounts/${acc2.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(crossAcc.status).toBe(403);

    const crossTx = await request(app)
      .get(`/api/accounts/${acc2.id}/transactions`)
      .set("Authorization", `Bearer ${token1}`);
    expect(crossTx.status).toBe(403);
  });

  it("executes atomic transfers, updates balances, and records history with DEBIT/CREDIT filters", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Sender One",
      account_type: "SAVINGS",
      initial_balance: "1000.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Receiver Two",
      account_type: "CURRENT",
      initial_balance: "250.25",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;
    const token2 = acc2Res.body.token as string;

    const transferRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "300.75",
        description: "Invoice #42",
      });

    expect(transferRes.status).toBe(201);
    expect(transferRes.body.from_account.balance).toBe("699.25");
    expect(transferRes.body.to_account.balance).toBe("551.00");
    expect(transferRes.body.transaction).toMatchObject({
      from_account_id: acc1.id,
      to_account_id: acc2.id,
      amount: "300.75",
      status: "COMPLETED",
      description: "Invoice #42",
    });

    const senderHistory = await request(app)
      .get(`/api/accounts/${acc1.id}/transactions?filter=sent`)
      .set("Authorization", `Bearer ${token1}`);
    expect(senderHistory.status).toBe(200);
    expect(senderHistory.body.transactions).toHaveLength(1);
    expect(senderHistory.body.transactions[0].direction).toBe("DEBIT");

    const receiverHistory = await request(app)
      .get(`/api/accounts/${acc2.id}/transactions?filter=received`)
      .set("Authorization", `Bearer ${token2}`);
    expect(receiverHistory.status).toBe(200);
    expect(receiverHistory.body.transactions).toHaveLength(1);
    expect(receiverHistory.body.transactions[0].direction).toBe("CREDIT");
  });

  it("rejects transfers exceeding available balance without mutating either account", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Low Balance",
      account_type: "SAVINGS",
      initial_balance: "100.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Target Account",
      account_type: "CURRENT",
      initial_balance: "50.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;
    const token2 = acc2Res.body.token as string;

    const failRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "100.01",
      });

    expect(failRes.status).toBe(422);
    expect(failRes.body.error).toMatch(/insufficient balance/i);

    const check1 = await request(app)
      .get(`/api/accounts/${acc1.id}`)
      .set("Authorization", `Bearer ${token1}`);
    const check2 = await request(app)
      .get(`/api/accounts/${acc2.id}`)
      .set("Authorization", `Bearer ${token2}`);
    expect(check1.body.account.balance).toBe("100.00");
    expect(check2.body.account.balance).toBe("50.00");
  });

  it("rejects zero, negative, >2 decimal amounts, and self-transfers", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Account A",
      account_type: "SAVINGS",
      initial_balance: "500.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Account B",
      account_type: "SAVINGS",
      initial_balance: "500.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;

    const zeroRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({ from_account_id: acc1.id, to_account_id: acc2.id, amount: "0" });
    expect(zeroRes.status).toBe(400);

    const negRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "-25.00",
      });
    expect(negRes.status).toBe(400);

    const precRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "12.345",
      });
    expect(precRes.status).toBe(400);

    const selfRes = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc1.id,
        amount: "50.00",
      });
    expect(selfRes.status).toBe(400);
  });

  it("handles idempotent retries with the same Idempotency-Key and rejects payload mismatch", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Retry Sender",
      account_type: "SAVINGS",
      initial_balance: "500.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Retry Receiver",
      account_type: "CURRENT",
      initial_balance: "100.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;

    const key = "idem-key-12345";
    const first = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", key)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "150.00",
        description: "Idempotent payment",
      });

    expect(first.status).toBe(201);
    expect(first.body.idempotent).toBe(false);

    const retry = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", key)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "150.00",
        description: "Idempotent payment",
      });

    expect(retry.status).toBe(200);
    expect(retry.body.idempotent).toBe(true);
    expect(retry.body.transaction.reference_id).toBe(
      first.body.transaction.reference_id
    );

    const senderAfter = await request(app)
      .get(`/api/accounts/${acc1.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(senderAfter.body.account.balance).toBe("350.00");

    const mismatch = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .set("Idempotency-Key", key)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "200.00",
      });
    expect(mismatch.status).toBe(409);
  });

  it("prevents race-condition overdrafts under concurrent transfer requests", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Concurrent Sender",
      account_type: "SAVINGS",
      initial_balance: "100.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Concurrent Receiver",
      account_type: "CURRENT",
      initial_balance: "0.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;
    const token2 = acc2Res.body.token as string;

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        request(app)
          .post("/api/transfers")
          .set("Authorization", `Bearer ${token1}`)
          .send({
            from_account_id: acc1.id,
            to_account_id: acc2.id,
            amount: "40.00",
            description: `Concurrent #${idx + 1}`,
          })
      )
    );

    const successes = results.filter((r) => r.status === 201);
    const rejections = results.filter((r) => r.status === 422);

    expect(successes).toHaveLength(2);
    expect(rejections).toHaveLength(3);

    const final1 = await request(app)
      .get(`/api/accounts/${acc1.id}`)
      .set("Authorization", `Bearer ${token1}`);
    const final2 = await request(app)
      .get(`/api/accounts/${acc2.id}`)
      .set("Authorization", `Bearer ${token2}`);
    expect(final1.body.account.balance).toBe("20.00");
    expect(final2.body.account.balance).toBe("80.00");
  });

  it("protects admin routes, authenticates admin, and supports treasury deposits & account freezing", async () => {
    const acc1Res = await request(app).post("/api/accounts").send({
      holder_name: "Admin Check",
      account_type: "SAVINGS",
      email: "check@meridianbank.com",
      initial_balance: "2500.00",
    });
    const acc2Res = await request(app).post("/api/accounts").send({
      holder_name: "Counterparty",
      account_type: "CURRENT",
      initial_balance: "100.00",
    });

    const acc1 = acc1Res.body.account;
    const token1 = acc1Res.body.token as string;
    const acc2 = acc2Res.body.account;

    // Customer lookup login issues token
    const custLogin = await request(app)
      .post("/api/auth/login")
      .send({ identifier: acc1.account_number });
    expect(custLogin.status).toBe(200);
    expect(custLogin.body.account.id).toBe(acc1.id);
    expect(custLogin.body.token).toBeTruthy();

    // Customer token cannot access admin endpoints (403)
    const custAdminRes = await request(app)
      .get("/api/admin/summary")
      .set("Authorization", `Bearer ${token1}`);
    expect(custAdminRes.status).toBe(403);

    // Unauthenticated admin request fails (401)
    const unauthRes = await request(app).get("/api/admin/summary");
    expect(unauthRes.status).toBe(401);

    // Valid admin login succeeds
    const adminToken = await loginAsAdmin();

    // Treasury deposit
    const depRes = await request(app)
      .post("/api/admin/deposits")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        to_account_id: acc1.id,
        amount: "500.00",
        description: "Treasury adjustment",
      });
    expect(depRes.status).toBe(201);
    expect(depRes.body.account.balance).toBe("3000.00");

    // Freeze account blocks outgoing transfer
    const freezeRes = await request(app)
      .patch(`/api/admin/accounts/${acc1.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "FROZEN" });
    expect(freezeRes.status).toBe(200);
    expect(freezeRes.body.account.status).toBe("FROZEN");

    const blockedTx = await request(app)
      .post("/api/transfers")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        from_account_id: acc1.id,
        to_account_id: acc2.id,
        amount: "100.00",
      });
    expect(blockedTx.status).toBe(400);
    expect(blockedTx.body.error).toMatch(/frozen/i);

    const summaryRes = await request(app)
      .get("/api/admin/summary")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.system.negative_balance_violations).toBe(0);
    expect(summaryRes.body.accounts.total_accounts).toBe(2);
    expect(summaryRes.body.accounts.total_balance).toBe("3100.00");
  });
});
