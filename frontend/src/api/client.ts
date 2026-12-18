import type {
  Account,
  AccountStatus,
  AdminLoginResponse,
  AdminProfile,
  AdminSummary,
  CreateAccountPayload,
  CustomerAuthResponse,
  Recipient,
  Transaction,
  TransactionFilter,
  TransferPayload,
  TransferResponse,
} from "../types";

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data?.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export async function fetchRecipients(): Promise<Recipient[]> {
  const data = await requestJson<{ recipients: Recipient[] }>(
    "/api/recipients"
  );
  return data.recipients;
}

export async function createAccount(
  payload: CreateAccountPayload
): Promise<CustomerAuthResponse> {
  return requestJson<CustomerAuthResponse>("/api/accounts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function customerSignIn(
  identifier: string
): Promise<CustomerAuthResponse> {
  return requestJson<CustomerAuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier }),
  });
}

export async function fetchCustomerSession(token: string): Promise<Account> {
  const data = await requestJson<{ account: Account }>("/api/auth/session", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.account;
}

export async function fetchAccountTransactions(
  accountId: number,
  filter: TransactionFilter = "all",
  token: string
): Promise<Transaction[]> {
  const data = await requestJson<{ transactions: Transaction[] }>(
    `/api/accounts/${accountId}/transactions?filter=${encodeURIComponent(filter)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.transactions;
}

export async function fetchAllTransactions(
  token: string
): Promise<Transaction[]> {
  const data = await requestJson<{ transactions: Transaction[] }>(
    "/api/transactions",
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.transactions;
}

export async function executeTransfer(
  payload: TransferPayload,
  idempotencyKey: string,
  token: string
): Promise<TransferResponse> {
  return requestJson<TransferResponse>("/api/transfers", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
}

// Admin API
export async function adminLogin(
  email: string,
  password: string
): Promise<AdminLoginResponse> {
  return requestJson<AdminLoginResponse>("/api/admin/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchAdminSession(token: string): Promise<AdminProfile> {
  const data = await requestJson<{ admin: AdminProfile }>(
    "/api/admin/session",
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.admin;
}

export async function fetchAdminAccounts(
  adminToken: string
): Promise<Account[]> {
  const data = await requestJson<{ accounts: Account[] }>("/api/accounts", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  return data.accounts;
}

export async function fetchAdminSummary(
  adminToken: string
): Promise<AdminSummary> {
  return requestJson<AdminSummary>("/api/admin/summary", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
}

export async function updateAdminAccountStatus(
  adminToken: string,
  accountId: number,
  status: AccountStatus
): Promise<Account> {
  const data = await requestJson<{ account: Account }>(
    `/api/admin/accounts/${accountId}/status`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status }),
    }
  );
  return data.account;
}

export async function issueAdminDeposit(
  adminToken: string,
  payload: { to_account_id: number; amount: string; description?: string }
): Promise<{ account: Account; transaction: Transaction }> {
  return requestJson<{ account: Account; transaction: Transaction }>(
    "/api/admin/deposits",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify(payload),
    }
  );
}
