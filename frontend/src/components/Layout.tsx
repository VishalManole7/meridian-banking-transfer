import React, { useState } from "react";
import {
  ChevronDown,
  Landmark,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Shield,
  User,
  X,
} from "lucide-react";
import type { Account } from "../types";
import { getInitials } from "../utils/money";

interface LayoutProps {
  pathname: string;
  activeCustomer: Account | null;
  isAdminSignedIn: boolean;
  onNavigate: (to: string) => void;
  onOpenCreateAccount: () => void;
  onOpenCustomerAuth: (tab?: "signin" | "create") => void;
  onCustomerSignOut: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  pathname,
  activeCustomer,
  isAdminSignedIn,
  onNavigate,
  onOpenCreateAccount,
  onOpenCustomerAuth,
  onCustomerSignOut,
  onRefresh,
  refreshing,
  globalSearch,
  onGlobalSearchChange,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const navItems = [
    { label: "Overview", path: "/" },
    { label: "Accounts", path: "/accounts" },
    { label: "Transfer", path: "/transfer" },
    { label: "Ledger", path: "/transactions" },
    { label: "Admin Portal", path: "/admin" },
  ];

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/";
    if (path === "/accounts") {
      return pathname === "/accounts" || pathname.startsWith("/accounts/");
    }
    return pathname === path;
  };

  const handleNav = (path: string) => {
    onNavigate(path);
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== "/accounts" && pathname !== "/transactions") {
      onNavigate("/transactions");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-[#F8F9FB]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
          {/* Brand + Horizontal Links */}
          <div className="flex items-center gap-6 lg:gap-10">
            <button
              type="button"
              onClick={() => handleNav("/")}
              className="flex items-center gap-2.5 text-left transition opacity-95 hover:opacity-100"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F2942] text-white">
                <Landmark className="h-4 w-4" />
              </div>
              <span className="text-lg font-bold tracking-tight text-[#0F172A]">
                meridian.
              </span>
            </button>

            <nav
              className="hidden items-center gap-6 md:flex"
              aria-label="Primary navigation"
            >
              {navItems.map((item) => {
                const active = isActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`text-sm transition ${
                      active
                        ? "font-semibold text-[#0F2942]"
                        : "font-medium text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <form
              onSubmit={handleSearchSubmit}
              className="relative hidden lg:block"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search accounts or ref..."
                className="w-48 rounded-lg border border-[#E4E7EC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:w-60 focus:border-[#0F2942]"
              />
            </form>

            <button
              type="button"
              onClick={onRefresh}
              title="Refresh balances"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#64748B] transition hover:border-[#0F2942]/40 hover:text-[#0F172A]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
            </button>

            {/* Customer Profile / Sign In Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E7EC] bg-white px-2.5 text-xs font-medium text-[#0F172A] transition hover:border-[#0F2942]/40"
              >
                {activeCustomer ? (
                  <>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F2942] text-[10px] font-bold text-white">
                      {getInitials(activeCustomer.holder_name)}
                    </span>
                    <span className="hidden max-w-[90px] truncate sm:inline">
                      {activeCustomer.holder_name.split(" ")[0]}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="h-3.5 w-3.5 text-[#64748B]" />
                    <span className="hidden sm:inline">Sign In</span>
                  </>
                )}
                <ChevronDown className="h-3 w-3 text-[#64748B]" />
              </button>

              {userMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setUserMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl border border-[#E4E7EC] bg-white py-1.5 shadow-lg">
                    {activeCustomer ? (
                      <>
                        <div className="border-b border-[#F1F5F9] px-4 py-2.5">
                          <p className="text-xs font-bold text-[#0F172A]">
                            {activeCustomer.holder_name}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B]">
                            {activeCustomer.account_number}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleNav(`/accounts/${activeCustomer.id}`)
                          }
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#334155] hover:bg-[#F8F9FB]"
                        >
                          My Account Ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onOpenCustomerAuth("signin");
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-[#334155] hover:bg-[#F8F9FB]"
                        >
                          Switch Customer Account
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onCustomerSignOut();
                          }}
                          className="flex w-full items-center gap-2 border-t border-[#F1F5F9] px-4 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Sign Out
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onOpenCustomerAuth("signin");
                          }}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F8F9FB]"
                        >
                          Customer Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            onOpenCustomerAuth("create");
                          }}
                          className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#334155] hover:bg-[#F8F9FB]"
                        >
                          Create Bank Account
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNav("/admin")}
                          className="flex w-full items-center gap-2 border-t border-[#F1F5F9] px-4 py-2.5 text-left text-xs font-medium text-[#0F2942] hover:bg-[#F8F9FB]"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {isAdminSignedIn
                            ? "Admin Console (Signed In)"
                            : "Admin Portal Login"}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCreateAccount}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0A1D30]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open Account</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#0F172A] md:hidden"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#E4E7EC] bg-[#F8F9FB] px-5 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = isActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`rounded-lg px-3 py-2 text-left text-sm ${
                      active
                        ? "bg-[#0F2942] font-semibold text-white"
                        : "font-medium text-[#64748B] hover:bg-[#E2E8F0]/50"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
        {children}
      </main>

      <footer className="mt-16 border-t border-[#E4E7EC] bg-[#F8F9FB]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-5 py-6 text-xs text-[#64748B] sm:flex-row sm:items-center sm:px-8 lg:px-10">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0F172A]">meridian.</span>
            <span>·</span>
            <span>Private & Business Banking</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNav("/")}
              className="hover:text-[#0F172A]"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => handleNav("/accounts")}
              className="hover:text-[#0F172A]"
            >
              Accounts
            </button>
            <button
              type="button"
              onClick={() => handleNav("/transfer")}
              className="hover:text-[#0F172A]"
            >
              Transfer
            </button>
            <button
              type="button"
              onClick={() => handleNav("/admin")}
              className="hover:text-[#0F172A]"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
