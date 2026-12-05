"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/research", label: "Research" },
  { href: "/compare", label: "Compare" },
  { href: "/evidence", label: "Evidence" },
  { href: "/watchlist", label: "Watchlist" },
];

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

function BrandMark({ dark = false }: { dark?: boolean }) {
  const stroke = dark ? "#1c1c1c" : "#f1f1ef";
  const accent = dark ? "#1c1c1c" : "#8fa68e";
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="3"
        stroke={stroke}
        strokeWidth="1.75"
      />
      <path
        d="M7 9.5L11.2 15.5L17 8.5"
        stroke={accent}
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const healthQuery = useQuery<HealthResponse>({
    queryKey: ["health"],
    queryFn: async () => {
      const res = await fetch("/api/health");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const configured = healthQuery.data?.data?.configured;
  const isLiveCmc = Boolean(configured?.coinmarketcap);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--p-bg)] text-[var(--p-ink)]">
      {/* Opaque fixed header: same at every scroll depth, 1px hairline */}
      <header
        className="fixed top-0 inset-x-0 z-40 bg-[var(--p-bg)] border-b border-[var(--p-line)]"
        style={{ height: "var(--nav-h)" }}
      >
        <div className="vm-wrap h-full flex items-center justify-between gap-6">
          <a className="skip-link" href="#main-content">
            Skip to content
          </a>

          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[var(--p-ink)] no-underline shrink-0"
            onClick={() => setMenuOpen(false)}
          >
            <BrandMark />
            <span className="font-display text-[20px] leading-none">
              Verity Markets
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className="vm-nav-link"
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <span
              className="hidden sm:inline-flex items-center gap-2 rounded-[4px] border border-[var(--p-line)] bg-[var(--p-surface)] px-3 h-9 text-[13px] font-medium text-[var(--p-muted)]"
              title={
                isLiveCmc
                  ? "Connected to live CoinMarketCap Pro API"
                  : "Demo fixture mode active"
              }
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: isLiveCmc ? "var(--p-accent)" : "var(--p-warn)",
                }}
              />
              {isLiveCmc ? "Live CMC" : "Demo fixture"}
            </span>

            <Link
              href="/research"
              className="vm-btn vm-btn-primary hidden sm:inline-flex"
            >
              Run research
              <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="vm-btn vm-btn-secondary lg:hidden !px-0 w-11 h-11"
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile full-screen navigation sheet */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-[var(--p-bg)] lg:hidden flex flex-col justify-between px-6 pb-8"
          style={{ paddingTop: "calc(var(--nav-h) + 24px)" }}
        >
          <nav aria-label="Mobile navigation" className="divide-y divide-[var(--p-line)]">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between min-h-[56px] text-[20px] font-display text-[var(--p-ink)] no-underline"
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="h-2 w-2 rounded-full bg-[var(--p-accent)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="space-y-3 pt-6 border-t border-[var(--p-line)]">
            <Link
              href="/research"
              onClick={() => setMenuOpen(false)}
              className="vm-btn vm-btn-primary w-full"
            >
              Run research
              <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
            </Link>
            <p className="text-[13px] text-[var(--p-muted)]">
              Data source: {isLiveCmc ? "CoinMarketCap Pro API (live)" : "Demo fixtures"}
            </p>
          </div>
        </div>
      )}

      {/* Main content padded cleanly below fixed header */}
      <main
        id="main-content"
        className="flex-1"
        style={{ paddingTop: "var(--nav-h)" }}
      >
        {children}
      </main>

      {/* Pale warm concrete contrast closing band + footer (charcoal-room-sage spec) */}
      <footer className="mt-20 bg-[var(--p-inv-bg)] text-[var(--p-inv-ink)] border-t border-[var(--p-inv-line)]">
        <div className="vm-wrap py-16 lg:py-20 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pb-12 border-b border-[var(--p-inv-line)]">
            <div className="lg:col-span-8 space-y-3">
              <h2 className="font-display text-[32px] sm:text-[42px] leading-[1.08] tracking-[-0.035em] text-[var(--p-inv-ink)]">
                Verify every market claim before acting on it.
              </h2>
              <p className="text-[16px] text-[var(--p-inv-muted)] max-w-[54ch]">
                CoinMarketCap IDs, backend decimal arithmetic, and persisted
                source snapshots — shared across the web app and Telegram.
              </p>
            </div>
            <div className="lg:col-span-4 lg:flex lg:justify-end">
              <Link href="/research" className="vm-btn vm-btn-inv w-full sm:w-auto">
                Run research
                <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 text-[14px]">
            <div className="lg:col-span-5 space-y-3">
              <div className="inline-flex items-center gap-2.5">
                <BrandMark dark />
                <span className="font-display text-[20px]">Verity Markets</span>
              </div>
              <p className="text-[var(--p-inv-muted)] max-w-[40ch] leading-relaxed">
                Evidence-backed cryptocurrency research assistant built for the
                CoinMarketCap API Hackathon. Market data is informational only
                and is not investment advice.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-2.5">
              <h3 className="text-[13px] font-medium text-[var(--p-inv-muted)]">
                Workspace
              </h3>
              <ul className="space-y-2 list-none p-0 m-0">
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-[var(--p-inv-ink)] hover:underline no-underline font-medium"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 space-y-2.5">
              <h3 className="text-[13px] font-medium text-[var(--p-inv-muted)]">
                Architecture provenance
              </h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                <div>
                  <dt className="text-[13px] text-[var(--p-inv-muted)]">
                    Market data
                  </dt>
                  <dd className="font-medium m-0">CoinMarketCap Pro API</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[var(--p-inv-muted)]">
                    Arithmetic
                  </dt>
                  <dd className="font-medium m-0">Backend decimal.js</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[var(--p-inv-muted)]">
                    Agent runtime
                  </dt>
                  <dd className="font-medium m-0">Gemini Interactions API</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[var(--p-inv-muted)]">
                    Persistence
                  </dt>
                  <dd className="font-medium m-0">PostgreSQL + Prisma</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="pt-6 border-t border-[var(--p-inv-line)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px] text-[var(--p-inv-muted)]">
            <span>Verity Markets (AVT) · 2026</span>
            <span>
              Market data via CoinMarketCap. Product names and logos are
              trademarks of their owners.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
