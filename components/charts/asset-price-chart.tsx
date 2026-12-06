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
    <div className="card-surface p-6 space-y-4">
      <div className="space-y-1">
        <h3 className="text-[18px] font-medium tracking-[-0.4px] text-[#06121a] m-0">
          {symbol} daily price history ({days} days)
        </h3>
        <p className="text-[13px] text-[#777b7e] font-mono-num m-0">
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
              <linearGradient id="lightPriceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#1475aa" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#1475aa" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#eceef0" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fill: "#777b7e", fontSize: 12, fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "#e7e8e9" }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fill: "#777b7e", fontSize: 12, fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "#e7e8e9" }}
              tickLine={false}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatUsdCompact(v)}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#ffffff",
                border: "1px solid #e7e8e9",
                borderRadius: "14px",
                boxShadow: "0 8px 24px rgba(6, 18, 26, 0.08)",
                fontSize: "13px",
                fontFamily: "var(--font-mono)",
                color: "#06121a",
              }}
              formatter={(value: unknown) => [
                formatUsdCompact(typeof value === "number" ? value : null),
                `${symbol} (USD)`,
              ]}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke="#02121c"
              strokeWidth={2}
              fill="url(#lightPriceFill)"
              connectNulls={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
