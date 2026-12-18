import React from "react";
import { ArrowUpRight, Lock, Send } from "lucide-react";
import type { Account } from "../types";
import { formatCurrency, getInitials } from "../utils/money";

interface AccountCardProps {
  account: Account;
  index: number;
  onInspect: (accountId: number) => void;
  onQuickSend: (accountId: number) => void;
}

const CARD_PALETTES = [
  {
    bg: "bg-[#0F2942]",
    text: "text-white",
    muted: "text-slate-300",
    chip: "border-white/20 bg-white/10",
  },
  {
    bg: "bg-[#DFE6EF]",
    text: "text-[#0F172A]",
    muted: "text-[#475569]",
    chip: "border-[#0F172A]/15 bg-white/60",
  },
  {
    bg: "bg-[#EDE6DA]",
    text: "text-[#1C1917]",
    muted: "text-[#57534E]",
    chip: "border-[#1C1917]/15 bg-white/60",
  },
  {
    bg: "bg-[#D5E3E6]",
    text: "text-[#0F2942]",
    muted: "text-[#3B5963]",
    chip: "border-[#0F2942]/15 bg-white/60",
  },
];

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  index,
  onInspect,
  onQuickSend,
}) => {
  const palette = CARD_PALETTES[index % CARD_PALETTES.length];
  const isFrozen = account.status === "FROZEN";

  return (
    <div className="group flex flex-col">
      <div
        onClick={() => onInspect(account.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onInspect(account.id);
          }
        }}
        className={`relative flex h-48 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md ${palette.bg} ${palette.text} ${
          isFrozen ? "opacity-80" : ""
        }`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-bold ${palette.chip}`}
            >
              {getInitials(account.holder_name)}
            </div>
            <div>
              <span
                className={`block text-[10px] font-semibold uppercase tracking-widest ${palette.muted}`}
              >
                {account.account_type}
              </span>
              <span className="font-mono text-xs font-medium opacity-90">
                {account.account_number}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isFrozen && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                <Lock className="h-2.5 w-2.5" />
                FROZEN
              </span>
            )}
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0F172A] shadow-sm transition group-hover:scale-105"
            >
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
        </div>

        <div className="flex items-end justify-between">
          <div>
            <p
              className={`text-[10px] font-medium uppercase tracking-wider ${palette.muted}`}
            >
              Available Balance
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold tracking-tight tabular-nums">
              {formatCurrency(account.balance)}
            </p>
          </div>
          <div
            className={`h-6 w-9 rounded-md border ${palette.chip}`}
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 px-0.5">
        <div
          onClick={() => onInspect(account.id)}
          className="min-w-0 cursor-pointer"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            {account.account_type} · {account.account_number}
          </p>
          <h3 className="truncate text-sm font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
            {account.holder_name}
          </h3>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
            {formatCurrency(account.balance)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onQuickSend(account.id)}
          disabled={isFrozen}
          title={
            isFrozen
              ? "Account is frozen"
              : `Send money from ${account.holder_name}`
          }
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#0F2942] transition hover:border-[#0F2942] hover:bg-[#0F2942] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
