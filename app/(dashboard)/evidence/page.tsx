"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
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

const FILTERS: Array<"ALL" | EvidenceClassification> = [
  "ALL",
  "VERIFIED",
  "RISK_SIGNAL",
  "REPORTED",
  "ESTIMATED",
  "UNAVAILABLE",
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
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-sky-400">
              Evidence Centre
            </p>
            <h1 className="text-xl font-semibold text-slate-100">
              Source &amp; Calculation Ledger
            </h1>
            <p className="text-xs text-slate-400">
              Audit every finding across persisted research reports with
              traceable CoinMarketCap endpoints, timestamps, and decimal.js
              formulas.
            </p>
          </div>
          <Link
            href="/research"
            className="rounded-md bg-sky-500 px-3.5 py-2 text-xs font-medium text-slate-950 hover:bg-sky-400"
          >
            New Research Job
          </Link>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded px-2.5 py-1 font-mono text-[11px] transition-colors ${
                filter === f
                  ? "bg-sky-500 text-slate-950 font-semibold"
                  : "border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {f.replace("_", " ")}
            </button>
          ))}
        </div>
      </section>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-8 text-center space-y-2">
          <ShieldCheck className="h-7 w-7 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-300">
            No matching findings recorded yet.
          </p>
          <p className="text-xs text-slate-500">
            Run an AI research report to inspect persisted evidence IDs,
            formulas, and CoinMarketCap snapshots here.
          </p>
        </div>
      ) : (
        <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-[#0b1120] text-slate-400 font-mono text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Classification</th>
                  <th className="py-2.5 px-4">Statement</th>
                  <th className="py-2.5 px-4">Evidence IDs</th>
                  <th className="py-2.5 px-4">Provenance</th>
                  <th className="py-2.5 px-4">Generated</th>
                  <th className="py-2.5 px-4 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map(({ report, finding }) => (
                  <tr
                    key={`${report.researchId}-${finding.id}`}
                    className="hover:bg-slate-800/40"
                  >
                    <td className="py-3 px-4 align-top">
                      <ClassificationBadge
                        classification={finding.classification}
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-200 max-w-md">
                      <p className="leading-relaxed">{finding.statement}</p>
                      <p className="font-mono text-[10px] text-slate-500 mt-1">
                        Job: {report.researchId}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-sky-300 align-top">
                      {finding.evidenceIds.join(", ") || "—"}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <DataModeBadge mode={report.dataMode} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-400 align-top">
                      {formatIsoShort(report.generatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right align-top">
                      <button
                        type="button"
                        onClick={() => setDrawerContext({ report, finding })}
                        className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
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
