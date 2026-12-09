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
  ArrowUpRight,
  Bell,
  ChevronsLeft,
  ChevronsRight,
  LayoutDashboard,
  LogIn,
  LogOut,
  Moon,
  Radar,
  Search,
  Sun,
  User,
  Wallet,
  X,
} from "lucide-react";
import { AnimateIcon } from "@animate-ui/react/icons";
import { BadgeCheck } from "@/components/animate-ui/icons/badge-check";
import { ChartColumn } from "@/components/animate-ui/icons/chart-column";
import { Compass } from "@/components/animate-ui/icons/compass";
import { Link000 } from "@/src/components/ui/skiper-ui/skiper40";
import {
  AvtLogo,
  CoinMarketCapLogo,
  MetaMaskLogo,
  PhantomLogo,
  VeraLogo,
} from "@/components/ui/brand-logos";
import { Avatar } from "@/components/base/avatar/avatar";
import { ResearchButton } from "@/components/ui/avt-action-buttons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TokenLogo } from "@/components/ui/token-logo";
import { VeraVoiceDock } from "@/components/voice/vera-voice-dock";
import type { AssetSearchResult } from "@/src/modules/assets/resolver";

const NAVIGATION = [
  { label: "Overview", href: "/", icon: LayoutDashboard, keyHint: "01", animated: false },
  { label: "VERA", href: "/vera", icon: Radar, keyHint: "02", animated: false },
  { label: "Research", href: "/research", icon: Compass, keyHint: "03", animated: true },
  { label: "Compare", href: "/compare", icon: ChartColumn, keyHint: "04", animated: true },
  { label: "Evidence", href: "/evidence", icon: BadgeCheck, keyHint: "05", animated: true },
  { label: "Watchlist", href: "/watchlist", icon: Bell, keyHint: "06", animated: false },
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
      watchlistCount?: number;
      alertCount?: number;
      createdAt?: string | null;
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

  // Keyboard shortcuts: Cmd/Ctrl+K for Search, "[" to toggle Sidebar, Escape to close overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (!isTyping && e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSidebarOpen((prev) => !prev);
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
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth-session"] }),
        queryClient.invalidateQueries({ queryKey: ["research-history"] }),
        queryClient.invalidateQueries({ queryKey: ["evidence-ledger-reports"] }),
        queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
        queryClient.invalidateQueries({ queryKey: ["alerts"] }),
      ]);
      setProfileOpen(false);
      router.refresh();
    },
  });

  // If the user switches accounts inside MetaMask/EVM while signed in to a
  // different address, end the stale session immediately so accounts never mix.
  useEffect(() => {
    const activeEvmAddress =
      sessionQuery.data?.data?.user?.walletChain === "EVM"
        ? sessionQuery.data.data.user.walletAddress.toLowerCase()
        : null;
    if (!activeEvmAddress || typeof window === "undefined") return;

    const eth = (
      window as unknown as {
        ethereum?: {
          on?: (event: string, cb: (accounts: string[]) => void) => void;
          removeListener?: (
            event: string,
            cb: (accounts: string[]) => void
          ) => void;
        };
      }
    ).ethereum;
    if (!eth?.on) return;

    const handleAccountsChanged = (accounts: string[]) => {
      const next = accounts[0]?.toLowerCase() ?? null;
      if (!next || next !== activeEvmAddress) {
        logoutMutation.mutate();
      }
    };

    eth.on("accountsChanged", handleAccountsChanged);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
    };
  }, [sessionQuery.data?.data?.user?.walletAddress, sessionQuery.data?.data?.user?.walletChain]);

  const isDark = mounted ? resolvedTheme === "dark" : true;
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");

  const session = sessionQuery.data?.data;
  const authUser = session?.user ?? null;
  const guest = session?.guest ?? { used: 0, limit: 3, remaining: 3 };
  const isLiveCmc = Boolean(healthQuery.data?.data?.configured?.coinmarketcap);
  const avatarColor =
    authUser?.walletChain === "EVM"
      ? "blue"
      : authUser?.walletChain === "SOLANA"
        ? "lime"
        : "neutral";
  const avatarInitials = authUser
    ? authUser.walletChain === "EVM"
      ? "E"
      : "S"
    : "G";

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

      {/* Modern-Era Collapsible Sidebar with Spatial Nav Controls & Internal Rail Toggle */}
      <aside
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[var(--border-soft)] bg-[var(--sidebar-bg)] transition-[width,transform] duration-200 ease-out lg:sticky lg:top-0 lg:h-screen lg:z-30 ${
          mobileMenuOpen ? "translate-x-0 w-[248px]" : "-translate-x-full w-[248px]"
        } lg:translate-x-0 ${sidebarOpen ? "lg:w-[244px]" : "lg:w-[68px]"}`}
      >
        {/* Top Rail Header: AVT Brand + Modern Dual-Chevron Rail Button inside Sidebar */}
        <div
          className={`flex h-16 items-center border-b border-[var(--border-soft)] px-3 ${
            sidebarOpen ? "justify-between" : "lg:justify-center justify-between"
          }`}
        >
          {sidebarOpen ? (
            <Link
              href="/"
              className="flex items-center gap-2.5 min-w-0 group"
              aria-label="AVT Ask Verify Trust"
            >
              <AvtLogo
                size={36}
                rounded="rounded-[12px]"
                className="transition-transform duration-150 group-hover:scale-105"
              />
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

          {/* Modern Rail Toggle Button inside the Sidebar Itself */}
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={sidebarOpen ? "Collapse sidebar ([)" : "Expand sidebar ([)"}
            className="hidden lg:inline-flex group/rail relative h-9 w-9 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-dark)] hover:text-[var(--ink)] hover:border-[var(--muted)] hover:bg-[var(--surface-elevated)] items-center justify-center transition-all duration-150 active:scale-95 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] cursor-pointer shrink-0"
          >
            {sidebarOpen ? (
              <ChevronsLeft className="h-4 w-4 transition-transform duration-150 group-hover/rail:-translate-x-0.5" aria-hidden="true" />
            ) : (
              <ChevronsRight className="h-4 w-4 transition-transform duration-150 group-hover/rail:translate-x-0.5" aria-hidden="true" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden h-9 w-9 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modern Spatial Sidebar Navigation Buttons */}
        <nav className="flex-1 overflow-visible px-2.5 py-4 space-y-1.5">
          {NAVIGATION.map(({ label, href, icon: Icon, keyHint, animated }) => {
            const isCurrent =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            const navLink = (
              <Link
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className={`group/nav relative flex items-center gap-3 rounded-[14px] px-2.5 py-2 text-[13.5px] font-medium transition-all duration-150 active:scale-[0.98] ${
                  isCurrent
                    ? "bg-[var(--surface-elevated)] text-[var(--ink)] border border-[var(--border)] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_2px_10px_rgba(0,0,0,0.12)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent hover:border-[var(--border-soft)]"
                } ${!sidebarOpen ? "lg:justify-center lg:px-0" : ""}`}
              >
                {/* Left spatial indicator pill for active route */}
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute -left-[1px] top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-[var(--ink)]"
                  />
                )}

                {/* Tactile Icon Tile */}
                {href === "/vera" ? (
                  <VeraLogo
                    size={32}
                    rounded="rounded-[10px]"
                    className={`transition-transform duration-150 ${
                      isCurrent
                        ? "ring-2 ring-sky-400/50"
                        : "group-hover/nav:scale-105"
                    }`}
                  />
                ) : (
                  <span
                    className={`h-8 w-8 rounded-[10px] inline-flex items-center justify-center shrink-0 transition-all duration-150 ${
                      isCurrent
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] shadow-sm"
                        : "bg-[var(--surface)] border border-[var(--border-soft)] text-[var(--muted-dark)] group-hover/nav:text-[var(--ink)] group-hover/nav:border-[var(--border)] group-hover/nav:scale-105"
                    }`}
                  >
                    {animated ? (
                      <Icon size={16} aria-hidden="true" />
                    ) : (
                      <Icon className="h-[15px] w-[15px]" aria-hidden="true" />
                    )}
                  </span>
                )}

                {/* Label + subtle step index when expanded */}
                <span
                  className={`flex-1 flex items-center justify-between min-w-0 ${
                    !sidebarOpen ? "lg:hidden" : ""
                  }`}
                >
                  <span className="truncate">{label}</span>
                  {isCurrent ? (
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-70 shrink-0" />
                  ) : (
                    <span className="font-mono-num text-[10.5px] text-[var(--muted)] opacity-0 group-hover/nav:opacity-100 transition-opacity">
                      {keyHint}
                    </span>
                  )}
                </span>

                {/* Floating Glass Tooltip Pill when Collapsed on Desktop */}
                {!sidebarOpen && (
                  <span
                    role="tooltip"
                    className="hidden lg:inline-flex pointer-events-none opacity-0 -translate-x-1 group-hover/nav:opacity-100 group-hover/nav:translate-x-0 transition-all duration-150 absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] shadow-xl"
                  >
                    {label}
                    <span className="font-mono-num text-[10px] text-[var(--muted)]">
                      {keyHint}
                    </span>
                  </span>
                )}
              </Link>
            );

            return animated ? (
              <AnimateIcon key={href} animateOnHover className="block">
                {navLink}
              </AnimateIcon>
            ) : (
              <div key={href}>{navLink}</div>
            );
          })}
        </nav>

        {/* Bottom Quota & Shortcut Footer */}
        <div className="p-2.5 border-t border-[var(--border-soft)]">
          {sidebarOpen ? (
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
              {authUser ? (
                <Link
                  href="/profile"
                  className="flex items-center gap-2.5 group"
                >
                  <Avatar
                    size="sm"
                    color={avatarColor}
                    initials={avatarInitials}
                    aria-label={`${authUser.walletChain} wallet avatar`}
                  />
                  <div className="min-w-0">
                    <p className="font-mono-num text-[11.5px] font-medium text-[var(--ink)] group-hover:underline truncate m-0">
                      {authUser.shortAddress}
                    </p>
                    <p className="text-[10.5px] text-[var(--muted)] m-0">
                      My Profile · {authUser.queryCount} searches
                    </p>
                  </div>
                </Link>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[var(--muted)]">Guest trial</span>
                    <span className="font-mono-num font-medium text-[var(--ink)]">
                      {guest.remaining}/{guest.limit} left
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--ink)] transition-all"
                      style={{
                        width: `${Math.min(100, (guest.used / Math.max(1, guest.limit)) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)] pt-0.5">
                    <span>Toggle rail</span>
                    <kbd className="font-mono-num rounded-[5px] border border-[var(--border)] px-1.5 py-0.5 text-[10px]">
                      [
                    </kbd>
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
              className="hidden lg:flex items-center justify-center py-1.5 rounded-[10px] border border-[var(--border-soft)] bg-[var(--surface)] font-mono-num text-[10.5px] font-medium text-[var(--muted)]"
            >
              {authUser ? authUser.walletChain.slice(0, 3) : `${guest.remaining}/3`}
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Announcement Strip */}
        <div className="border-b border-[var(--border-soft)] bg-[var(--surface)]/70">
          <div className="wrap h-9 flex items-center justify-center gap-2.5 text-[12px] text-[var(--muted)]">
            <span className="font-semibold text-[var(--ink)]">AVT</span>
            <span>Ask · Verify · Trust</span>
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono-num text-[10.5px] text-[var(--ink)]">
              <CoinMarketCapLogo size={13} />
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

        {/* Sticky Main Header */}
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
                <ChevronsRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <Link
                href="/"
                className="flex items-center gap-2 shrink-0 group"
                aria-label="AVT Ask Verify Trust"
              >
                <AvtLogo
                  size={34}
                  rounded="rounded-[10px]"
                  className="transition-transform duration-150 group-hover:scale-105"
                />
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

            {/* Right Controls: Search Pill · Wallet Hover Icon · Theme Toggle · Profile Avatar · White Pill CTA */}
            <div className="flex items-center gap-2 shrink-0">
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

              {/* Wallet Icon Button (hover shows Connect Both EVM & Solana Wallets) */}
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
                      <span className="flex items-center gap-2.5">
                        <span className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] inline-flex items-center justify-center">
                          <MetaMaskLogo size={15} />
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
                      <span className="flex items-center gap-2.5">
                        <span className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] inline-flex items-center justify-center">
                          <PhantomLogo size={15} />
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

              {/* Profile Avatar Dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-label="Account profile menu"
                  aria-expanded={profileOpen}
                  className="relative h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] inline-flex items-center justify-center transition-colors cursor-pointer p-0"
                >
                  <Avatar
                    size="md"
                    color={avatarColor}
                    initials={avatarInitials}
                    aria-label={
                      authUser
                        ? `${authUser.walletChain} wallet profile`
                        : "Guest profile"
                    }
                  />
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
                      <Avatar
                        size="lg"
                        color={avatarColor}
                        initials={avatarInitials}
                        aria-label={
                          authUser
                            ? `${authUser.walletChain} wallet profile`
                            : "Guest profile"
                        }
                      />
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
                          <span className="text-[var(--muted)]">Questions asked</span>
                          <span className="font-mono-num font-semibold text-[var(--ink)]">
                            {authUser.queryCount}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Link
                            href="/profile"
                            onClick={() => setProfileOpen(false)}
                            className="inline-flex items-center gap-2 rounded-[11px] px-3 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                          >
                            <User className="h-4 w-4" />
                            My Profile &amp; Searches
                          </Link>
                          <Link
                            href="/login"
                            onClick={() => setProfileOpen(false)}
                            className="inline-flex items-center gap-2 rounded-[11px] px-3 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
                          >
                            <Wallet className="h-4 w-4" />
                            Switch / Manage Wallet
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
                          Guests get 3 free questions to try AVT. Connect your
                          EVM or Solana wallet to save your watchlist and keep
                          asking.
                        </p>
                        <Link
                          href="/login"
                          className="button primary w-full !min-h-[36px] !py-1.5 text-[13px]"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Connect Wallet
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Primary Animate UI Liquid Research CTA */}
              <div className="hidden sm:inline-flex">
                <ResearchButton
                  href="/research"
                  size="sm"
                  className="h-9 px-4 text-[13px]"
                >
                  Ask AVT
                </ResearchButton>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1">{children}</main>

        {/* Minimal Footer */}
        <footer className="border-t border-[var(--border-soft)] py-7 mt-12">
          <div className="wrap flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-[var(--muted)]">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-display font-semibold text-[var(--ink)]"
            >
              <AvtLogo size={24} rounded="rounded-[7px]" />
              <span>AVT</span>
              <span className="font-sans font-normal text-[var(--muted)]">
                Ask · Verify · Trust
              </span>
            </Link>

            <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-5">
              {NAVIGATION.map(({ label, href }) => (
                <Link000
                  key={href}
                  href={href}
                  className="text-[12.5px] text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                >
                  {label}
                </Link000>
              ))}
            </nav>

            <span className="text-[12px] text-[var(--muted)]">
              © 2026 AVT · Research only, not financial advice.
            </span>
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
                placeholder="Search Bitcoin, ETH, HYPE, SOL, or any coin…"
                wrapperClassName="border-0 bg-transparent px-0 py-1 rounded-none flex-1 has-[:focus-visible]:outline-none"
                className="text-[15px]"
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
                      { label: "Bitcoin", symbol: "BTC", cmcId: 1, href: "/assets/1" },
                      { label: "Ethereum", symbol: "ETH", cmcId: 1027, href: "/assets/1027" },
                      { label: "Hyperliquid", symbol: "HYPE", cmcId: 32196, href: "/assets/32196" },
                      { label: "Solana", symbol: "SOL", cmcId: 5426, href: "/assets/5426" },
                    ].map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSearchOpen(false)}
                        className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                      >
                        <TokenLogo cmcId={item.cmcId} symbol={item.symbol} size={18} />
                        {item.label} ({item.symbol})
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
                          <span className="flex items-center gap-2.5">
                            <TokenLogo cmcId={c.cmcId} symbol={c.symbol} size={22} />
                            <span>
                              <span className="font-medium text-[var(--ink)]">
                                {c.name}
                              </span>{" "}
                              <span className="font-mono-num text-[12.5px] text-[var(--muted)]">
                                {c.symbol}
                              </span>
                            </span>
                          </span>
                          <span className="font-mono-num text-[12px] text-[var(--muted-dark)]">
                            Rank #{c.rank ?? "N/A"} · CMC #{c.cmcId}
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
      {/* Global Floating Talk to VERA Voice Studio */}
      <VeraVoiceDock />
    </div>
  );
}
