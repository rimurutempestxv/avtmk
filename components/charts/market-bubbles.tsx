"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPct, formatUsdCompact } from "@/components/ui/format";
import { TokenLogo } from "@/components/ui/token-logo";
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
 * Balanced non-overlapping organic packing layout for Top 20 large-cap crypto bubbles
 * (sized cleanly by market cap rank with BTC, ETH & HYPE prominently placed).
 */
const SLOTS: Array<{ left: number; top: number; size: number }> = [
  { left: 26, top: 38, size: 88 }, // #1 BTC
  { left: 53, top: 30, size: 78 }, // #2 ETH
  { left: 76, top: 35, size: 68 }, // #3
  { left: 41, top: 64, size: 66 }, // #4
  { left: 65, top: 62, size: 66 }, // #5 (HYPE anchored here if lower MC)
  { left: 14, top: 68, size: 60 }, // #6
  { left: 86, top: 64, size: 58 }, // #7
  { left: 10, top: 22, size: 56 }, // #8
  { left: 37, top: 14, size: 54 }, // #9
  { left: 69, top: 12, size: 52 }, // #10
  { left: 90, top: 16, size: 50 }, // #11
  { left: 26, top: 84, size: 50 }, // #12
  { left: 53, top: 86, size: 50 }, // #13
  { left: 76, top: 84, size: 48 }, // #14
  { left: 8, top: 46, size: 46 },  // #15
  { left: 93, top: 42, size: 46 }, // #16
  { left: 9, top: 87, size: 44 },  // #17
  { left: 91, top: 86, size: 44 }, // #18
  { left: 23, top: 12, size: 44 }, // #19
  { left: 53, top: 10, size: 42 }, // #20
];

export function MarketBubbles({ tokens }: { tokens: AssetQuote[] }) {
  const [hovered, setHovered] = useState<AssetQuote | null>(null);

  const ordered = (() => {
    const list = [...tokens];
    const hypeIdx = list.findIndex(
      (t) => t.cmcId === 32196 || t.symbol.toUpperCase() === "HYPE"
    );
    if (hypeIdx > 4) {
      const [hype] = list.splice(hypeIdx, 1);
      if (hype) list.splice(4, 0, hype);
    }
    return list.slice(0, SLOTS.length);
  })();

  const bubbles: PositionedBubble[] = ordered.map((token, idx) => {
    const slot = SLOTS[idx] ?? { left: 50, top: 50, size: 44 };
    return {
      token,
      size: slot.size,
      leftPct: slot.left,
      topPct: slot.top,
      floatDelay: Number(((idx * 0.28) % 2.6).toFixed(2)),
      floatDuration: Number((3.6 + (idx % 4) * 0.65).toFixed(2)),
    };
  });

  const active = hovered ?? bubbles[0]?.token ?? null;

  return (
    <div className="w-full space-y-3">
      {/* Interactive Top-20 Bubble Field */}
      <div
        className="relative w-full h-[320px] sm:h-[345px] rounded-[20px] bg-[var(--surface-elevated)]/70 border border-[var(--border)] overflow-hidden"
        onMouseLeave={() => setHovered(null)}
      >
        {bubbles.map(({ token, size, leftPct, topPct, floatDelay, floatDuration }) => {
          const pct = token.percentChange24h ?? 0;
          const isPositive = pct >= 0;
          const isLarge = size >= 72;
          const isMedium = size >= 56 && size < 72;
          const logoSize = isLarge ? 24 : isMedium ? 18 : 15;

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
              className={`avt-bubble-float absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex flex-col items-center justify-center text-center select-none transition-transform duration-200 hover:scale-115 hover:z-30 focus-visible:scale-115 focus-visible:z-30 ${
                isPositive
                  ? "bg-emerald-500/18 dark:bg-emerald-500/20 border border-emerald-500/70 text-emerald-700 dark:text-emerald-300 shadow-[inset_0_0_16px_rgba(16,185,129,0.24)] hover:bg-emerald-500/30"
                  : "bg-rose-500/18 dark:bg-rose-500/20 border border-rose-500/70 text-rose-700 dark:text-rose-300 shadow-[inset_0_0_16px_rgba(244,63,94,0.24)] hover:bg-rose-500/30"
              }`}
            >
              <TokenLogo
                cmcId={token.cmcId}
                symbol={token.symbol}
                size={logoSize}
                className="mb-0.5 ring-1 ring-black/10 dark:ring-white/15"
              />
              <span
                className={`font-display font-bold tracking-[-0.02em] leading-none text-[var(--ink)] ${
                  isLarge ? "text-[12px]" : isMedium ? "text-[10px]" : "text-[8.5px]"
                }`}
              >
                {token.symbol}
              </span>
              <span
                className={`font-mono-num font-semibold leading-tight ${
                  isLarge ? "text-[10.5px]" : isMedium ? "text-[9px]" : "text-[8px]"
                }`}
              >
                {formatPct(pct)}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Crisp Live Bubble Readout Bar with Token Logo */}
      {active && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] bg-[var(--surface-elevated)]/85 border border-[var(--border)] text-[12px]">
          <div className="flex items-center gap-2 min-w-0">
            <TokenLogo cmcId={active.cmcId} symbol={active.symbol} size={20} />
            <span className="font-medium text-[var(--ink)] truncate">
              {active.name}{" "}
              <span className="font-mono-num text-[var(--muted)]">
                {active.symbol}
              </span>
            </span>
          </div>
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
