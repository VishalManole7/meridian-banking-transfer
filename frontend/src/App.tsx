import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import {
  fetchAccountTransactions,
  fetchAdminSession,
  fetchCustomerSession,
  fetchRecipients,
} from "./api/client";
import { CreateAccountModal } from "./components/CreateAccountModal";
import { CustomerAuthModal } from "./components/CustomerAuthModal";
import { Layout } from "./components/Layout";
import { useRouter } from "./hooks/useRouter";
import { AccountDetailPage } from "./pages/AccountDetailPage";
import { AccountsPage } from "./pages/AccountsPage";
import { AdminPage } from "./pages/AdminPage";
import { CustomerPortalGate } from "./pages/CustomerPortalGate";
import { OverviewPage } from "./pages/OverviewPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { TransferPage } from "./pages/TransferPage";
import type {
  Account,
  AdminProfile,
  CustomerAuthResponse,
  Recipient,
  Transaction,
  TransferResponse,
} from "./types";
import { formatCurrency } from "./utils/money";

const CUSTOMER_TOKEN_KEY = "meridian_customer_token";
const ADMIN_TOKEN_KEY = "meridian_admin_token";

export function App() {
  const { pathname, search, navigate } = useRouter();

  const [customerToken, setCustomerToken] = useState<string | null>(() =>
    sessionStorage.getItem(CUSTOMER_TOKEN_KEY)
  );
  const [activeCustomer, setActiveCustomer] = useState<Account | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [globalSearch, setGlobalSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    tab: "signin" | "create";
  }>({ open: false, tab: "signin" });

  const [adminToken, setAdminToken] = useState<string | null>(() =>
    sessionStorage.getItem(ADMIN_TOKEN_KEY)
  );
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [highlightedTxId, setHighlightedTxId] = useState<number | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const loadWorkspace = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      setErrorBanner(null);
      try {
        const recList = await fetchRecipients();
        setRecipients(recList);

        if (customerToken) {
          try {
            const acc = await fetchCustomerSession(customerToken);
            const txs = await fetchAccountTransactions(
              acc.id,
              "all",
              customerToken
            );
            setActiveCustomer(acc);
            setTransactions(txs);
          } catch {
            sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
            setCustomerToken(null);
            setActiveCustomer(null);
            setTransactions([]);
          }
        } else {
          setActiveCustomer(null);
          setTransactions([]);
        }
        setRefreshCounter((c) => c + 1);
      } catch {
        setErrorBanner(
          "Unable to reach Meridian banking services. Please ensure the server is running."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [customerToken]
  );

  useEffect(() => {
    loadWorkspace(false);
  }, [loadWorkspace]);

  useEffect(() => {
    if (!adminToken) {
      setAdminProfile(null);
      return;
    }
    let cancelled = false;
    fetchAdminSession(adminToken)
      .then((profile) => {
        if (!cancelled) setAdminProfile(profile);
      })
      .catch(() => {
        if (!cancelled) {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          setAdminToken(null);
          setAdminProfile(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const initialToId = useMemo(() => {
    const params = new URLSearchParams(search);
    const raw = params.get("to");
    return raw && /^\d+$/.test(raw) ? Number(raw) : null;
  }, [search]);

  const accountDetailId = useMemo(() => {
    const match = pathname.match(/^\/accounts\/(\d+)$/);
    return match ? Number(match[1]) : null;
  }, [pathname]);

  const handleCustomerAuthenticated = (
    auth: CustomerAuthResponse,
    isNew = false
  ) => {
    sessionStorage.setItem(CUSTOMER_TOKEN_KEY, auth.token);
    setCustomerToken(auth.token);
    setActiveCustomer(auth.account);
    setToastMessage(
      isNew
        ? `Opened ${auth.account.account_type} account ${auth.account.account_number} (${formatCurrency(auth.account.balance)}) and signed in.`
        : `Signed in as ${auth.account.holder_name} (${auth.account.account_number}).`
    );
  };

  const handleCustomerSignOut = () => {
    sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    setCustomerToken(null);
    setActiveCustomer(null);
    setTransactions([]);
    setToastMessage("Signed out of customer session.");
  };

  const handleAdminAuthenticated = (token: string, profile: AdminProfile) => {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    setAdminToken(token);
    setAdminProfile(profile);
    setToastMessage(`Signed in to Treasury Admin as ${profile.email}.`);
  };

  const handleAdminSignOut = useCallback(() => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken(null);
    setAdminProfile(null);
  }, []);

  const handleTransferSuccess = async (result: TransferResponse) => {
    await loadWorkspace(false);
    setHighlightedTxId(result.transaction.id);
    setToastMessage(
      `Transferred ${formatCurrency(result.transaction.amount)} to ${result.to_account.holder_name} (${result.to_account.account_number}).`
    );
  };

  const renderPage = () => {
    if (pathname === "/admin") {
      return (
        <AdminPage
          adminToken={adminToken}
          adminProfile={adminProfile}
          refreshTrigger={refreshCounter}
          onAdminAuthenticated={handleAdminAuthenticated}
          onAdminSignOut={handleAdminSignOut}
          onRefreshAll={() => loadWorkspace(false)}
          onOpenCreateAccount={() => setIsCreateModalOpen(true)}
        />
      );
    }

    if (loading) {
      return (
        <div className="space-y-6">
          <div className="h-24 animate-pulse rounded-2xl bg-[#E2E8F0]/70" />
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-52 animate-pulse rounded-2xl bg-[#E2E8F0]/70"
              />
            ))}
          </div>
        </div>
      );
    }

    if (!activeCustomer || !customerToken) {
      return (
        <CustomerPortalGate
          recipients={recipients}
          onAuthenticated={handleCustomerAuthenticated}
          onOpenCreateAccount={() => setIsCreateModalOpen(true)}
          onNavigateAdmin={() => navigate("/admin")}
        />
      );
    }

    if (accountDetailId !== null) {
      return (
        <AccountDetailPage
          accountId={accountDetailId}
          activeCustomer={activeCustomer}
          customerToken={customerToken}
          highlightedTxId={highlightedTxId}
          refreshTrigger={refreshCounter}
          onNavigate={navigate}
        />
      );
    }

    if (pathname === "/accounts") {
      return (
        <AccountsPage
          account={activeCustomer}
          recipients={recipients}
          globalSearch={globalSearch}
          onNavigate={navigate}
          onOpenCreateAccount={() => setIsCreateModalOpen(true)}
          onOpenCustomerAuth={() =>
            setAuthModalState({ open: true, tab: "signin" })
          }
        />
      );
    }

    if (pathname === "/transfer") {
      return (
        <TransferPage
          activeCustomer={activeCustomer}
          customerToken={customerToken}
          recipients={recipients}
          transactions={transactions}
          initialToId={initialToId}
          highlightedTxId={highlightedTxId}
          onTransferSuccess={handleTransferSuccess}
          onNavigate={navigate}
        />
      );
    }

    if (pathname === "/transactions") {
      return (
        <TransactionsPage
          activeCustomer={activeCustomer}
          transactions={transactions}
          globalSearch={globalSearch}
          highlightedTxId={highlightedTxId}
          loading={refreshing}
          onNavigate={navigate}
        />
      );
    }

    return (
      <OverviewPage
        account={activeCustomer}
        recipients={recipients}
        transactions={transactions}
        highlightedTxId={highlightedTxId}
        onNavigate={navigate}
        onOpenCreateAccount={() => setIsCreateModalOpen(true)}
        onOpenCustomerAuth={() =>
          setAuthModalState({ open: true, tab: "signin" })
        }
      />
    );
  };

  return (
    <Layout
      pathname={pathname}
      activeCustomer={activeCustomer}
      isAdminSignedIn={Boolean(adminToken && adminProfile)}
      onNavigate={navigate}
      onOpenCreateAccount={() => setIsCreateModalOpen(true)}
      onOpenCustomerAuth={(tab = "signin") =>
        setAuthModalState({ open: true, tab })
      }
      onCustomerSignOut={handleCustomerSignOut}
      onRefresh={() => loadWorkspace(true)}
      refreshing={refreshing}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
    >
      <div className="space-y-6">
        {errorBanner && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {errorBanner}
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-[#0F172A]"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="rounded-lg p-1 text-[#0F766E] hover:bg-teal-100"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {renderPage()}
      </div>

      <CreateAccountModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={(auth) => handleCustomerAuthenticated(auth, true)}
      />

      <CustomerAuthModal
        isOpen={authModalState.open}
        initialTab={authModalState.tab}
        recipients={recipients}
        onClose={() => setAuthModalState((s) => ({ ...s, open: false }))}
        onAuthenticated={handleCustomerAuthenticated}
      />
    </Layout>
  );
}

export default App;
