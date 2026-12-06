"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const NAVIGATION = [
  ["Overview", "/"],
  ["Research", "/research"],
  ["Compare", "/compare"],
  ["Evidence", "/evidence"],
  ["Watchlist", "/watchlist"],
] as const;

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

export function VerityGlyph({ size = 26 }: { size?: number }) {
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
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18.5" cy="16.5" r="2" fill="#8fd3f4" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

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
    <div className="portfolio">
      {/* Floating centered frosted-glass pill tabs from template */}
      <nav className="tabs" aria-label="Main navigation">
        {NAVIGATION.map(([label, href]) => {
          const isCurrent =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <main className="flex-1">{children}</main>

      {/* Minimal 3-column footer matching template */}
      <footer className="footer">
        <div className="wrap footer-grid">
          <div className="footer-about">
            <Link className="identity" href="/">
              <span className="identity-mark">
                <VerityGlyph size={16} />
              </span>
              Verity Markets
            </Link>
            <p className="intro">
              Evidence-backed crypto market research powered by CoinMarketCap
              IDs, Gemini tool calling, and deterministic decimal.js arithmetic.
            </p>
            <span className="copyright">
              Verity Markets (AVT) · 2026 ·{" "}
              {isLiveCmc ? "Connected to live CoinMarketCap API" : "Demo fixture mode"}
              {" · "}Not investment advice.
            </span>
          </div>

          <div>
            <h2>Workspace</h2>
            <div className="footer-links">
              {NAVIGATION.map(([label, href]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h2>Provenance</h2>
            <div className="footer-links">
              <span>CoinMarketCap Pro API</span>
              <span>Gemini Interactions API</span>
              <span>Backend decimal.js</span>
              <span>PostgreSQL + Prisma</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
