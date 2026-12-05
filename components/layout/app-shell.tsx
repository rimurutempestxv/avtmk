"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bookmark,
  FileSearch,
  GitCompare,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Activity },
  { href: "/research", label: "AI Research", icon: FileSearch },
  { href: "/compare", label: "Compare", icon: GitCompare },
  { href: "/evidence", label: "Evidence Ledger", icon: ShieldCheck },
  { href: "/watchlist", label: "Watchlist & Alerts", icon: Bookmark },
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

  const isLiveCmc = Boolean(healthQuery.data?.data?.configured.coinmarketcap);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1120] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b1120]/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="h-7 w-7 rounded-md bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
              <BarChart3 className="h-4 w-4 text-sky-400" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                Verity Markets
              </span>
              <span className="text-[11px] text-slate-400">
                Know the market. Verify the signal.
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-slate-800 text-sky-300 border border-slate-700"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
                isLiveCmc
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-300"
              }`}
              title={
                isLiveCmc
                  ? "Connected to live CoinMarketCap Pro API"
                  : "No CMC_API_KEY configured — showing labeled deterministic demo fixtures"
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLiveCmc ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {isLiveCmc ? "LIVE CMC" : "DEMO FIXTURE"}
            </span>
          </div>
        </div>

        <nav className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium shrink-0 ${
                  isActive
                    ? "bg-slate-800 text-sky-300 border border-slate-700"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6">
        {children}
      </main>

      <footer className="border-t border-slate-800/80 py-4 text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>
            Verity Markets (AVT) · Evidence-backed cryptocurrency market
            research. Not investment advice.
          </span>
          <span className="font-mono text-[11px]">
            Provenance: CoinMarketCap Pro API · Arithmetic: backend decimal.js
          </span>
        </div>
      </footer>
    </div>
  );
}
