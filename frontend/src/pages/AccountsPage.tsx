import React, { useMemo, useState } from "react";
import { ArrowRight, Plus, Search, Send, UserCheck } from "lucide-react";
import { AccountCard } from "../components/AccountCard";
import type { Account, Recipient } from "../types";
import { formatCurrency, getInitials } from "../utils/money";

interface AccountsPageProps {
  account: Account;
  recipients: Recipient[];
  globalSearch: string;
  onNavigate: (to: string) => void;
  onOpenCreateAccount: () => void;
  onOpenCustomerAuth: () => void;
}

export const AccountsPage: React.FC<AccountsPageProps> = ({
  account,
  recipients,
  globalSearch,
  onNavigate,
  onOpenCreateAccount,
  onOpenCustomerAuth,
}) => {
  const [localSearch, setLocalSearch] = useState("");
  const effectiveSearch = localSearch || globalSearch;

  const otherRecipients = useMemo(() => {
    const q = effectiveSearch.trim().toLowerCase();
    return recipients.filter((r) => {
      if (r.id === account.id) return false;
      if (!q) return true;
      return (
        r.holder_name.toLowerCase().includes(q) ||
        r.account_number.toLowerCase().includes(q) ||
        r.account_type.toLowerCase().includes(q)
      );
    });
  }, [recipients, account.id, effectiveSearch]);

  const isFrozen = account.status === "FROZEN";

  return (
    <div className="space-y-10">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Account & Payees.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Manage your account details and saved recipients
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-2xl font-bold tabular-nums text-[#0F2942] sm:text-3xl">
            {formatCurrency(account.balance)}
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            {account.account_number}
          </p>
        </div>
      </section>

      {/* Signed-in Account Section */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <AccountCard
            account={account}
            index={0}
            onInspect={() => onNavigate(`/accounts/${account.id}`)}
            onQuickSend={() => onNavigate("/transfer")}
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-8">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Account Details
            </span>
            <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
              {account.holder_name}
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              {account.email || "No email address on file"} · Status:{" "}
              <strong className="text-[#0F172A]">{account.status}</strong>
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/accounts/${account.id}`)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2942] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0A1D30]"
            >
              View Full Statement
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenCustomerAuth}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Switch Customer Account
            </button>
            <button
              type="button"
              onClick={onOpenCreateAccount}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4E7EC] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40"
            >
              <Plus className="h-3.5 w-3.5" />
              Open Additional Account
            </button>
          </div>
        </div>
      </section>

      {/* Payee / Recipient Directory (NO balances shown) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Recipients
            </h2>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search payees..."
              className="w-56 rounded-lg border border-[#E4E7EC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0F172A] outline-none transition focus:border-[#0F2942]"
            />
          </div>
        </div>

        {otherRecipients.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-10 text-center text-xs text-[#64748B]">
            No other recipient accounts match your search.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {otherRecipients.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between rounded-2xl border border-[#E4E7EC] bg-white p-4 transition hover:border-[#0F2942]/40"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#0F2942]">
                    {getInitials(rec.holder_name)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      {rec.holder_name}
                    </p>
                    <p className="font-mono text-xs text-[#64748B]">
                      {rec.account_number} · {rec.account_type}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isFrozen || rec.status === "FROZEN"}
                  onClick={() => onNavigate(`/transfer?to=${rec.id}`)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-[#0F2942] transition hover:bg-[#0F2942] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-3 w-3" />
                  Send
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
