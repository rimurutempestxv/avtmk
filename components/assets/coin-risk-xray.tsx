"use client";

import { useMemo } from "react";
import { ShieldAlert, ShieldCheck, Shield } from "lucide-react";
import { MagicCard } from "@/components/ui/magic-card";
import { ListenButton } from "@/components/voice/listen-button";
import {
  computeCoinRiskXray,
  type RiskLevel,
} from "@/src/modules/assets/risk-xray";
import type {
  AssetProfileInfo,
  AssetQuote,
  HistoricalQuotePoint,
} from "@/src/shared/types";

const LEVEL_STYLES: Record<
  RiskLevel,
  { badge: string; bar: string; icon: typeof ShieldCheck }
> = {
  CALM: {
    badge:
      "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500",
    icon: ShieldCheck,
  },
  MODERATE: {
    badge:
      "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
    icon: Shield,
  },
  HIGH_RISK: {
    badge:
      "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    bar: "bg-rose-500",
    icon: ShieldAlert,
  },
};

export function CoinRiskXrayCard({
  quote,
  info,
  points,
}: {
  quote: AssetQuote;
  info?: AssetProfileInfo | null;
  points?: HistoricalQuotePoint[];
}) {
  const report = useMemo(
    () => computeCoinRiskXray({ quote, info, points }),
    [quote, info, points]
  );

  const tone = LEVEL_STYLES[report.level];
  const LevelIcon = tone.icon;

  return (
    <MagicCard className="rounded-[24px]">
      <div className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold ${tone.badge}`}
              >
                <LevelIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {report.levelLabel} · {report.overallScore}/100
              </span>
              <span className="font-mono-num text-[11px] text-[var(--muted)]">
                5-Check Safety &amp; Risk X-Ray
              </span>
            </div>
            <h2 className="font-display text-[19px] font-semibold text-[var(--ink)] m-0">
              {quote.name} Beginner Health Check
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[var(--muted-dark)] m-0 max-w-2xl">
              {report.summary}
            </p>
          </div>

          <ListenButton
            text={report.spokenSummary}
            label="Hear X-Ray"
          />
        </div>

        {/* 5 Transparent Checks */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {report.checks.map((chk) => {
            const cTone = LEVEL_STYLES[chk.status];
            return (
              <div
                key={chk.id}
                className="rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/55 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--ink)] leading-snug">
                      {chk.label}
                    </span>
                    <span className="font-mono-num text-[12px] font-bold text-[var(--ink)] shrink-0">
                      {chk.score}
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--border-soft)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${cTone.bar}`}
                      style={{ width: `${Math.max(6, chk.score)}%` }}
                    />
                  </div>

                  <p className="text-[11.5px] leading-snug text-[var(--muted)] m-0">
                    {chk.explanation}
                  </p>
                </div>

                <span className="font-mono-num text-[11px] text-[var(--muted-dark)] pt-1 border-t border-[var(--border-soft)]">
                  {chk.metricBadge}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </MagicCard>
  );
}
