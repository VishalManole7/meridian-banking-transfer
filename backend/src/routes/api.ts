import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { Database } from "../db/types.js";
import { ForbiddenError, UnauthorizedError, ValidationError } from "../errors.js";
import {
  createAccount,
  findAccountByIdentifier,
  getAccountById,
  listAccounts,
  listRecipients,
} from "../services/accountService.js";
import {
  authenticateAdmin,
  issueCustomerToken,
  requireAdmin,
  requireAuth,
  verifyToken,
} from "../services/authService.js";
import {
  issueTreasuryDeposit,
  updateAccountStatus,
} from "../services/adminService.js";
import {
  listAccountTransactions,
  listAllTransactions,
  type TransactionFilter,
} from "../services/transactionService.js";
import { executeTransfer } from "../services/transferService.js";

const createAccountSchema = z.object({
  holder_name: z
    .string({ required_error: "Account holder name is required" })
    .trim()
    .min(2, "Holder name must be at least 2 characters")
    .max(120, "Holder name must be at most 120 characters"),
  account_type: z.enum(["SAVINGS", "CURRENT"], {
    errorMap: () => ({ message: "account_type must be SAVINGS or CURRENT" }),
  }),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address")
    .max(160)
    .optional()
    .or(z.literal(""))
    .nullable(),
  initial_balance: z.union([z.string(), z.number()], {
    required_error: "initial_balance is required",
  }),
});

const transferSchema = z.object({
  from_account_id: z.coerce
    .number()
    .int("from_account_id must be a positive integer")
    .positive("from_account_id must be a positive integer"),
  to_account_id: z.coerce
    .number()
    .int("to_account_id must be a positive integer")
    .positive("to_account_id must be a positive integer"),
  amount: z.union([z.string(), z.number()], {
    required_error: "amount is required",
  }),
  description: z
    .string()
    .trim()
    .max(255, "Description must be at most 255 characters")
    .optional()
    .nullable(),
});

const customerLoginSchema = z.object({
  identifier: z
    .string({ required_error: "Email or account number is required" })
    .trim()
    .min(2, "Enter a valid email or account number"),
});

const adminLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid administrator email"),
  password: z.string().min(1, "Password is required"),
});

const updateStatusSchema = z.object({
  status: z.enum(["ACTIVE", "FROZEN"]),
});

const adminDepositSchema = z.object({
  to_account_id: z.coerce.number().int().positive(),
  amount: z.union([z.string(), z.number()]),
  description: z.string().trim().max(255).optional().nullable(),
});

function parsePositiveId(raw: string | string[] | undefined): number {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || !/^\d+$/.test(val)) {
    throw new ValidationError("Account ID must be a positive integer");
  }
  const num = Number(val);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new ValidationError("Account ID must be a positive integer");
  }
  return num;
}

function assertAccountAccess(req: Request, targetAccountId: number): void {
  if (req.auth?.role === "ADMIN") return;
  if (
    req.auth?.role === "CUSTOMER" &&
    req.auth.customer.accountId === targetAccountId
  ) {
    return;
  }
  throw new ForbiddenError("You can only access your own signed-in account");
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function createApiRouter(db: Database): Router {
  const router = Router();

  router.get(
    "/health",
    asyncHandler(async (_req, res) => {
      await db.query("SELECT 1");
      res.status(200).json({ status: "ok" });
    })
  );

  // Public recipient directory (no balances or emails exposed)
  router.get(
    "/recipients",
    asyncHandler(async (_req, res) => {
      const recipients = await listRecipients(db);
      res.status(200).json({ recipients });
    })
  );

  // Customer Sign-In & Session
  router.post(
    "/auth/login",
    asyncHandler(async (req, res) => {
      const parsed = customerLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.errors.map((e) => e.message).join("; ")
        );
      }
      const account = await findAccountByIdentifier(db, parsed.data.identifier);
      const token = issueCustomerToken(account.id, account.account_number);
      res.status(200).json({ account, token });
    })
  );

  router.get(
    "/auth/session",
    requireAuth,
    asyncHandler(async (req, res) => {
      if (req.auth?.role !== "CUSTOMER") {
        throw new UnauthorizedError("Customer session required");
      }
      const account = await getAccountById(db, req.auth.customer.accountId);
      res.status(200).json({ account });
    })
  );

  // Open new customer account (returns account + customer session token)
  router.post(
    "/accounts",
    asyncHandler(async (req, res) => {
      const parsed = createAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join("; ");
        throw new ValidationError(message);
      }

      const account = await createAccount(db, {
        holder_name: parsed.data.holder_name,
        account_type: parsed.data.account_type,
        email: parsed.data.email ?? null,
        initial_balance: parsed.data.initial_balance,
      });

      const token = issueCustomerToken(account.id, account.account_number);
      res.status(201).json({ account, token });
    })
  );

  // Admin-only full account list (or customer accessing their own via /:id)
  router.get(
    "/accounts",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const accounts = await listAccounts(db);
      res.status(200).json({ accounts });
    })
  );

  router.get(
    "/accounts/:id",
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = parsePositiveId(req.params.id);
      assertAccountAccess(req, id);
      const account = await getAccountById(db, id);
      res.status(200).json({ account });
    })
  );

  router.get(
    "/accounts/:id/transactions",
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = parsePositiveId(req.params.id);
      assertAccountAccess(req, id);
      const rawFilter = String(req.query.filter ?? "all").toLowerCase();
      if (!["all", "sent", "received"].includes(rawFilter)) {
        throw new ValidationError("filter must be one of: all, sent, received");
      }
      const transactions = await listAccountTransactions(
        db,
        id,
        rawFilter as TransactionFilter
      );
      res.status(200).json({ transactions });
    })
  );

  router.get(
    "/transactions",
    requireAuth,
    asyncHandler(async (req, res) => {
      if (req.auth?.role === "CUSTOMER") {
        const transactions = await listAccountTransactions(
          db,
          req.auth.customer.accountId,
          "all"
        );
        res.status(200).json({ transactions });
        return;
      }
      const rawLimit = req.query.limit ? Number(req.query.limit) : 100;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
      const transactions = await listAllTransactions(db, limit);
      res.status(200).json({ transactions });
    })
  );

  router.post(
    "/transfers",
    requireAuth,
    asyncHandler(async (req, res) => {
      const parsed = transferSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join("; ");
        throw new ValidationError(message);
      }

      if (
        req.auth?.role === "CUSTOMER" &&
        parsed.data.from_account_id !== req.auth.customer.accountId
      ) {
        throw new ForbiddenError(
          "You can only transfer funds from your own signed-in account"
        );
      }

      const rawIdemKey = req.header("Idempotency-Key");
      if (rawIdemKey && rawIdemKey.trim().length > 128) {
        throw new ValidationError(
          "Idempotency-Key header must be at most 128 characters"
        );
      }

      const result = await executeTransfer(
        db,
        {
          from_account_id: parsed.data.from_account_id,
          to_account_id: parsed.data.to_account_id,
          amount: parsed.data.amount,
          description: parsed.data.description ?? null,
        },
        rawIdemKey
      );

      res.status(result.idempotent ? 200 : 201).json({
        transaction: result.transaction,
        from_account: result.from_account,
        to_account: result.to_account,
        idempotent: result.idempotent,
      });
    })
  );

  // Admin Auth & Operations
  router.post(
    "/admin/login",
    asyncHandler(async (req, res) => {
      const parsed = adminLoginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.errors.map((e) => e.message).join("; ")
        );
      }
      const session = authenticateAdmin(
        parsed.data.email,
        parsed.data.password
      );
      res.status(200).json({
        token: session.token,
        admin: {
          email: session.admin.email,
          name: session.admin.name,
          role: session.admin.title,
        },
      });
    })
  );

  router.get(
    "/admin/session",
    asyncHandler(async (req, res) => {
      const header = req.header("Authorization") ?? "";
      if (!header.startsWith("Bearer ")) {
        res.status(401).json({ error: "Not signed in" });
        return;
      }
      const payload = verifyToken(header.slice("Bearer ".length).trim());
      if (payload.role !== "ADMIN" || !payload.email) {
        res.status(403).json({ error: "Administrator privileges required" });
        return;
      }
      res.status(200).json({
        admin: {
          email: payload.email,
          name: "Treasury Operations",
          role: "Treasury Administrator",
        },
      });
    })
  );

  router.get(
    "/admin/summary",
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const started = Date.now();
      const [accAgg, txAgg, integrityRes] = await Promise.all([
        db.query<{
          total_accounts: number;
          active_count: number;
          frozen_count: number;
          savings_count: number;
          current_count: number;
          total_balance: string;
        }>(
          `SELECT
             COUNT(*)::int AS total_accounts,
             COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_count,
             COUNT(*) FILTER (WHERE status = 'FROZEN')::int AS frozen_count,
             COUNT(*) FILTER (WHERE account_type = 'SAVINGS')::int AS savings_count,
             COUNT(*) FILTER (WHERE account_type = 'CURRENT')::int AS current_count,
             COALESCE(SUM(balance), 0)::numeric(15,2)::text AS total_balance
           FROM accounts`
        ),
        db.query<{
          total_transactions: number;
          completed_count: number;
          failed_count: number;
          idempotent_count: number;
          total_volume: string;
        }>(
          `SELECT
             COUNT(*)::int AS total_transactions,
             COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_count,
             COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count,
             COUNT(*) FILTER (WHERE idempotency_key IS NOT NULL)::int AS idempotent_count,
             COALESCE(SUM(amount), 0)::numeric(15,2)::text AS total_volume
           FROM transactions`
        ),
        db.query<{ negative_balances: number }>(
          `SELECT COUNT(*)::int AS negative_balances FROM accounts WHERE balance < 0`
        ),
      ]);

      const latencyMs = Date.now() - started;
      res.status(200).json({
        system: {
          status: "ok",
          response_ms: latencyMs,
          negative_balance_violations:
            integrityRes.rows[0]?.negative_balances ?? 0,
        },
        accounts: accAgg.rows[0],
        transactions: txAgg.rows[0],
      });
    })
  );

  router.patch(
    "/admin/accounts/:id/status",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = parsePositiveId(req.params.id);
      const parsed = updateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError("status must be ACTIVE or FROZEN");
      }
      const account = await updateAccountStatus(db, id, parsed.data.status);
      res.status(200).json({ account });
    })
  );

  router.post(
    "/admin/deposits",
    requireAdmin,
    asyncHandler(async (req, res) => {
      const parsed = adminDepositSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError(
          parsed.error.errors.map((e) => e.message).join("; ")
        );
      }
      const result = await issueTreasuryDeposit(db, {
        to_account_id: parsed.data.to_account_id,
        amount: parsed.data.amount,
        description: parsed.data.description ?? null,
      });
      res.status(201).json(result);
    })
  );

  return router;
}
