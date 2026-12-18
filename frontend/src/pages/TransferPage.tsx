import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Send,
} from "lucide-react";
import { ApiError, executeTransfer } from "../api/client";
import { TransactionTable } from "../components/TransactionTable";
import type {
  Account,
  Recipient,
  Transaction,
  TransferResponse,
} from "../types";
import {
  formatCurrency,
  minorUnitsToDecimalString,
  parseDecimalToMinorUnits,
  validateDecimalInput,
} from "../utils/money";

interface TransferPageProps {
  activeCustomer: Account;
  customerToken: string;
  recipients: Recipient[];
  transactions: Transaction[];
  initialToId: number | null;
  highlightedTxId: number | null;
  onTransferSuccess: (result: TransferResponse) => Promise<void> | void;
  onNavigate: (to: string) => void;
}

function generateReferenceToken(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const TransferPage: React.FC<TransferPageProps> = ({
  activeCustomer,
  customerToken,
  recipients,
  transactions,
  initialToId,
  highlightedTxId,
  onTransferSuccess,
  onNavigate,
}) => {
  const availableRecipients = useMemo(
    () => recipients.filter((r) => r.id !== activeCustomer.id),
    [recipients, activeCustomer.id]
  );

  const [toId, setToId] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateReferenceToken()
  );
  const [serverError, setServerError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<TransferResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (availableRecipients.length === 0) return;
    if (
      initialToId &&
      availableRecipients.some((r) => r.id === initialToId)
    ) {
      setToId(String(initialToId));
      return;
    }
    setToId((prev) =>
      prev && availableRecipients.some((r) => String(r.id) === prev)
        ? prev
        : String(availableRecipients[0].id)
    );
  }, [availableRecipients, initialToId]);

  const toRecipient = useMemo(
    () => availableRecipients.find((r) => String(r.id) === toId) ?? null,
    [availableRecipients, toId]
  );

  const sourceMinor = useMemo(
    () => parseDecimalToMinorUnits(activeCustomer.balance) ?? 0n,
    [activeCustomer.balance]
  );

  const enteredMinor = useMemo(
    () => (amount.trim() ? parseDecimalToMinorUnits(amount) : null),
    [amount]
  );

  const sourceFrozen = activeCustomer.status === "FROZEN";
  const destFrozen = toRecipient?.status === "FROZEN";

  const validationError = useMemo(() => {
    if (!amount.trim()) return null;
    return validateDecimalInput(amount, {
      allowZero: false,
      maxMinorUnits: sourceMinor,
    });
  }, [amount, sourceMinor]);

  const projectedFromBalance = useMemo(() => {
    if (enteredMinor === null || enteredMinor <= 0n) {
      return minorUnitsToDecimalString(sourceMinor);
    }
    return minorUnitsToDecimalString(sourceMinor - enteredMinor);
  }, [sourceMinor, enteredMinor]);

  const canSubmit =
    !submitting &&
    toRecipient !== null &&
    !sourceFrozen &&
    !destFrozen &&
    amount.trim().length > 0 &&
    validationError === null;

  const handleFieldChange =
    (setter: (val: string) => void) => (val: string) => {
      setter(val);
      setServerError(null);
      setIdempotencyKey(generateReferenceToken());
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!toRecipient) {
      setServerError("Select a recipient account.");
      return;
    }
    if (sourceFrozen) {
      setServerError("Your account is frozen and cannot send transfers.");
      return;
    }
    if (destFrozen) {
      setServerError("Recipient account is currently frozen.");
      return;
    }

    const errMsg = validateDecimalInput(amount, {
      allowZero: false,
      maxMinorUnits: sourceMinor,
    });
    if (errMsg) {
      setServerError(errMsg);
      return;
    }

    setSubmitting(true);
    try {
      const result = await executeTransfer(
        {
          from_account_id: activeCustomer.id,
          to_account_id: toRecipient.id,
          amount: amount.trim(),
          description: description.trim() || undefined,
        },
        idempotencyKey,
        customerToken
      );
      setLastReceipt(result);
      setAmount("");
      setDescription("");
      setIdempotencyKey(generateReferenceToken());
      await onTransferSuccess(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError(
          "Transfer could not be completed due to a network error. Please retry."
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E4E7EC] pb-7 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl">
            Send money.
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Transfer funds from {activeCustomer.account_number}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="font-mono text-2xl font-bold tabular-nums text-[#0F2942] sm:text-3xl">
            {formatCurrency(activeCustomer.balance)}
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            Your Available Balance
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6 lg:col-span-7">
          <div className="mb-6 border-b border-[#F1F5F9] pb-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              Transfer Details
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{serverError}</span>
              </div>
            )}

            {(sourceFrozen || destFrozen) && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {sourceFrozen
                    ? "Your account is frozen and cannot send funds."
                    : "The selected recipient account is currently frozen."}
                </span>
              </div>
            )}

            {/* Source Account */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#334155]">
                  From Account
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {activeCustomer.holder_name}
                  </p>
                  <p className="font-mono text-xs text-[#64748B]">
                    {activeCustomer.account_number} ·{" "}
                    {activeCustomer.account_type}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#0F2942]">
                  {formatCurrency(activeCustomer.balance)}
                </span>
              </div>
            </div>

            {/* Recipient Selector (NO balances shown) */}
            <div>
              <label
                htmlFor="transfer-to"
                className="mb-1.5 block text-xs font-semibold text-[#334155]"
              >
                To Recipient
              </label>
              {availableRecipients.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8F9FB] px-4 py-3 text-xs text-[#64748B]">
                  No other accounts exist yet. Open another account to send a
                  transfer.
                </div>
              ) : (
                <select
                  id="transfer-to"
                  value={toId}
                  onChange={(e) => handleFieldChange(setToId)(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-3 text-sm font-medium text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
                >
                  {availableRecipients.map((rec) => (
                    <option key={rec.id} value={rec.id}>
                      {rec.holder_name} ({rec.account_number} ·{" "}
                      {rec.account_type})
                      {rec.status === "FROZEN" ? " [FROZEN]" : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="transfer-amount"
                  className="text-xs font-semibold text-[#334155]"
                >
                  Amount (₹)
                </label>
                <div className="flex items-center gap-1.5">
                  {["500", "1000", "5000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleFieldChange(setAmount)(preset)}
                      className="rounded-lg border border-[#E4E7EC] bg-[#F8F9FB] px-2 py-0.5 font-mono text-[11px] font-medium text-[#334155] transition hover:border-[#0F2942]/40"
                    >
                      +₹{preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      handleFieldChange(setAmount)(activeCustomer.balance)
                    }
                    className="rounded-lg bg-[#0F2942] px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-[#0A1D30]"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xl font-semibold text-[#94A3B8]">
                  ₹
                </span>
                <input
                  id="transfer-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => handleFieldChange(setAmount)(e.target.value)}
                  placeholder="0.00"
                  className={`w-full rounded-xl border py-3.5 pl-10 pr-4 font-mono text-2xl font-bold tabular-nums text-[#0F172A] outline-none transition ${
                    validationError
                      ? "border-rose-400 bg-rose-50/40 focus:border-rose-500"
                      : "border-[#E4E7EC] bg-[#F8F9FB] focus:border-[#0F2942] focus:bg-white"
                  }`}
                />
              </div>

              {validationError ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {validationError}
                </p>
              ) : (
                amount.trim().length > 0 && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Within available funds
                  </p>
                )
              )}
            </div>

            <div>
              <label
                htmlFor="transfer-note"
                className="mb-1.5 block text-xs font-semibold text-[#334155]"
              >
                Reference Note{" "}
                <span className="font-normal text-[#94A3B8]">(optional)</span>
              </label>
              <input
                id="transfer-note"
                type="text"
                maxLength={255}
                value={description}
                onChange={(e) =>
                  handleFieldChange(setDescription)(e.target.value)
                }
                placeholder="e.g. Monthly retainer settlement"
                className="w-full rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition focus:border-[#0F2942] focus:bg-white"
              />
            </div>

            <div className="flex justify-end border-t border-[#F1F5F9] pt-4">
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2942] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0A1D30] disabled:cursor-not-allowed disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Sending..." : "Send Money"}
              </button>
            </div>
          </form>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Summary
            </h3>

            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-rose-700">FROM</span>
                  <span className="font-mono text-[#64748B]">
                    {activeCustomer.account_number}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                  {activeCustomer.holder_name}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">Balance after transfer</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      projectedFromBalance.startsWith("-")
                        ? "text-rose-600"
                        : "text-[#0F172A]"
                    }`}
                  >
                    {projectedFromBalance.startsWith("-")
                      ? `Insufficient (${formatCurrency(activeCustomer.balance)})`
                      : formatCurrency(projectedFromBalance)}
                  </span>
                </div>
              </div>

              <div className="flex justify-center">
                <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E7EC] bg-white text-[#64748B]">
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E7EC] bg-[#F8F9FB] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F766E]">TO</span>
                  <span className="font-mono text-[#64748B]">
                    {toRecipient?.account_number ?? "—"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-[#0F172A]">
                  {toRecipient?.holder_name ?? "Select recipient"}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  {toRecipient
                    ? `${toRecipient.account_type} account`
                    : "Choose a destination account"}
                </p>
              </div>
            </div>
          </div>

          {lastReceipt && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-[#0F766E]" />
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Transfer Complete
                    </p>
                    <p className="font-mono text-[11px] text-[#0F766E]">
                      Ref: {lastReceipt.transaction.reference_id}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-base font-bold tabular-nums text-[#0F766E]">
                  {formatCurrency(lastReceipt.transaction.amount)}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#334155]">
                Sent to {lastReceipt.to_account.holder_name} (
                {lastReceipt.to_account.account_number})
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/transactions")}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F2942] hover:underline"
              >
                View My Statement
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </aside>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#E4E7EC] bg-white">
        <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Recent Transfers
          </h3>
          <button
            type="button"
            onClick={() => onNavigate("/transactions")}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <TransactionTable
          transactions={transactions.slice(0, 6)}
          highlightedTxId={highlightedTxId}
          emptyMessage="No transfers on your account yet."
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
