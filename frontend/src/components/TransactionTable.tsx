import React, { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Sparkles,
} from "lucide-react";
import type { Transaction } from "../types";
import { formatCurrency } from "../utils/money";

interface TransactionTableProps {
  transactions: Transaction[];
  highlightedTxId?: number | null;
  loading?: boolean;
  emptyMessage?: string;
  showReferenceFull?: boolean;
  onSelectAccount?: (accountId: number) => void;
}

function formatDatePart(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(d),
    time: new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(d),
  };
}

export const TransactionTable: React.FC<TransactionTableProps> = ({
  transactions,
  highlightedTxId = null,
  loading = false,
  emptyMessage = "No transactions found for this view.",
  showReferenceFull = false,
  onSelectAccount,
}) => {
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  const handleCopyRef = async (refId: string) => {
    try {
      await navigator.clipboard.writeText(refId);
      setCopiedRef(refId);
      setTimeout(() => setCopiedRef(null), 1500);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="space-y-3 p-6">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-12 animate-pulse rounded-xl bg-[#F1F5F9]"
          />
        ))}
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="px-6 py-12 text-center text-sm text-[#64748B]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <thead>
          <tr className="border-b border-[#E4E7EC] bg-[#F8F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            <th className="py-3 pl-5 pr-3">Direction & Reference</th>
            <th className="px-3 py-3">Parties</th>
            <th className="px-3 py-3">Note</th>
            <th className="px-3 py-3">Timestamp</th>
            <th className="px-3 py-3">Status</th>
            <th className="py-3 pl-3 pr-5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1F5F9] text-sm">
          {transactions.map((tx) => {
            const isNew = tx.id === highlightedTxId;
            const isDebit = tx.direction === "DEBIT";
            const isCredit = tx.direction === "CREDIT";
            const { date, time } = formatDatePart(tx.created_at);

            return (
              <tr
                key={tx.id}
                className={`transition ${
                  isNew ? "bg-sky-50/70" : "hover:bg-[#F8F9FB]"
                }`}
              >
                <td className="whitespace-nowrap py-3.5 pl-5 pr-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isDebit
                          ? "bg-rose-50 text-rose-700"
                          : isCredit
                            ? "bg-teal-50 text-[#0F766E]"
                            : "bg-slate-100 text-[#0F2942]"
                      }`}
                    >
                      {isDebit ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : isCredit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            isDebit
                              ? "bg-rose-100/80 text-rose-800"
                              : isCredit
                                ? "bg-teal-100/70 text-[#0F766E]"
                                : "bg-slate-200/70 text-[#0F2942]"
                          }`}
                        >
                          {tx.direction}
                        </span>
                        {isNew && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[#0F2942] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            <Sparkles className="h-2.5 w-2.5" />
                            NEW
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyRef(tx.reference_id)}
                        title={`Copy reference ID: ${tx.reference_id}`}
                        className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#94A3B8] transition hover:text-[#0F172A]"
                      >
                        <span>
                          {showReferenceFull
                            ? tx.reference_id.slice(0, 14)
                            : tx.reference_id.slice(0, 8)}
                        </span>
                        {copiedRef === tx.reference_id ? (
                          <Check className="h-3 w-3 text-[#0F766E]" />
                        ) : (
                          <Copy className="h-2.5 w-2.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </td>

                <td className="px-3 py-3.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {tx.from_account_id !== null && tx.from_holder_name ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAccount?.(tx.from_account_id as number)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-2 py-0.5 font-medium text-[#0F172A] transition hover:border-[#0F2942]/40"
                      >
                        <span>{tx.from_holder_name}</span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {tx.from_account_number}
                        </span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center rounded-lg bg-teal-50 px-2 py-0.5 font-medium text-[#0F766E]">
                        Treasury Deposit
                      </span>
                    )}

                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />

                    <button
                      type="button"
                      onClick={() => onSelectAccount?.(tx.to_account_id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-2 py-0.5 font-medium text-[#0F172A] transition hover:border-[#0F2942]/40"
                    >
                      <span>{tx.to_holder_name}</span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {tx.to_account_number}
                      </span>
                    </button>
                  </div>
                </td>

                <td className="max-w-[200px] truncate px-3 py-3.5 text-xs text-[#475569]">
                  {tx.description ? (
                    <span title={tx.description}>{tx.description}</span>
                  ) : (
                    <span className="text-[#94A3B8]">—</span>
                  )}
                </td>

                <td className="whitespace-nowrap px-3 py-3.5 text-xs">
                  <div className="font-medium text-[#334155]">{date}</div>
                  <div className="font-mono text-[11px] text-[#94A3B8]">
                    {time}
                  </div>
                </td>

                <td className="whitespace-nowrap px-3 py-3.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      tx.status === "COMPLETED"
                        ? "bg-teal-50 text-[#0F766E]"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        tx.status === "COMPLETED"
                          ? "bg-[#0F766E]"
                          : "bg-rose-500"
                      }`}
                    />
                    {tx.status}
                  </span>
                </td>

                <td className="whitespace-nowrap py-3.5 pl-3 pr-5 text-right">
                  <span
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      isDebit
                        ? "text-rose-700"
                        : isCredit
                          ? "text-[#0F766E]"
                          : "text-[#0F172A]"
                    }`}
                  >
                    {isDebit ? "-" : isCredit ? "+" : ""}
                    {formatCurrency(tx.amount)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
