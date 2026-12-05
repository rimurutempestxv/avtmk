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
    <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">
          {symbol} Historical Price ({days}d, USD)
        </h3>
        <p className="text-xs text-slate-400">
          Daily USD observations · Source: CoinMarketCap ({dataMode})
        </p>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
          >
            <defs>
              <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              minTickGap={24}
            />
            <YAxis
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              domain={["auto", "auto"]}
              tickFormatter={(v: number) => formatUsdCompact(v)}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                borderRadius: "8px",
                fontSize: "12px",
                color: "#f1f5f9",
              }}
              formatter={(value: unknown) => [
                formatUsdCompact(typeof value === "number" ? value : null),
                `${symbol} (USD)`,
              ]}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke="#38bdf8"
              strokeWidth={2}
              fill="url(#priceFill)"
              connectNulls={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
