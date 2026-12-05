"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ComparisonReport } from "@/src/shared/types";

// Restrained charcoal-room-sage chart palette (zero violet/neon)
const LINE_COLORS = ["#8fa68e", "#f1f1ef", "#d4b46a", "#7ca3c4", "#d47a72"];

export function NormalizedComparisonChart({
  report,
}: {
  report: ComparisonReport;
}) {
  const chartData = report.normalizedSeries.map((pt) => ({
    date: pt.timestamp.slice(0, 10),
    ...pt.values,
  }));

  return (
    <div className="vm-panel p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div className="space-y-1">
          <h3 className="font-display text-[20px] leading-snug text-[var(--p-ink)]">
            Normalized performance index (base 100)
          </h3>
          <p className="text-[14px] text-[var(--p-muted)] font-mono-num">
            {report.periodStart.slice(0, 10)} to {report.periodEnd.slice(0, 10)} ·
            USD · CoinMarketCap ({report.dataMode === "LIVE" ? "Live" : "Demo fixture"})
          </p>
        </div>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
          >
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
              formatter={(value: unknown, name: string) => [
                typeof value === "number" ? value.toFixed(2) : "N/A",
                name,
              ]}
            />
            <Legend
              wrapperStyle={{
                fontSize: "13px",
                fontFamily: "var(--font-mono)",
                paddingTop: "8px",
              }}
            />
            {report.assets.map((asset, i) => (
              <Line
                key={asset.cmcId}
                type="monotone"
                dataKey={asset.symbol}
                name={`${asset.symbol} (#${asset.cmcId})`}
                stroke={LINE_COLORS[i % LINE_COLORS.length]}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
