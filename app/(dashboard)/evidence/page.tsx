"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import { VerityGlyph } from "@/components/layout/app-shell";
import { formatIsoShort } from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import {
  ClassificationBadge,
  DataModeBadge,
} from "@/components/ui/status-badges";
import type {
  EvidenceClassification,
  ResearchFindingOutput,
  ResearchReportResponse,
} from "@/src/shared/types";

const FILTERS: Array<{ id: "ALL" | EvidenceClassification; label: string }> = [
  { id: "ALL", label: "All findings" },
  { id: "VERIFIED", label: "Verified" },
  { id: "RISK_SIGNAL", label: "Risk signal" },
  { id: "REPORTED", label: "Reported" },
  { id: "ESTIMATED", label: "Estimated" },
  { id: "UNAVAILABLE", label: "Unavailable" },
];

export default function EvidencePage() {
  const [filter, setFilter] = useState<"ALL" | EvidenceClassification>("ALL");
  const [drawerContext, setDrawerContext] = useState<{
    report: ResearchReportResponse;
    finding: ResearchFindingOutput;
  } | null>(null);

  const reportsQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["evidence-ledger-reports"],
    queryFn: async () => {
      const res = await fetch("/api/research?limit=25");
      return res.json();
    },
  });

  const reports = reportsQuery.data?.data?.reports ?? [];
  const rows = reports.flatMap((report) =>
    report.findings
      .filter((f) => filter === "ALL" || f.classification === filter)
      .map((finding) => ({ report, finding }))
  );

  return (
    <div>
      <header className="hero wrap">
        <div className="avatar">
          <VerityGlyph size={26} />
        </div>
        <h1>Evidence ledger</h1>
        <p className="intro">
          Audit every persisted finding alongside its CoinMarketCap endpoint,
          source timestamps, and deterministic decimal.js calculation inputs.
        </p>
        <div className="actions">
          <Link href="/research" className="button primary">
            Run new research
          </Link>
        </div>
      </header>

      <div className="wrap space-y-6">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer border ${
                filter === f.id
                  ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                  : "bg-[var(--surface)] text-[var(--muted-dark)] border-[var(--border)] hover:bg-[var(--surface-muted)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <MagicCard>
            <div className="p-12 text-center space-y-2.5">
              <ShieldCheck
                className="h-7 w-7 text-[var(--muted)] mx-auto"
                aria-hidden="true"
              />
              <p className="text-[16px] font-medium text-[var(--ink)] m-0">
                No matching findings recorded yet
              </p>
              <p className="text-[14px] text-[var(--muted)] m-0">
                Run an AI research report to inspect persisted evidence IDs,
                endpoints, and calculation formulas here.
              </p>
            </div>
          </MagicCard>
        ) : (
          <MagicCard>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-muted)]/60 text-[12px] text-[var(--muted)] font-medium">
                    <th className="py-3.5 px-6">Classification</th>
                    <th className="py-3.5 px-4">Statement</th>
                    <th className="py-3.5 px-4">Evidence IDs</th>
                    <th className="py-3.5 px-4">Source</th>
                    <th className="py-3.5 px-4">Generated</th>
                    <th className="py-3.5 px-6 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]">
                  {rows.map(({ report, finding }) => (
                    <tr
                      key={`${report.researchId}-${finding.id}`}
                      className="hover:bg-[var(--surface-muted)]/50 transition-colors"
                    >
                      <td className="py-4 px-6 align-top">
                        <ClassificationBadge
                          classification={finding.classification}
                        />
                      </td>
                      <td className="py-4 px-4 text-[var(--ink)] max-w-md">
                        <p className="leading-relaxed m-0">
                          {finding.statement}
                        </p>
                        <p className="font-mono-num text-[12px] text-[var(--muted)] mt-1.5 m-0">
                          Report {report.researchId}
                        </p>
                      </td>
                      <td className="py-4 px-4 font-mono-num text-[12px] text-[var(--accent)] align-top">
                        {finding.evidenceIds.join(", ") || "—"}
                      </td>
                      <td className="py-4 px-4 align-top">
                        <DataModeBadge mode={report.dataMode} />
                      </td>
                      <td className="py-4 px-4 font-mono-num text-[12px] text-[var(--muted)] align-top">
                        {formatIsoShort(report.generatedAt)}
                      </td>
                      <td className="py-4 px-6 text-right align-top">
                        <button
                          type="button"
                          onClick={() => setDrawerContext({ report, finding })}
                          className="button !py-1.5 !px-3.5 !min-h-0 text-[13px]"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </MagicCard>
        )}
      </div>

      <EvidenceDrawer
        open={Boolean(drawerContext)}
        onClose={() => setDrawerContext(null)}
        finding={drawerContext?.finding ?? null}
        evidence={drawerContext?.report.evidence ?? []}
        calculations={drawerContext?.report.calculations ?? []}
      />
    </div>
  );
}
