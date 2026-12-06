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

export function VerityGlyph({ size = 24 }: { size?: number }) {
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
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18.5" cy="16.5" r="2.1" fill="#38BDF8" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keyboard shortcut Cmd/Ctrl + K for Search modal, Escape to close modals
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

  // Close profile dropdown on outside click
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Close mobile drawer on route change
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

  const isDark = mounted && resolvedTheme === "dark";
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");

  const session = sessionQuery.data?.data;
  const authUser = session?.user ?? null;
  const guest = session?.guest ?? { used: 0, limit: 3, remaining: 3 };
  const isLiveCmc = Boolean(healthQuery.data?.data?.configured?.coinmarketcap);

  const handleSideToggle = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  };

  return (
    <div className="avt-shell">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--border)] bg-[var(--sidebar-bg)] backdrop-blur-xl transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:z-30 ${
          mobileMenuOpen ? "translate-x-0 w-[256px]" : "-translate-x-full w-[256px]"
        } lg:translate-x-0 ${sidebarOpen ? "lg:w-[252px]" : "lg:w-[76px]"}`}
      >
        {/* Brand Block */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--border)]">
          <Link
            href="/"
            className="flex items-center gap-3 min-w-0"
            aria-label="AVT — Ask · Verify · Trust"
          >
            <span className="h-9 w-9 rounded-[12px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] inline-flex items-center justify-center shrink-0 shadow-sm">
              <VerityGlyph size={19} />
            </span>
            {sidebarOpen && (
              <div className="min-w-0 leading-tight">
                <div className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  AVT
                </div>
                <div className="text-[11px] font-medium text-[var(--muted)] truncate">
                  Ask · Verify · Trust
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden h-8 w-8 rounded-[10px] inline-flex items-center justify-center text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] border-0 bg-transparent cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAVIGATION.map(({ label, href, icon: Icon }) => {
            const isCurrent =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                title={!sidebarOpen ? label : undefined}
                className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[14px] font-medium transition-colors ${
                  isCurrent
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-sm"
                    : "text-[var(--muted-dark)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                } ${!sidebarOpen ? "lg:justify-center lg:px-0" : ""}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className={!sidebarOpen ? "lg:hidden" : ""}>{label}</span>
              </Link>
            );
          })}

          <div className="pt-3 mt-3 border-t border-[var(--border)]">
            <Link
              href="/login"
              aria-current={pathname.startsWith("/login") ? "page" : undefined}
              title={!sidebarOpen ? "Wallet Sign In" : undefined}
              className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[14px] font-medium transition-colors ${
                pathname.startsWith("/login")
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-sm"
                  : "text-[var(--muted-dark)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
              } ${!sidebarOpen ? "lg:justify-center lg:px-0" : ""}`}
            >
              <Wallet className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className={!sidebarOpen ? "lg:hidden" : ""}>
                {authUser ? "Wallet Account" : "Web3 Sign In"}
              </span>
            </Link>
          </div>
        </nav>

        {/* Bottom Quota / Account Card */}
        <div className="p-3 border-t border-[var(--border)]">
          {sidebarOpen ? (
            <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface-muted)]/70 p-3.5 space-y-2.5">
              {authUser ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <DefaultAvatar size={30} chain={authUser.walletChain} />
                    <div className="min-w-0">
                      <p className="font-mono-num text-[12px] font-semibold text-[var(--ink)] truncate m-0">
                        {authUser.shortAddress}
                      </p>
                      <p className="text-[11px] text-[var(--muted)] m-0">
                        {authUser.walletChain} · {authUser.queryCount} queries
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[var(--ink)]">
                      Guest trial
                    </span>
                    <span className="font-mono-num font-semibold text-[var(--accent)]">
                      {guest.remaining}/{guest.limit} left
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all"
                      style={{
                        width: `${Math.min(100, (guest.used / Math.max(1, guest.limit)) * 100)}%`,
                      }}
                    />
                  </div>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-1.5 w-full rounded-[12px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] px-3 py-1.5 text-[12px] font-medium hover:opacity-90 transition-opacity"
                  >
                    Connect EVM / SOL
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              title={
                authUser
                  ? `${authUser.walletChain}: ${authUser.shortAddress}`
                  : `Guest trial: ${guest.remaining}/${guest.limit} left`
              }
              className="hidden lg:flex items-center justify-center py-1"
            >
              <DefaultAvatar size={34} chain={authUser?.walletChain ?? null} />
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header: Left Side Button · Center Search Button · Right Theme Toggle + Profile Avatar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--border)] bg-[var(--header-bg)] backdrop-blur-xl">
          <div className="h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Left: Side Toggle Button */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleSideToggle}
                aria-label="Toggle sidebar"
                title="Toggle sidebar"
                className="inline-flex items-center gap-2 h-10 px-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeft className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline text-[13px] font-medium">
                  Side
                </span>
              </button>

              <Link
                href="/"
                className="flex items-center gap-2 lg:hidden"
                aria-label="AVT home"
              >
                <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  AVT
                </span>
              </Link>
            </div>

            {/* Center: Header Search Button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search crypto assets by name, symbol, or CMC ID"
              className="flex-1 max-w-md h-10 px-3.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-[13.5px] truncate">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Search BTC, ETH, SOL, or CMC ID…</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center rounded-[7px] border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono-num text-[11px] text-[var(--muted)]">
                ⌘K
              </kbd>
            </button>

            {/* Right: Light/Dark Mode Toggle + Profile Avatar Icon */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                className="h-10 w-10 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-muted)] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                {mounted ? (
                  isDark ? (
                    <Sun className="h-[18px] w-[18px] text-amber-400" aria-hidden="true" />
                  ) : (
                    <Moon className="h-[18px] w-[18px] text-[var(--ink)]" aria-hidden="true" />
                  )
                ) : (
                  <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>

              {/* Profile Icon Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-label="Account profile menu"
                  aria-expanded={profileOpen}
                  className="relative flex items-center gap-2 h-10 pl-1 pr-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
                >
                  <DefaultAvatar size={32} chain={authUser?.walletChain ?? null} />
                  <span className="hidden md:inline font-mono-num text-[12px] font-medium text-[var(--ink)]">
                    {authUser ? authUser.shortAddress : `Guest (${guest.remaining}/3)`}
                  </span>
                  {authUser && (
                    <span
                      className="absolute top-1 left-7 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] shadow-xl p-4 space-y-3.5 z-50">
                    <div className="flex items-center gap-3 pb-3 border-b border-[var(--border)]">
                      <DefaultAvatar size={42} chain={authUser?.walletChain ?? null} />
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
                        <div className="rounded-[12px] bg-[var(--surface-muted)] px-3 py-2 flex items-center justify-between text-[12.5px]">
                          <span className="text-[var(--muted)]">Accounted queries</span>
                          <span className="font-mono-num font-semibold text-[var(--ink)]">
                            {authUser.queryCount}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Link
                            href="/login"
                            className="inline-flex items-center gap-2 rounded-[12px] px-3 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                          >
                            <Wallet className="h-4 w-4 text-[var(--accent)]" />
                            Wallet details
                          </Link>
                          <button
                            type="button"
                            onClick={() => logoutMutation.mutate()}
                            disabled={logoutMutation.isPending}
                            className="inline-flex items-center gap-2 rounded-[12px] px-3 py-2 text-[13px] font-medium text-[var(--neg)] hover:bg-[var(--surface-muted)] bg-transparent border-0 text-left cursor-pointer"
                          >
                            <LogOut className="h-4 w-4" />
                            Disconnect wallet
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-[12.5px] leading-relaxed text-[var(--muted)] m-0">
                          Sign in with an EVM or Solana wallet to unlock full
                          query accounting beyond the 3 free guest trials.
                        </p>
                        <Link
                          href="/login"
                          className="button primary w-full !min-h-[38px] !py-2 text-[13px]"
                        >
                          <LogIn className="h-4 w-4" />
                          Connect Web3 Wallet
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1">{children}</main>

        {/* Footer */}
        <footer className="footer">
          <div className="wrap footer-grid">
            <div className="footer-about">
              <Link className="identity" href="/">
                <span className="identity-mark">
                  <VerityGlyph size={16} />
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
                  <Link key={href} href={href}>
                    {label}
                  </Link>
                ))}
                <Link href="/login">Web3 Wallet Sign In</Link>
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
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-[4px] p-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Search CoinMarketCap assets"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[20px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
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
                        className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)]"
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
                          className="flex items-center justify-between py-2.5 px-3 hover:bg-[var(--surface-muted)] rounded-[12px] text-[14px]"
                        >
                          <span>
                            <span className="font-medium text-[var(--ink)]">
                              {c.name}
                            </span>{" "}
                            <span className="font-mono-num text-[12.5px] text-[var(--muted)]">
                              {c.symbol}
                            </span>
                          </span>
                          <span className="font-mono-num text-[12px] text-[var(--accent)]">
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
