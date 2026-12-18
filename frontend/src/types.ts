export type AccountType = "SAVINGS" | "CURRENT";
export type AccountStatus = "ACTIVE" | "FROZEN";

export interface Account {
  id: number;
  account_number: string;
  holder_name: string;
  email: string | null;
  account_type: AccountType;
  status: AccountStatus;
  balance: string;
  created_at: string;
}

export interface Recipient {
  id: number;
  account_number: string;
  holder_name: string;
  account_type: AccountType;
  status: AccountStatus;
}

export type TransactionStatus = "COMPLETED" | "FAILED";
export type TransactionDirection = "DEBIT" | "CREDIT" | "TRANSFER";
export type TransactionFilter = "all" | "sent" | "received";

export interface Transaction {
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

export interface CreateAccountPayload {
  holder_name: string;
  account_type: AccountType;
  email?: string;
  initial_balance: string;
}

export interface CustomerAuthResponse {
  account: Account;
  token: string;
}

export interface TransferPayload {
  from_account_id: number;
  to_account_id: number;
  amount: string;
  description?: string;
}

export interface TransferResponse {
  transaction: Transaction;
  from_account: Account;
  to_account: Account;
  idempotent: boolean;
}

export interface AdminProfile {
  email: string;
  name: string;
  role: string;
}

export interface AdminLoginResponse {
  token: string;
  admin: AdminProfile;
}

export interface AdminSummary {
  system: {
    status: string;
    response_ms: number;
    negative_balance_violations: number;
  };
  accounts: {
    total_accounts: number;
    active_count: number;
    frozen_count: number;
    savings_count: number;
    current_count: number;
    total_balance: string;
  };
  transactions: {
    total_transactions: number;
    completed_count: number;
    failed_count: number;
    idempotent_count: number;
    total_volume: string;
  };
}
