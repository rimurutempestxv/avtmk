"use client";

import { useState } from "react";

export function TokenLogo({
  cmcId,
  symbol,
  size = 24,
  className = "",
}: {
  cmcId: number;
  symbol: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !Number.isInteger(cmcId) || cmcId <= 0) {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)) }}
        className={`inline-flex items-center justify-center rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] font-mono-num font-bold text-[var(--ink)] shrink-0 select-none ${className}`}
      >
        {symbol.slice(0, 3).toUpperCase()}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${cmcId}.png`}
      alt={`${symbol} logo`}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover shrink-0 bg-[var(--surface-elevated)] ${className}`}
    />
  );
}
