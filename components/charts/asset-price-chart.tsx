"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatUsdCompact } from "@/components/ui/format";
import type { DataMode, HistoricalQuotePoint } from "@/src/shared/types";

export function AssetPriceChart({
  symbol,
  points,
  days,
  dataMode,
}: {
  symbol: string;
  points: HistoricalQuotePoint[];
  days: number;
  dataMode: DataMode;
}) {
  const data = points.map((p) => ({
    date: p.timestamp.slice(0, 10),
    price: p.priceUsd ? Number(p.priceUsd) : null,
  }));

  return (
    <div className="vm-panel p-6 space-y-4">
      <div className="space-y-1">
        <h3 className="font-display text-[20px] leading-snug text-[var(--p-ink)]">
          {symbol} daily price history ({days} days)
        </h3>
        <p className="text-[14px] text-[var(--p-muted)] font-mono-num">
          USD · CoinMarketCap ({dataMode === "LIVE" ? "Live" : "Demo fixture"})
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 10, right: 16, left: 8, bottom: 8 }}
          >
            <defs>
              <linearGradient id="sagePriceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8fa68e" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#8fa68e" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="rgba(241, 241, 239, 0.08)"
              strokeDasharray="2 4"
            />
            <XAxis
              dataKey="date"
              tick={{ fill: "#9a9b96", fontSize: 12, fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "rgba(241, 241, 239, 0.14)" }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fill: "#9a9b96", fontSize: 12, fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "rgba(241, 241, 239, 0.14)" }}
              tickLine={false}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatUsdCompact(v)}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#1c1c1c",
                border: "1px solid rgba(241, 241, 239, 0.22)",
                borderRadius: "4px",
                fontSize: "13px",
                fontFamily: "var(--font-mono)",
                color: "#f1f1ef",
              }}
              formatter={(value: unknown) => [
                formatUsdCompact(typeof value === "number" ? value : null),
                `${symbol} (USD)`,
              ]}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke="#8fa68e"
              strokeWidth={2}
              fill="url(#sagePriceFill)"
              connectNulls={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
