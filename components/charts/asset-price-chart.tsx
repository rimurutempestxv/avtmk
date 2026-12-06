"use client";

import { useTheme } from "next-themes";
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
import { MagicCard } from "@/components/ui/magic-card";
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
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const data = points.map((p) => ({
    date: p.timestamp.slice(0, 10),
    price: p.priceUsd ? Number(p.priceUsd) : null,
  }));

  const gridStroke = isDark ? "#232836" : "#eceef0";
  const axisStroke = isDark ? "#2c3242" : "#e7e8e9";
  const tickColor = isDark ? "#8b93a2" : "#6e747a";
  const lineStroke = isDark ? "#38bdf8" : "#07131c";

  return (
    <MagicCard>
      <div className="p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
            {symbol} daily price history ({days} days)
          </h3>
          <p className="text-[13px] text-[var(--muted)] font-mono-num m-0">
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
                <linearGradient id="avtPriceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={isDark ? "#38bdf8" : "#1475aa"}
                    stopOpacity={0.24}
                  />
                  <stop
                    offset="95%"
                    stopColor={isDark ? "#38bdf8" : "#1475aa"}
                    stopOpacity={0.01}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tick={{
                  fill: tickColor,
                  fontSize: 12,
                  fontFamily: "var(--font-mono)",
                }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                tick={{
                  fill: tickColor,
                  fontSize: 12,
                  fontFamily: "var(--font-mono)",
                }}
                axisLine={{ stroke: axisStroke }}
                tickLine={false}
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => formatUsdCompact(v)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? "#12151d" : "#ffffff",
                  border: `1px solid ${axisStroke}`,
                  borderRadius: "14px",
                  boxShadow: "0 10px 28px rgba(0, 0, 0, 0.16)",
                  fontSize: "13px",
                  fontFamily: "var(--font-mono)",
                  color: isDark ? "#f1f4f8" : "#07131c",
                }}
                formatter={(value: unknown) => [
                  formatUsdCompact(typeof value === "number" ? value : null),
                  `${symbol} (USD)`,
                ]}
              />
              <Area
                type="monotone"
                dataKey="price"
                stroke={lineStroke}
                strokeWidth={2.2}
                fill="url(#avtPriceFill)"
                connectNulls={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </MagicCard>
  );
}
