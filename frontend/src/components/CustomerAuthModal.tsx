import React, { useState } from "react";
import { Building2, LogIn, UserPlus, Wallet, X } from "lucide-react";
import { ApiError, createAccount, customerSignIn } from "../api/client";
import type {
  AccountType,
  CustomerAuthResponse,
  Recipient,
} from "../types";
import { validateDecimalInput } from "../utils/money";

interface CustomerAuthModalProps {
  isOpen: boolean;
  initialTab?: "signin" | "create";
  recipients: Recipient[];
  onClose: () => void;
  onAuthenticated: (auth: CustomerAuthResponse, isNew?: boolean) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  initialTab = "signin",
  recipients,
  onClose,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<"signin" | "create">(initialTab);

  const [identifier, setIdentifier] = useState("");
  const [signInError, setSignInError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [holderName, setHolderName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("SAVINGS");
  const [email, setEmail] = useState("");
  const [initialBalance, setInitialBalance] = useState("2500.00");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (!isOpen) return null;

  const balanceError = validateDecimalInput(initialBalance, {
    allowZero: true,
  });

  const performSignIn = async (lookup: string) => {
    setSignInError(null);
    setSigningIn(true);
    try {
      const auth = await customerSignIn(lookup);
      setIdentifier("");
      onAuthenticated(auth, false);
      onClose();
    } catch (err) {
      setSignInError(
        err instanceof ApiError
          ? err.message
          : "Unable to sign in. Please check your details."
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setSignInError("Enter your email address or account number.");
      return;
    }
    await performSignIn(identifier.trim());
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (holderName.trim().length < 2) {
      setCreateError("Please enter the account holder's full name.");
      return;
    }
    if (balanceError) {
      setCreateError(balanceError);
      return;
    }

    setCreating(true);
    try {
      const auth = await createAccount({
        holder_name: holderName.trim(),
        account_type: accountType,
        email: email.trim() || undefined,
        initial_balance: initialBalance.trim(),
      });
      setHolderName("");
      setEmail("");
      setInitialBalance("2500.00");
      setAccountType("SAVINGS");
      onAuthenticated(auth, true);
      onClose();
    } catch (err) {
      setCreateError(
        err instanceof ApiError
          ? err.message
          : "Unable to open account. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E4E7EC] bg-[#F8F9FB] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E7EC] bg-white px-6 py-4">
          <div>
            <h2
              id="customer-auth-title"
              className="text-sm font-bold text-[#0F172A]"
            >
              {tab === "signin"
                ? "Sign in to Meridian"
                : "Open a Meridian Account"}
            </h2>
            <p className="text-xs text-[#64748B]">
              {tab === "signin"
                ? "Sign in to your account"
                : "Open a new deposit account"}
            </p>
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

        <div className="grid grid-cols-2 border-b border-[#E4E7EC] bg-white px-6">
          <button
            type="button"
            onClick={() => setTab("signin")}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition ${
              tab === "signin"
                ? "border-[#0F2942] text-[#0F2942]"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`flex items-center justify-center gap-1.5 border-b-2 py-3 text-xs font-semibold transition ${
              tab === "create"
                ? "border-[#0F2942] text-[#0F2942]"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Create Account
          </button>
        </div>

        {tab === "signin" ? (
          <form onSubmit={handleSignInSubmit} className="space-y-4 p-6">
            {signInError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {signInError}
              </div>
            )}

            <div>
              <label
                htmlFor="signin-identifier"
                className="mb-1.5 block text-xs font-medium text-[#334155]"
              >
                Email Address or Account Number
              </label>
              <input
                id="signin-identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. aarav.sharma@example.com or ACC-100001"
                className="w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:ring-2 focus:ring-[#0F2942]/15"
              />
            </div>

            {recipients.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Saved Accounts
                </p>
                <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto">
                  {recipients.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      disabled={signingIn}
                      onClick={() => performSignIn(rec.account_number)}
                      className="flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-left transition hover:border-[#0F2942]/40 hover:bg-[#F1F5F9]/60 disabled:opacity-50"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#0F172A]">
                          {rec.holder_name}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {rec.account_number} · {rec.account_type}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#1D4ED8]">
                        Sign In →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setTab("create")}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                New to Meridian? Open account
              </button>
              <button
                type="submit"
                disabled={signingIn}
                className="rounded-xl bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0A1D30] disabled:opacity-60"
              >
                {signingIn ? "Signing in..." : "Continue"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-4 p-6">
            {createError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {createError}
              </div>
            )}

            <div>
              <label
                htmlFor="auth-holder-name"
                className="mb-1.5 block text-xs font-medium text-[#334155]"
              >
                Full Legal Name *
              </label>
              <input
                id="auth-holder-name"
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
                htmlFor="auth-initial-balance"
                className="mb-1.5 block text-xs font-medium text-[#334155]"
              >
                Opening Deposit (₹) *
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-[#64748B]">
                  ₹
                </span>
                <input
                  id="auth-initial-balance"
                  type="text"
                  inputMode="decimal"
                  required
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className={`w-full rounded-xl border bg-white py-2.5 pl-8 pr-3.5 font-mono text-sm tabular-nums text-[#0F172A] outline-none transition ${
                    balanceError
                      ? "border-rose-300 focus:border-rose-500"
                      : "border-[#E4E7EC] focus:border-[#0F2942]"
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
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-[#334155]"
              >
                Email Address <span className="text-[#94A3B8]">(optional)</span>
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="meera@example.com"
                className="w-full rounded-xl border border-[#E4E7EC] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E7EC] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0A1D30] disabled:opacity-60"
              >
                {creating ? "Opening Account..." : "Open Account & Sign In"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
