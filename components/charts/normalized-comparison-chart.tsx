"use client";

import { useTheme } from "next-themes";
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
import { MagicCard } from "@/components/ui/magic-card";
import type { ComparisonReport } from "@/src/shared/types";

const LIGHT_COLORS = ["#07131c", "#1475aa", "#0f8a5f", "#c97a16", "#c94a5a"];
const DARK_COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#fb7185"];

export function NormalizedComparisonChart({
  report,
}: {
  report: ComparisonReport;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS;

  const chartData = report.normalizedSeries.map((pt) => ({
    date: pt.timestamp.slice(0, 10),
    ...pt.values,
  }));

  const gridStroke = isDark ? "#232836" : "#eceef0";
  const axisStroke = isDark ? "#2c3242" : "#e7e8e9";
  const tickColor = isDark ? "#8b93a2" : "#6e747a";

  return (
    <MagicCard>
      <div className="p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
            Normalized performance index (base 100)
          </h3>
          <p className="text-[13px] text-[var(--muted)] font-mono-num m-0">
            {report.periodStart.slice(0, 10)} to {report.periodEnd.slice(0, 10)}{" "}
            · USD · CoinMarketCap (
            {report.dataMode === "LIVE" ? "Live" : "Demo fixture"})
          </p>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
            >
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
                  stroke={palette[i % palette.length]}
                  strokeWidth={2.2}
                  dot={false}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </MagicCard>
  );
}
