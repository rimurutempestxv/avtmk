"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  ChevronDown,
  GitCompareArrows,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { Link000 } from "@/src/components/ui/skiper-ui/skiper40";
import { DefaultAvatar } from "@/components/ui/default-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";

const NAVIGATION = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Research", href: "/research", icon: Sparkles },
  { label: "Compare", href: "/compare", icon: GitCompareArrows },
  { label: "Evidence", href: "/evidence", icon: ShieldCheck },
  { label: "Watchlist", href: "/watchlist", icon: Bell },
] as const;

export interface SessionApiResponse {
  success: boolean;
  data?: {
    authenticated: boolean;
    user: {
      id: string;
      walletAddress: string;
      shortAddress: string;
      walletChain: "EVM" | "SOLANA";
      queryCount: number;
    } | null;
    guest: {
      used: number;
      limit: number;
      remaining: number;
    };
  };
}

interface HealthResponse {
  success: boolean;
  data?: {
    configured: {
      database: boolean;
      coinmarketcap: boolean;
      gemini: boolean;
      telegram: boolean;
    };
  };
}

export function VerityGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5.5 7.5L11.2 17.2L18.5 6.8"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18.5" cy="16.5" r="2" fill="currentColor" fillOpacity="0.55" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  // Default to compact rail on desktop so the page opens with the wide Bencho centered layout,
  // expandable anytime from the Side button inside the sidebar itself.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  const healthQuery = useQuery<HealthResponse>({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await fetch("/api/health");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
    staleTime: 30 * 1000,
  });

  const searchQuery = useQuery<{ success: boolean; data: AssetSearchResult }>({
    queryKey: ["header-asset-search", searchTerm],
    enabled: searchOpen && searchTerm.trim().length >= 1,
    queryFn: async () => {
      const res = await fetch(
        `/api/assets/search?q=${encodeURIComponent(searchTerm.trim())}&limit=7`
      );
      return res.json();
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/auth/logout", { method: "POST" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auth-session"] });
      queryClient.invalidateQueries({ queryKey: ["watchlist"] });
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      setProfileOpen(false);
      router.refresh();
    },
  });

  const isDark = mounted ? resolvedTheme === "dark" : true;
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");

  const session = sessionQuery.data?.data;
  const authUser = session?.user ?? null;
  const guest = session?.guest ?? { used: 0, limit: 3, remaining: 3 };
  const isLiveCmc = Boolean(healthQuery.data?.data?.configured?.coinmarketcap);

  return (
    <div className="avt-shell">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Collapsible Sidebar (Side toggle button lives inside the sidebar itself) */}
      <aside
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--border-soft)] bg-[var(--sidebar-bg)] transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:z-30 ${
          mobileMenuOpen ? "translate-x-0 w-[236px]" : "-translate-x-full w-[236px]"
        } lg:translate-x-0 ${sidebarOpen ? "lg:w-[232px]" : "lg:w-[60px]"}`}
      >
        {/* Brand + Internal Side Toggle Button */}
        <div
          className={`flex h-16 items-center border-b border-[var(--border-soft)] px-3 ${
            sidebarOpen ? "justify-between" : "lg:justify-center justify-between"
          }`}
        >
          {sidebarOpen ? (
            <Link
              href="/"
              className="flex items-center gap-2.5 min-w-0"
              aria-label="AVT — Ask · Verify · Trust"
            >
              <span className="h-8 w-8 rounded-[10px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center shrink-0">
                <VerityGlyph size={17} />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  AVT
                </div>
                <div className="text-[10.5px] text-[var(--muted)] truncate">
                  Ask · Verify · Trust
                </div>
              </div>
            </Link>
          ) : null}

          {/* Desktop Side Toggle Button inside the sidebar itself */}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="hidden lg:inline-flex h-8 w-8 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden h-8 w-8 rounded-[10px] inline-flex items-center justify-center text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] border-0 bg-transparent cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sidebar Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
          {NAVIGATION.map(({ label, href, icon: Icon }) => {
            const isCurrent =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                title={!sidebarOpen ? label : undefined}
                className={`flex items-center gap-3 rounded-[12px] px-2.5 py-2.5 text-[13.5px] font-medium transition-colors ${
                  isCurrent
                    ? "bg-[var(--surface-elevated)] text-[var(--ink)] border border-[var(--border)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] border border-transparent"
                } ${!sidebarOpen ? "lg:justify-center lg:px-0" : ""}`}
              >
                <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                <span className={!sidebarOpen ? "lg:hidden" : ""}>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Compact Quota Footer */}
        <div className="p-2.5 border-t border-[var(--border-soft)]">
          {sidebarOpen ? (
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-1.5">
              {authUser ? (
                <div className="flex items-center gap-2">
                  <DefaultAvatar size={26} chain={authUser.walletChain} />
                  <div className="min-w-0">
                    <p className="font-mono-num text-[11.5px] font-medium text-[var(--ink)] truncate m-0">
                      {authUser.shortAddress}
                    </p>
                    <p className="text-[10.5px] text-[var(--muted)] m-0">
                      {authUser.walletChain} · {authUser.queryCount} queries
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[var(--muted)]">Guest trial</span>
                    <span className="font-mono-num font-medium text-[var(--ink)]">
                      {guest.remaining}/{guest.limit} left
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--ink)] transition-all"
                      style={{
                        width: `${Math.min(100, (guest.used / Math.max(1, guest.limit)) * 100)}%`,
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div
              title={
                authUser
                  ? `${authUser.walletChain}: ${authUser.shortAddress}`
                  : `Guest trial: ${guest.remaining}/${guest.limit} left`
              }
              className="hidden lg:flex items-center justify-center py-1 font-mono-num text-[10.5px] font-medium text-[var(--muted)]"
            >
              {authUser ? authUser.walletChain.slice(0, 3) : `${guest.remaining}/3`}
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Announcement Strip (matching Bencho reference top bar) */}
        <div className="border-b border-[var(--border-soft)] bg-[var(--surface)]/70">
          <div className="wrap h-9 flex items-center justify-center gap-2.5 text-[12px] text-[var(--muted)]">
            <span className="font-medium text-[var(--ink)]">AVT</span>
            <span>Ask · Verify · Trust</span>
            <span className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 font-mono-num text-[10.5px] text-[var(--ink)]">
              {isLiveCmc ? "LIVE CMC" : "DEMO"}
            </span>
            <Link
              href="/research"
              aria-label="Open AVT Research"
              className="inline-flex items-center text-[var(--muted-dark)] hover:text-[var(--ink)] transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Sticky Main Header (exact Bencho composition: Logo + Nav Links left · Search pill + Wallet Hover Icon + Theme + Avatar + Primary White Pill CTA right) */}
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--border-soft)] bg-[var(--header-bg)] backdrop-blur-md">
          <div className="wrap h-full flex items-center justify-between gap-4">
            {/* Left: Mobile drawer trigger + Logo + Horizontal Skiper40 Nav Links */}
            <div className="flex items-center gap-5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open sidebar"
                className="lg:hidden h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-muted)] inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <Link
                href="/"
                className="flex items-center gap-2 shrink-0"
                aria-label="AVT — Ask · Verify · Trust"
              >
                <span className="h-8 w-8 rounded-[10px] bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] inline-flex items-center justify-center">
                  <VerityGlyph size={17} />
                </span>
              </Link>

              <nav
                aria-label="Top navigation"
                className="hidden md:flex items-center gap-5 text-[13.5px]"
              >
                {NAVIGATION.map(({ label, href }) => {
                  const isCurrent =
                    href === "/" ? pathname === "/" : pathname.startsWith(href);
                  return (
                    <Link000
                      key={href}
                      href={href}
                      className={
                        isCurrent
                          ? "text-[var(--ink)] font-medium py-1"
                          : "text-[var(--muted)] hover:text-[var(--ink)] transition-colors py-1"
                      }
                    >
                      {label}
                    </Link000>
                  );
                })}
              </nav>
            </div>

            {/* Right Controls: Search Pill · Wallet Hover Icon · Theme Toggle · Profile Avatar · White Primary Pill CTA */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Pill Search Button (matching screenshot) */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search crypto assets by name, symbol, or CMC ID"
                className="h-9 px-3 sm:w-44 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 text-[13px] truncate">
                  <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline truncate">Search</span>
                </span>
                <kbd className="hidden sm:inline font-mono-num text-[11px] text-[var(--muted)]">
                  ⌘K
                </kbd>
              </button>

              {/* Wallet Icon Button (hover shows Connect EVM & Solana Wallets) */}
              <div className="relative group">
                <Link
                  href="/login"
                  aria-label="Connect EVM or Solana wallet"
                  className="relative h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center transition-colors"
                >
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                  {authUser && (
                    <span
                      className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
                      aria-hidden="true"
                    />
                  )}
                </Link>

                {/* Hover / Focus Popover showing both EVM & Solana */}
                <div className="pointer-events-none opacity-0 translate-y-1 group-hover:pointer-events-auto group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-150 absolute right-0 top-full pt-2 w-64 z-50">
                  <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl p-3 space-y-1.5">
                    <div className="px-2 pb-2 border-b border-[var(--border-soft)]">
                      <p className="text-[12.5px] font-semibold text-[var(--ink)] m-0">
                        {authUser ? "Wallet Connected" : "Connect Both Wallets"}
                      </p>
                      <p className="text-[11.5px] text-[var(--muted)] m-0 mt-0.5">
                        {authUser
                          ? `${authUser.walletChain} · ${authUser.shortAddress}`
                          : "Sign in with EVM or Solana"}
                      </p>
                    </div>

                    <Link
                      href="/login?chain=evm"
                      className="flex items-center justify-between rounded-[12px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)] transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] inline-flex items-center justify-center font-mono-num text-[11px] font-semibold">
                          Ξ
                        </span>
                        EVM Wallet
                      </span>
                      <span className="text-[11px] text-[var(--muted)] font-mono-num">
                        MetaMask
                      </span>
                    </Link>

                    <Link
                      href="/login?chain=solana"
                      className="flex items-center justify-between rounded-[12px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)] transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] inline-flex items-center justify-center font-mono-num text-[11px] font-semibold">
                          ◎
                        </span>
                        Solana Wallet
                      </span>
                      <span className="text-[11px] text-[var(--muted)] font-mono-num">
                        Phantom
                      </span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* Light / Dark Mode Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                className="h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {mounted ? (
                  isDark ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )
                ) : (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {/* Profile Icon Dropdown with Default Avatar */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-label="Account profile menu"
                  aria-expanded={profileOpen}
                  className="relative h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center transition-colors cursor-pointer p-0"
                >
                  <DefaultAvatar size={32} chain={authUser?.walletChain ?? null} />
                  {authUser && (
                    <span
                      className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg)]"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl p-4 space-y-3.5 z-50">
                    <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-soft)]">
                      <DefaultAvatar size={40} chain={authUser?.walletChain ?? null} />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--ink)] truncate m-0">
                          {authUser ? `${authUser.walletChain} Wallet` : "Guest Researcher"}
                        </p>
                        <p className="font-mono-num text-[12px] text-[var(--muted)] truncate m-0">
                          {authUser
                            ? authUser.shortAddress
                            : `${guest.remaining} of ${guest.limit} free queries left`}
                        </p>
                      </div>
                    </div>

                    {authUser ? (
                      <div className="space-y-2.5">
                        <div className="rounded-[12px] bg-[var(--surface-elevated)] px-3 py-2 flex items-center justify-between text-[12.5px]">
                          <span className="text-[var(--muted)]">Accounted queries</span>
                          <span className="font-mono-num font-semibold text-[var(--ink)]">
                            {authUser.queryCount}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Link
                            href="/login"
                            className="inline-flex items-center gap-2 rounded-[11px] px-3 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                          >
                            <Wallet className="h-4 w-4" />
                            Wallet details
                          </Link>
                          <button
                            type="button"
                            onClick={() => logoutMutation.mutate()}
                            disabled={logoutMutation.isPending}
                            className="inline-flex items-center gap-2 rounded-[11px] px-3 py-2 text-[13px] font-medium text-[var(--neg)] hover:bg-[var(--surface-elevated)] bg-transparent border-0 text-left cursor-pointer"
                          >
                            <LogOut className="h-4 w-4" />
                            Disconnect wallet
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-[12.5px] leading-relaxed text-[var(--muted)] m-0">
                          Guests receive 3 free trial queries. Connect an EVM or
                          Solana wallet for accounted research history.
                        </p>
                        <Link
                          href="/login"
                          className="button primary w-full !min-h-[36px] !py-1.5 text-[13px]"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Connect Web3 Wallet
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Crisp Primary Pill CTA matching "Get Pro ▾" on right of screenshot */}
              <Link
                href="/research"
                className="hidden sm:inline-flex items-center h-9 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] text-[13px] font-semibold overflow-hidden hover:opacity-90 transition-opacity"
              >
                <span className="px-3.5">Ask AVT</span>
                <span className="h-full px-2 border-l border-current/15 inline-flex items-center justify-center">
                  <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1">{children}</main>

        {/* Minimal Footer */}
        <footer className="footer">
          <div className="wrap footer-grid">
            <div className="footer-about">
              <Link className="identity" href="/">
                <span className="identity-mark">
                  <VerityGlyph size={15} />
                </span>
                AVT — Ask · Verify · Trust
              </Link>
              <p className="intro">
                Ask market questions, verify every figure against timestamped
                sources, and trust deterministic backend math.
              </p>
              <span className="copyright">
                AVT · Ask · Verify · Trust · 2026 ·{" "}
                {isLiveCmc ? "Connected to live CoinMarketCap API" : "Demo fixture mode"}
                {" · "}Not investment advice.
              </span>
            </div>

            <div>
              <h2>Workspace</h2>
              <div className="footer-links">
                {NAVIGATION.map(({ label, href }) => (
                  <Link000 key={href} href={href} className="w-fit">
                    {label}
                  </Link000>
                ))}
                <Link000 href="/login" className="w-fit">
                  Web3 Wallet Sign In
                </Link000>
              </div>
            </div>

            <div>
              <h2>Verification</h2>
              <div className="footer-links">
                <span>CoinMarketCap IDs</span>
                <span>EVM &amp; Solana Auth</span>
                <span>Deterministic Math</span>
                <span>PostgreSQL Ledger</span>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Header Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 backdrop-blur-[4px] p-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Search CoinMarketCap assets"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-soft)]">
              <Search className="h-4 w-4 text-[var(--muted)] shrink-0" />
              <Input
                ref={searchInputRef}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search BTC, Ethereum, SOL, or CoinMarketCap ID…"
                className="border-0 bg-transparent shadow-none focus-visible:ring-0 px-0 min-h-[36px]"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="h-8 w-8"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-3 max-h-[380px] overflow-y-auto space-y-2">
              {searchTerm.trim().length === 0 ? (
                <div className="p-3 space-y-2.5">
                  <p className="text-[12px] font-medium text-[var(--muted)] m-0">
                    Quick jump
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "Bitcoin (BTC)", href: "/assets/1" },
                      { label: "Ethereum (ETH)", href: "/assets/1027" },
                      { label: "Solana (SOL)", href: "/assets/5426" },
                      { label: "Compare Assets", href: "/compare" },
                      { label: "AI Research", href: "/research" },
                    ].map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSearchOpen(false)}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : searchQuery.isLoading ? (
                <p className="text-[13px] text-[var(--muted)] p-3 m-0">
                  Searching CoinMarketCap registry…
                </p>
              ) : searchQuery.data?.data ? (
                <>
                  {searchQuery.data.data.ambiguous && (
                    <div className="flex items-start gap-2 rounded-[12px] border border-amber-500/30 bg-amber-500/10 p-2.5 text-[12.5px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Multiple CoinMarketCap assets match{" "}
                        <strong>{searchTerm.toUpperCase()}</strong>. Pick the
                        exact CMC ID.
                      </span>
                    </div>
                  )}

                  {searchQuery.data.data.candidates.length === 0 ? (
                    <p className="text-[13px] text-[var(--muted)] p-3 m-0">
                      No matching CoinMarketCap assets found.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border-soft)]">
                      {searchQuery.data.data.candidates.map((c) => (
                        <Link
                          key={c.cmcId}
                          href={`/assets/${c.cmcId}`}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchTerm("");
                          }}
                          className="flex items-center justify-between py-2.5 px-3 hover:bg-[var(--surface-elevated)] rounded-[12px] text-[14px]"
                        >
                          <span>
                            <span className="font-medium text-[var(--ink)]">
                              {c.name}
                            </span>{" "}
                            <span className="font-mono-num text-[12.5px] text-[var(--muted)]">
                              {c.symbol}
                            </span>
                          </span>
                          <span className="font-mono-num text-[12px] text-[var(--muted-dark)]">
                            Rank #{c.rank ?? "—"} · CMC #{c.cmcId}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
