import React, { useMemo } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Lock,
  Plus,
  UserCheck,
} from "lucide-react";
import { AccountCard } from "../components/AccountCard";
import { TransactionTable } from "../components/TransactionTable";
import type { Account, Recipient, Transaction } from "../types";
import { formatCurrency, sumDecimalStrings } from "../utils/money";

interface OverviewPageProps {
  account: Account;
  recipients: Recipient[];
  transactions: Transaction[];
  highlightedTxId: number | null;
  onNavigate: (to: string) => void;
  onOpenCreateAccount: () => void;
  onOpenCustomerAuth: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  account,
  recipients,
  transactions,
  highlightedTxId,
  onNavigate,
  onOpenCreateAccount,
  onOpenCustomerAuth,
}) => {
  const totalCredits = useMemo(
    () =>
      sumDecimalStrings(
        transactions
          .filter((t) => t.direction === "CREDIT")
          .map((t) => t.amount)
      ),
    [transactions]
  );

  const totalDebits = useMemo(
    () =>
      sumDecimalStrings(
        transactions
          .filter((t) => t.direction === "DEBIT")
          .map((t) => t.amount)
      ),
    [transactions]
  );

  const recentTransactions = useMemo(
    () => transactions.slice(0, 6),
    [transactions]
  );

  const otherRecipients = useMemo(
    () => recipients.filter((r) => r.id !== account.id).slice(0, 4),
    [recipients, account.id]
  );

  const firstName = account.holder_name.split(" ")[0];
  const isFrozen = account.status === "FROZEN";

  return (
    <div className="space-y-10">
      {/* Editorial Header */}
      <section className="flex flex-col justify-between gap-6 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
              <UserCheck className="h-3 w-3" />
              {account.account_number} · {account.account_type}
            </span>
            {isFrozen && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                <Lock className="h-3 w-3" />
                Account Frozen
              </span>
            )}
          </div>
          <h1 className="mt-2.5 text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Account overview and recent activity
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-2xl font-bold tabular-nums text-[#0F2942] sm:text-3xl">
            {formatCurrency(account.balance)}
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            Available Balance
          </p>
        </div>
      </section>

      {/* Primary Account Card + Inflow/Outflow + Actions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <AccountCard
            account={account}
            index={0}
            onInspect={() => onNavigate(`/accounts/${account.id}`)}
            onQuickSend={() => onNavigate("/transfer")}
          />
        </div>

        <div className="flex flex-col justify-between gap-4 lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                  <ArrowDownLeft className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Total Received
                  </p>
                  <p className="font-mono text-xl font-bold tabular-nums text-[#0F766E]">
                    +{formatCurrency(totalCredits)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                  <ArrowUpRight className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Total Sent
                  </p>
                  <p className="font-mono text-xl font-bold tabular-nums text-rose-700">
                    -{formatCurrency(totalDebits)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Send Recipients (names & account numbers only, no balances) */}
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Quick Send
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenCustomerAuth}
                  className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F2942]/40"
                >
                  Switch Account
                </button>
                <button
                  type="button"
                  onClick={onOpenCreateAccount}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0F2942]/40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Account
                </button>
                <button
                  type="button"
                  disabled={isFrozen}
                  onClick={() => onNavigate("/transfer")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0A1D30] disabled:opacity-40"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Send Money
                </button>
              </div>
            </div>

            {otherRecipients.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {otherRecipients.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    disabled={isFrozen}
                    onClick={() => onNavigate(`/transfer?to=${rec.id}`)}
                    className="flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-2.5 text-left transition hover:border-[#0F2942]/50 hover:bg-white disabled:opacity-40"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A]">
                        {rec.holder_name}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {rec.account_number} · {rec.account_type}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#1D4ED8]">
                      Pay →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Account Statement Preview */}
      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] px-6 py-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Recent Activity
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/transactions")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40"
          >
            Full Statement ({transactions.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <TransactionTable
          transactions={recentTransactions}
          highlightedTxId={highlightedTxId}
          emptyMessage="No transactions recorded on your account yet."
          onSelectAccount={(id) => {
            if (id === account.id) {
              onNavigate(`/accounts/${account.id}`);
            } else {
              onNavigate(`/transfer?to=${id}`);
            }
          }}
        />
      </section>
    </div>
  );
};
