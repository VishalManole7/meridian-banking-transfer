import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import {
  adminLogin,
  ApiError,
  fetchAdminAccounts,
  fetchAdminSummary,
  fetchAllTransactions,
  issueAdminDeposit,
  updateAdminAccountStatus,
} from "../api/client";
import { TransactionTable } from "../components/TransactionTable";
import type {
  Account,
  AccountStatus,
  AdminProfile,
  AdminSummary,
  Transaction,
} from "../types";
import { formatCurrency, validateDecimalInput } from "../utils/money";

interface AdminPageProps {
  adminToken: string | null;
  adminProfile: AdminProfile | null;
  refreshTrigger: number;
  onAdminAuthenticated: (token: string, profile: AdminProfile) => void;
  onAdminSignOut: () => void;
  onRefreshAll: () => Promise<void>;
  onOpenCreateAccount: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  adminToken,
  adminProfile,
  refreshTrigger,
  onAdminAuthenticated,
  onAdminSignOut,
  onRefreshAll,
  onOpenCreateAccount,
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [depositAccountId, setDepositAccountId] = useState<string>("");
  const [depositAmount, setDepositAmount] = useState<string>("5000.00");
  const [depositNote, setDepositNote] = useState<string>(
    "Treasury liquidity top-up"
  );
  const [depositing, setDepositing] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  useEffect(() => {
    if (accounts.length > 0 && !depositAccountId) {
      setDepositAccountId(String(accounts[0].id));
    }
  }, [accounts, depositAccountId]);

  const loadAdminData = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const [summaryData, allAccs, allTxs] = await Promise.all([
        fetchAdminSummary(adminToken),
        fetchAdminAccounts(adminToken),
        fetchAllTransactions(adminToken),
      ]);
      setSummary(summaryData);
      setAccounts(allAccs);
      setTransactions(allTxs);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onAdminSignOut();
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, onAdminSignOut]);

  useEffect(() => {
    if (adminToken) {
      loadAdminData();
    }
  }, [adminToken, loadAdminData, refreshTrigger]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await adminLogin(email.trim(), password);
      setPassword("");
      onAdminAuthenticated(res.token, res.admin);
    } catch (err) {
      setLoginError(
        err instanceof ApiError
          ? err.message
          : "Unable to verify administrator credentials."
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleFillDemoAdmin = () => {
    setEmail("admin@meridianbank.com");
    setPassword("Meridian@2026");
    setLoginError(null);
  };

  const handleToggleAccountStatus = async (
    account: Account,
    nextStatus: AccountStatus
  ) => {
    if (!adminToken) return;
    setActionError(null);
    setStatusMessage(null);
    setTogglingId(account.id);
    try {
      await updateAdminAccountStatus(adminToken, account.id, nextStatus);
      await Promise.all([loadAdminData(), onRefreshAll()]);
      setStatusMessage(
        `${account.holder_name} (${account.account_number}) is now ${nextStatus}.`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Status update failed."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleIssueDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setStatusMessage(null);

    const amtErr = validateDecimalInput(depositAmount, { allowZero: false });
    if (amtErr) {
      setActionError(amtErr);
      return;
    }

    setDepositing(true);
    try {
      const result = await issueAdminDeposit(adminToken, {
        to_account_id: Number(depositAccountId),
        amount: depositAmount.trim(),
        description: depositNote.trim() || undefined,
      });
      await Promise.all([loadAdminData(), onRefreshAll()]);
      setStatusMessage(
        `Credited ${formatCurrency(result.transaction.amount)} to ${result.account.holder_name} (${result.account.account_number}).`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Treasury deposit failed."
      );
    } finally {
      setDepositing(false);
    }
  };

  if (!adminToken || !adminProfile) {
    return (
      <div className="mx-auto max-w-md py-6 sm:py-10">
        <div className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white shadow-sm">
          <div className="border-b border-[#E4E7EC] bg-[#0F2942] px-6 py-6 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
                <KeyRound className="h-4 w-4 text-sky-200" />
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">
                  Restricted Operations
                </span>
                <h1 className="text-lg font-bold tracking-tight">
                  Administrator Sign In
                </h1>
              </div>
            </div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4 p-6">
            {loginError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {loginError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-xs font-semibold text-[#334155]"
              >
                Administrator Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@meridianbank.com"
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold text-[#334155]"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-xl bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0A1D30] disabled:opacity-60"
            >
              {loggingIn ? "Verifying..." : "Sign In to Admin Console"}
            </button>

            <div className="rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-[#0F172A]">
                    Admin Credentials
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B]">
                    admin@meridianbank.com / Meridian@2026
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleFillDemoAdmin}
                  className="shrink-0 rounded-lg border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F2942] hover:border-[#0F2942]"
                >
                  Auto-fill
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const violations = summary?.system.negative_balance_violations ?? 0;

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              {adminProfile.role}
            </span>
            <span className="text-xs text-[#64748B]">{adminProfile.email}</span>
          </div>
          <h1 className="mt-2.5 text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Treasury operations.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Reserves, account status, and settlement ledger
          </p>
        </div>

        <div className="flex flex-col items-start gap-2.5 sm:items-end">
          <div className="sm:text-right">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#0F766E] sm:text-3xl">
              {violations === 0 ? "Balanced" : `${violations} Alerts`}
            </p>
            <p className="text-xs font-medium text-[#64748B]">
              Reserve Integrity Status
            </p>
          </div>
          <button
            type="button"
            onClick={onAdminSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out Admin
          </button>
        </div>
      </section>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-[#0F766E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {actionError}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Total Reserves
          </p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F2942]">
            {summary ? formatCurrency(summary.accounts.total_balance) : "—"}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {summary
              ? `${summary.accounts.savings_count} Savings · ${summary.accounts.current_count} Current`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Account Custody
          </p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F172A]">
            {summary ? summary.accounts.active_count : "—"} Active
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {summary ? `${summary.accounts.frozen_count} Frozen` : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Settled Volume
          </p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#0F172A]">
            {summary ? formatCurrency(summary.transactions.total_volume) : "—"}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {summary
              ? `${summary.transactions.completed_count} settled transfers`
              : "—"}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Service Health
            </p>
            <Activity className="h-4 w-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 font-mono text-xl font-bold text-[#0F766E]">
            Operational
          </p>
          <p className="mt-1 font-mono text-xs text-[#64748B]">
            {summary ? `Response: ${summary.system.response_ms}ms` : "—"}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleIssueDeposit}
          className="rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-8"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Issue Treasury Deposit
            </h2>
            <PlusCircle className="h-5 w-5 text-[#0F2942]" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="deposit-account"
                className="mb-1 block text-xs font-medium text-[#334155]"
              >
                Target Account
              </label>
              <select
                id="deposit-account"
                value={depositAccountId}
                onChange={(e) => setDepositAccountId(e.target.value)}
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-2.5 text-xs font-medium text-[#0F172A] outline-none focus:border-[#0F2942]"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.holder_name} ({acc.account_number})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="deposit-amount"
                className="mb-1 block text-xs font-medium text-[#334155]"
              >
                Amount (₹)
              </label>
              <input
                id="deposit-amount"
                type="text"
                inputMode="decimal"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-2.5 font-mono text-xs font-semibold tabular-nums text-[#0F172A] outline-none focus:border-[#0F2942]"
              />
            </div>

            <div>
              <label
                htmlFor="deposit-note"
                className="mb-1 block text-xs font-medium text-[#334155]"
              >
                Reference Memo
              </label>
              <input
                id="deposit-note"
                type="text"
                value={depositNote}
                onChange={(e) => setDepositNote(e.target.value)}
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-2.5 text-xs text-[#0F172A] outline-none focus:border-[#0F2942]"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={depositing || accounts.length === 0}
              className="rounded-xl bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0A1D30] disabled:opacity-50"
            >
              {depositing ? "Crediting..." : "Credit Account"}
            </button>
          </div>
        </form>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Quick Administration
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Provision accounts or sync reserve figures
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={onOpenCreateAccount}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0A1D30]"
            >
              <Plus className="h-3.5 w-3.5" />
              Open Customer Account
            </button>
            <button
              type="button"
              onClick={loadAdminData}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh Telemetry
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <div className="border-b border-[#E4E7EC] px-6 py-4">
          <h2 className="text-sm font-bold text-[#0F172A]">
            Accounts
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F8F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="py-3 pl-6 pr-3">Account</th>
                <th className="px-3 py-3">Holder & Email</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Balance</th>
                <th className="py-3 pl-3 pr-6 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {accounts.map((acc) => {
                const isFrozen = acc.status === "FROZEN";
                return (
                  <tr key={acc.id} className="hover:bg-[#F8F9FB]">
                    <td className="whitespace-nowrap py-3.5 pl-6 pr-3 font-mono text-xs font-semibold text-[#0F172A]">
                      {acc.account_number}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="text-xs font-semibold text-[#0F172A]">
                        {acc.holder_name}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {acc.email ?? "No email on file"}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#334155]">
                        {acc.account_type}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          isFrozen
                            ? "bg-amber-50 text-amber-800"
                            : "bg-teal-50 text-[#0F766E]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isFrozen ? "bg-amber-500" : "bg-[#0F766E]"
                          }`}
                        />
                        {acc.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                      {formatCurrency(acc.balance)}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        disabled={togglingId === acc.id}
                        onClick={() =>
                          handleToggleAccountStatus(
                            acc,
                            isFrozen ? "ACTIVE" : "FROZEN"
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          isFrozen
                            ? "bg-[#0F766E] text-white hover:bg-[#0D625B]"
                            : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                        }`}
                      >
                        {isFrozen ? (
                          <>
                            <Unlock className="h-3 w-3" />
                            Activate
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" />
                            Freeze
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <div className="border-b border-[#E4E7EC] px-6 py-4">
          <h2 className="text-sm font-bold text-[#0F172A]">
            Settlement Ledger
          </h2>
        </div>

        <TransactionTable
          transactions={transactions}
          loading={loading}
          showReferenceFull={true}
        />
      </section>
    </div>
  );
};
