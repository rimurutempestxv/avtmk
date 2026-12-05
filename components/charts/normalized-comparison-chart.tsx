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

const LINE_COLORS = ["#38bdf8", "#34d399", "#f59e0b", "#a78bfa", "#fb7185"];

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
    <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Normalized Performance Index (Base = 100)
          </h3>
          <p className="text-xs text-slate-400">
            Aligned UTC window: {report.periodStart.slice(0, 10)} to{" "}
            {report.periodEnd.slice(0, 10)} · Currency: USD · Source:
            CoinMarketCap ({report.dataMode})
          </p>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
          >
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              minTickGap={24}
            />
            <YAxis
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              domain={["auto", "auto"]}
              label={{
                value: "Index (100 = Start)",
                angle: -90,
                position: "insideLeft",
                fill: "#64748b",
                fontSize: 11,
              }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                borderRadius: "8px",
                fontSize: "12px",
                color: "#f1f5f9",
              }}
              formatter={(value: unknown, name: string) => [
                typeof value === "number" ? value.toFixed(2) : "N/A",
                name,
              ]}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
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
