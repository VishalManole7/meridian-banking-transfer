import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  Lock,
  Mail,
  Search,
} from "lucide-react";
import { fetchAccountTransactions } from "../api/client";
import { TransactionTable } from "../components/TransactionTable";
import type { Account, Transaction, TransactionFilter } from "../types";
import { formatCurrency, sumDecimalStrings } from "../utils/money";

interface AccountDetailPageProps {
  accountId: number;
  activeCustomer: Account;
  customerToken: string;
  highlightedTxId: number | null;
  refreshTrigger: number;
  onNavigate: (to: string) => void;
}

export const AccountDetailPage: React.FC<AccountDetailPageProps> = ({
  accountId,
  activeCustomer,
  customerToken,
  highlightedTxId,
  refreshTrigger,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<TransactionFilter>("all");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  const isOwnAccount = activeCustomer.id === accountId;

  useEffect(() => {
    if (!isOwnAccount) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchAccountTransactions(accountId, filter, customerToken)
      .then((list) => {
        if (!cancelled) setTransactions(list);
      })
      .catch(() => {
        if (!cancelled) setTransactions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accountId, filter, refreshTrigger, isOwnAccount, customerToken]);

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

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (tx) =>
        tx.reference_id.toLowerCase().includes(q) ||
        (tx.from_holder_name ?? "").toLowerCase().includes(q) ||
        tx.to_holder_name.toLowerCase().includes(q) ||
        (tx.description ?? "").toLowerCase().includes(q)
    );
  }, [transactions, search]);

  if (!isOwnAccount) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Account
        </button>
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-10 text-center">
          <Lock className="mx-auto h-6 w-6 text-[#0F2942]" />
          <p className="mt-3 text-sm font-bold text-[#0F172A]">
            Account Access Restricted
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            You do not have access to this account.
          </p>
        </div>
      </div>
    );
  }

  const copyAccNumber = async () => {
    try {
      await navigator.clipboard.writeText(activeCustomer.account_number);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const isFrozen = activeCustomer.status === "FROZEN";

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigate("/accounts")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] transition hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Account
        </button>
      </div>

      <section className="flex flex-col justify-between gap-6 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-[#E2E8F0] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F2942]">
              {activeCustomer.account_type}
            </span>
            {isFrozen && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <Lock className="h-3 w-3" />
                FROZEN
              </span>
            )}
            <button
              type="button"
              onClick={copyAccNumber}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-2.5 py-0.5 font-mono text-xs text-[#334155] hover:border-[#0F2942]/40"
            >
              {activeCustomer.account_number}
              {copied ? (
                <Check className="h-3 w-3 text-[#0F766E]" />
              ) : (
                <Copy className="h-3 w-3 text-[#94A3B8]" />
              )}
            </button>
            {activeCustomer.email && (
              <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                <Mail className="h-3.5 w-3.5" />
                {activeCustomer.email}
              </span>
            )}
          </div>
          <h1 className="mt-2.5 text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            {activeCustomer.holder_name}
          </h1>
        </div>

        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="sm:text-right">
            <p className="font-mono text-2xl font-bold tabular-nums text-[#0F2942] sm:text-3xl">
              {formatCurrency(activeCustomer.balance)}
            </p>
            <p className="text-xs font-medium text-[#64748B]">
              Available Balance
            </p>
          </div>
          <button
            type="button"
            disabled={isFrozen}
            onClick={() => onNavigate("/transfer")}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0A1D30] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {isFrozen ? "Account Frozen" : "Send Money"}
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#64748B]">
                Total Credits
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-[#0F766E]">
                +{formatCurrency(totalCredits)}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <ArrowUpRight className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#64748B]">
                Total Debits
              </p>
              <p className="font-mono text-lg font-bold tabular-nums text-rose-700">
                -{formatCurrency(totalDebits)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E4E7EC] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            {(["all", "sent", "received"] as TransactionFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                  filter === tab
                    ? "bg-[#0F2942] text-white"
                    : "border border-[#E4E7EC] bg-[#F8F9FB] text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter statement by ref or note..."
              className="w-full rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
            />
          </div>
        </div>

        <TransactionTable
          transactions={filteredTx}
          highlightedTxId={highlightedTxId}
          loading={loading}
          emptyMessage={`No ${filter === "all" ? "" : filter + " "}transactions found for ${activeCustomer.holder_name}.`}
          onSelectAccount={(id) => {
            if (id !== activeCustomer.id) {
              onNavigate(`/transfer?to=${id}`);
            }
          }}
        />
      </section>
    </div>
  );
};
