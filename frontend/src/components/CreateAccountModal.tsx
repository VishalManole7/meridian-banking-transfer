import React, { useState } from "react";
import { Building2, PlusCircle, Wallet, X } from "lucide-react";
import { ApiError, createAccount } from "../api/client";
import type { AccountType, CustomerAuthResponse } from "../types";
import { validateDecimalInput } from "../utils/money";

interface CreateAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (auth: CustomerAuthResponse) => void;
}

export const CreateAccountModal: React.FC<CreateAccountModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [holderName, setHolderName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("SAVINGS");
  const [email, setEmail] = useState("");
  const [initialBalance, setInitialBalance] = useState("1000.00");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const balanceError = validateDecimalInput(initialBalance, {
    allowZero: true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (holderName.trim().length < 2) {
      setError("Holder name must be at least 2 characters.");
      return;
    }

    if (balanceError) {
      setError(balanceError);
      return;
    }

    setSubmitting(true);
    try {
      const auth = await createAccount({
        holder_name: holderName.trim(),
        account_type: accountType,
        email: email.trim() || undefined,
        initial_balance: initialBalance.trim(),
      });
      setHolderName("");
      setEmail("");
      setInitialBalance("1000.00");
      setAccountType("SAVINGS");
      onCreated(auth);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Failed to create account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-account-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E4E7EC] bg-[#F8F9FB] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E7EC] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F2942] text-white">
              <PlusCircle className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="create-account-title"
                className="text-sm font-semibold text-[#0F172A]"
              >
                Open Bank Account
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="holder-name"
              className="mb-1.5 block text-xs font-medium text-[#334155]"
            >
              Account Holder Name *
            </label>
            <input
              id="holder-name"
              type="text"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="e.g. Meera Krishnan"
              className="w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:ring-2 focus:ring-[#0F2942]/15"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#334155]">
              Account Type *
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {(["SAVINGS", "CURRENT"] as AccountType[]).map((type) => {
                const active = accountType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAccountType(type)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#0F2942] bg-[#0F2942] text-white"
                        : "border-[#E4E7EC] bg-white text-[#334155] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    {type === "SAVINGS" ? (
                      <Wallet className="h-3.5 w-3.5" />
                    ) : (
                      <Building2 className="h-3.5 w-3.5" />
                    )}
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="initial-balance"
              className="mb-1.5 block text-xs font-medium text-[#334155]"
            >
              Initial Opening Balance (₹) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-[#64748B]">
                ₹
              </span>
              <input
                id="initial-balance"
                type="text"
                inputMode="decimal"
                required
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                placeholder="0.00"
                className={`w-full rounded-xl border bg-white py-2.5 pl-8 pr-3.5 font-mono text-sm tabular-nums text-[#0F172A] outline-none transition focus:ring-2 ${
                  balanceError
                    ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-[#E4E7EC] focus:border-[#0F2942] focus:ring-[#0F2942]/15"
                }`}
              />
            </div>
            {balanceError && (
              <p className="mt-1 text-xs font-medium text-rose-600">
                {balanceError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="holder-email"
              className="mb-1.5 block text-xs font-medium text-[#334155]"
            >
              Email Address <span className="text-[#94A3B8]">(optional)</span>
            </label>
            <input
              id="holder-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="meera@example.com"
              className="w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:ring-2 focus:ring-[#0F2942]/15"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E7EC] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-2 text-xs font-semibold text-[#334155] transition hover:bg-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0A1D30] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Opening..." : "Create & Sign In"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
