import React, { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { TransactionTable } from "../components/TransactionTable";
import type { Account, Transaction, TransactionFilter } from "../types";
import { formatCurrency, sumDecimalStrings } from "../utils/money";

interface TransactionsPageProps {
  activeCustomer: Account;
  transactions: Transaction[];
  globalSearch: string;
  highlightedTxId: number | null;
  loading: boolean;
  onNavigate: (to: string) => void;
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  activeCustomer,
  transactions,
  globalSearch,
  highlightedTxId,
  loading,
  onNavigate,
}) => {
  const [directionFilter, setDirectionFilter] =
    useState<TransactionFilter>("all");
  const [localSearch, setLocalSearch] = useState("");

  const effectiveSearch = localSearch || globalSearch;

  const filtered = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (directionFilter === "sent" && tx.direction !== "DEBIT") {
        return false;
      }
      if (directionFilter === "received" && tx.direction !== "CREDIT") {
        return false;
      }
      if (!q) return true;
      return (
        tx.reference_id.toLowerCase().includes(q) ||
        (tx.from_holder_name ?? "").toLowerCase().includes(q) ||
        (tx.from_account_number ?? "").toLowerCase().includes(q) ||
        tx.to_holder_name.toLowerCase().includes(q) ||
        tx.to_account_number.toLowerCase().includes(q) ||
        (tx.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [transactions, directionFilter, effectiveSearch]);

  const totalVolume = useMemo(
    () => sumDecimalStrings(filtered.map((t) => t.amount)),
    [filtered]
  );

  const handleExportCsv = () => {
    const header = [
      "Reference ID",
      "Direction",
      "Timestamp",
      "From Account",
      "To Account",
      "Amount",
      "Status",
      "Description",
    ];
    const rows = filtered.map((tx) => [
      tx.reference_id,
      tx.direction,
      tx.created_at,
      tx.from_account_number
        ? `${tx.from_holder_name} (${tx.from_account_number})`
        : "Treasury Deposit",
      `${tx.to_holder_name} (${tx.to_account_number})`,
      tx.amount,
      tx.status,
      (tx.description ?? "").replace(/"/g, '""'),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${cell}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meridian-${activeCustomer.account_number}-statement.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Statement.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            {activeCustomer.holder_name} · {activeCustomer.account_number}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-2xl font-bold tabular-nums text-[#0F2942] sm:text-3xl">
            {formatCurrency(totalVolume)}
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            Statement Volume · {filtered.length} Entries
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          {(["all", "sent", "received"] as TransactionFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDirectionFilter(tab)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                directionFilter === tab
                  ? "bg-[#0F2942] text-white"
                  : "border border-[#E4E7EC] bg-white text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search ref, payee, note..."
              className="w-56 rounded-lg border border-[#E4E7EC] bg-white py-2 pl-8 pr-3 text-xs text-[#0F172A] outline-none transition focus:border-[#0F2942]"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <TransactionTable
          transactions={filtered}
          highlightedTxId={highlightedTxId}
          loading={loading}
          emptyMessage="No transactions match this filter on your account."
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
