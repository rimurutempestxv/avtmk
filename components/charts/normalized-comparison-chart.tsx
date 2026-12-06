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

const LINE_COLORS = ["#02121c", "#1475aa", "#0f8a5f", "#c97a16", "#c94a5a"];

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
    <div className="card-surface p-6 space-y-4">
      <div className="space-y-1">
        <h3 className="text-[18px] font-medium tracking-[-0.4px] text-[#06121a] m-0">
          Normalized performance index (base 100)
        </h3>
        <p className="text-[13px] text-[#777b7e] font-mono-num m-0">
          {report.periodStart.slice(0, 10)} to {report.periodEnd.slice(0, 10)} ·
          USD · CoinMarketCap (
          {report.dataMode === "LIVE" ? "Live" : "Demo fixture"})
        </p>
      </div>

      <div className="h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
          >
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
                strokeWidth={2.2}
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
