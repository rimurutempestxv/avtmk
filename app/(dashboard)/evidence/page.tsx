"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import { formatIsoShort } from "@/components/ui/format";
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
    <div className="vm-wrap py-12 lg:py-16 space-y-8">
      <div className="vm-enter-1 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-[62ch] space-y-2">
          <h1 className="font-display text-[36px] sm:text-[48px] leading-[1.06] tracking-[-0.035em] text-[var(--p-ink)] m-0">
            Source and calculation ledger
          </h1>
          <p className="text-[16px] text-[var(--p-muted)] m-0">
            Audit every finding saved in PostgreSQL alongside its CoinMarketCap
            endpoint, timestamps, and deterministic calculation inputs.
          </p>
        </div>
        <Link href="/research" className="vm-btn vm-btn-primary shrink-0">
          Run research
          <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-[4px] min-h-[38px] px-3.5 text-[14px] font-medium transition-colors cursor-pointer ${
              filter === f.id
                ? "bg-[var(--p-accent)] text-[var(--p-accent-ink)] border border-[var(--p-accent)]"
                : "border border-[var(--p-line)] bg-[var(--p-surface)] text-[var(--p-muted)] hover:text-[var(--p-ink)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="vm-panel p-12 text-center space-y-3">
          <ShieldCheck
            className="h-7 w-7 text-[var(--p-muted)] mx-auto"
            aria-hidden="true"
          />
          <p className="text-[16px] text-[var(--p-ink)] m-0">
            No matching findings recorded yet.
          </p>
          <p className="text-[14px] text-[var(--p-muted)] m-0">
            Run a research report to inspect persisted evidence IDs, endpoints,
            and formulas here.
          </p>
        </div>
      ) : (
        <section className="vm-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead>
                <tr className="border-b border-[var(--p-line)] bg-[var(--p-bg)] text-[13px] text-[var(--p-muted)] font-medium">
                  <th className="py-3.5 px-5">Classification</th>
                  <th className="py-3.5 px-5">Statement</th>
                  <th className="py-3.5 px-5">Evidence IDs</th>
                  <th className="py-3.5 px-5">Source</th>
                  <th className="py-3.5 px-5">Generated</th>
                  <th className="py-3.5 px-5 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--p-line)]">
                {rows.map(({ report, finding }) => (
                  <tr
                    key={`${report.researchId}-${finding.id}`}
                    className="hover:bg-[var(--p-elevated)] transition-colors"
                  >
                    <td className="py-4 px-5 align-top">
                      <ClassificationBadge
                        classification={finding.classification}
                      />
                    </td>
                    <td className="py-4 px-5 text-[var(--p-ink)] max-w-md">
                      <p className="leading-relaxed m-0">{finding.statement}</p>
                      <p className="font-mono-num text-[13px] text-[var(--p-muted)] mt-1.5 m-0">
                        Report {report.researchId}
                      </p>
                    </td>
                    <td className="py-4 px-5 font-mono-num text-[13px] text-[var(--p-accent)] align-top">
                      {finding.evidenceIds.join(", ") || "—"}
                    </td>
                    <td className="py-4 px-5 align-top">
                      <DataModeBadge mode={report.dataMode} />
                    </td>
                    <td className="py-4 px-5 font-mono-num text-[13px] text-[var(--p-muted)] align-top">
                      {formatIsoShort(report.generatedAt)}
                    </td>
                    <td className="py-4 px-5 text-right align-top">
                      <button
                        type="button"
                        onClick={() => setDrawerContext({ report, finding })}
                        className="vm-btn vm-btn-secondary !min-h-[36px] !px-3 text-[13px]"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
