"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPct, formatUsdCompact } from "@/components/ui/format";
import type { AssetQuote } from "@/src/shared/types";

interface PositionedBubble {
  token: AssetQuote;
  size: number;
  leftPct: number;
  topPct: number;
  floatDelay: number;
  floatDuration: number;
}

/**
 * Deterministic organic packing layout for up to 9 large-cap bubbles
 * (sized proportionally by market cap rank while keeping zero overlap).
 */
const SLOTS: Array<{ left: number; top: number; size: number }> = [
  { left: 29, top: 44, size: 96 }, // #1 Largest (BTC)
  { left: 66, top: 34, size: 80 }, // #2 (ETH)
  { left: 53, top: 72, size: 70 }, // #3 (XRP / SOL / BNB)
  { left: 16, top: 78, size: 62 }, // #4
  { left: 84, top: 64, size: 64 }, // #5 (often HYPE or SOL)
  { left: 48, top: 18, size: 58 }, // #6
  { left: 12, top: 20, size: 56 }, // #7
  { left: 86, top: 20, size: 54 }, // #8
  { left: 72, top: 84, size: 52 }, // #9
];

export function MarketBubbles({ tokens }: { tokens: AssetQuote[] }) {
  const [hovered, setHovered] = useState<AssetQuote | null>(null);

  // Place BTC (#1), ETH (#2), HYPE (slot 4 if lower MC so it's always prominent!), and top MC tokens
  const ordered = (() => {
    const list = [...tokens];
    const hypeIdx = list.findIndex(
      (t) => t.cmcId === 32196 || t.symbol.toUpperCase() === "HYPE"
    );
    // Ensure HYPE always sits in a prominent visible slot (index 4 if currently beyond index 4)
    if (hypeIdx > 4) {
      const [hype] = list.splice(hypeIdx, 1);
      if (hype) list.splice(4, 0, hype);
    }
    return list.slice(0, SLOTS.length);
  })();

  const bubbles: PositionedBubble[] = ordered.map((token, idx) => {
    const slot = SLOTS[idx] ?? { left: 50, top: 50, size: 54 };
    return {
      token,
      size: slot.size,
      leftPct: slot.left,
      topPct: slot.top,
      floatDelay: (idx * 0.45) % 2.4,
      floatDuration: 4.2 + (idx % 3) * 0.9,
    };
  });

  const active = hovered ?? bubbles[0]?.token ?? null;

  return (
    <div className="w-full space-y-3">
      {/* Interactive Bubble Field */}
      <div
        className="relative w-full h-[235px] sm:h-[250px] rounded-[18px] bg-[var(--surface-elevated)]/65 border border-[var(--border)] overflow-hidden"
        onMouseLeave={() => setHovered(null)}
      >
        {bubbles.map(({ token, size, leftPct, topPct, floatDelay, floatDuration }) => {
          const pct = token.percentChange24h ?? 0;
          const isPositive = pct >= 0;
          const isLarge = size >= 76;
          const isSmall = size <= 56;

          return (
            <Link
              key={token.cmcId}
              href={`/assets/${token.cmcId}`}
              onMouseEnter={() => setHovered(token)}
              onFocus={() => setHovered(token)}
              aria-label={`${token.name} (${token.symbol}): ${formatPct(pct)} in 24h`}
              style={{
                width: `${size}px`,
                height: `${size}px`,
                left: `${leftPct}%`,
                top: `${topPct}%`,
                animationDelay: `${floatDelay}s`,
                animationDuration: `${floatDuration}s`,
              }}
              className={`avt-bubble-float absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex flex-col items-center justify-center text-center select-none transition-transform duration-200 hover:scale-110 hover:z-30 focus-visible:scale-110 focus-visible:z-30 ${
                isPositive
                  ? "bg-emerald-500/18 dark:bg-emerald-500/20 border border-emerald-500/65 text-emerald-700 dark:text-emerald-300 shadow-[inset_0_0_16px_rgba(16,185,129,0.22)] hover:bg-emerald-500/28"
                  : "bg-rose-500/18 dark:bg-rose-500/20 border border-rose-500/65 text-rose-700 dark:text-rose-300 shadow-[inset_0_0_16px_rgba(244,63,94,0.22)] hover:bg-rose-500/28"
              }`}
            >
              <span
                className={`font-display font-bold tracking-[-0.02em] leading-none text-[var(--ink)] ${
                  isLarge ? "text-[14px]" : isSmall ? "text-[10.5px]" : "text-[12px]"
                }`}
              >
                {token.symbol}
              </span>
              <span
                className={`font-mono-num font-semibold leading-tight mt-0.5 ${
                  isLarge ? "text-[11.5px]" : isSmall ? "text-[9.5px]" : "text-[10.5px]"
                }`}
              >
                {formatPct(pct)}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Crisp Live Bubble Readout Bar */}
      {active && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[12px] bg-[var(--surface-elevated)]/80 border border-[var(--border)] text-[12px]">
          <span className="font-medium text-[var(--ink)] truncate">
            {active.name}{" "}
            <span className="font-mono-num text-[var(--muted)]">
              {active.symbol}
            </span>
          </span>
          <div className="flex items-center gap-3 font-mono-num shrink-0">
            <span className="text-[var(--ink)]">
              {formatUsdCompact(active.priceUsd)}
            </span>
            <span className="text-[var(--muted)] hidden sm:inline">
              MC {formatUsdCompact(active.marketCapUsd)}
            </span>
            <span
              className="font-semibold"
              style={{
                color:
                  (active.percentChange24h ?? 0) >= 0
                    ? "var(--pos)"
                    : "var(--neg)",
              }}
            >
              {formatPct(active.percentChange24h)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
