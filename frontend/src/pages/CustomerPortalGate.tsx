import React, { useState } from "react";
import { ArrowRight, Plus, ShieldCheck, UserCheck } from "lucide-react";
import { ApiError, customerSignIn } from "../api/client";
import type { CustomerAuthResponse, Recipient } from "../types";
import { getInitials } from "../utils/money";

interface CustomerPortalGateProps {
  recipients: Recipient[];
  onAuthenticated: (auth: CustomerAuthResponse, isNew?: boolean) => void;
  onOpenCreateAccount: () => void;
  onNavigateAdmin: () => void;
}

export const CustomerPortalGate: React.FC<CustomerPortalGateProps> = ({
  recipients,
  onAuthenticated,
  onOpenCreateAccount,
  onNavigateAdmin,
}) => {
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignIn = async (lookup: string) => {
    setError(null);
    setLoading(true);
    try {
      const auth = await customerSignIn(lookup);
      onAuthenticated(auth, false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to sign in. Verify your email or account number."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError("Enter your email address or account number.");
      return;
    }
    await handleSignIn(identifier.trim());
  };

  return (
    <div className="space-y-10">
      <section className="flex flex-col justify-between gap-6 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Banking, simplified.
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#64748B]">
            Sign in to manage your accounts, send transfers, and review statements.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateAdmin}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E4E7EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2942] transition hover:border-[#0F2942]/40 sm:self-auto"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Portal
        </button>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Sign-In & Open Account */}
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-bold text-[#0F172A]">
            Customer Sign In
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Enter your account number or registered email address
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="gate-identifier"
                className="mb-1.5 block text-xs font-semibold text-[#334155]"
              >
                Email or Account Number
              </label>
              <input
                id="gate-identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. aarav.sharma@example.com or ACC-100001"
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0A1D30] disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In to My Account"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 border-t border-[#F1F5F9] pt-5">
            <p className="text-xs font-medium text-[#64748B]">
              Don’t have a Meridian account yet?
            </p>
            <button
              type="button"
              onClick={onOpenCreateAccount}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0F2942]/40 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Open a New Account
            </button>
          </div>
        </div>

        {/* Right: 1-Click Demo Customer Switcher (no private balances exposed!) */}
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-4">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">
                Accounts
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Select an account to continue
              </p>
            </div>
            <UserCheck className="h-5 w-5 text-[#0F2942]" />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recipients.map((rec) => (
              <button
                key={rec.id}
                type="button"
                disabled={loading}
                onClick={() => handleSignIn(rec.account_number)}
                className="group flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] p-4 text-left transition hover:border-[#0F2942] hover:bg-white disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2942] text-xs font-bold text-white">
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
                <ArrowRight className="h-4 w-4 text-[#94A3B8] transition group-hover:translate-x-0.5 group-hover:text-[#0F2942]" />
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
