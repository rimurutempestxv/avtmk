"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  FileSearch,
  Loader2,
  Send,
  ShieldCheck,
} from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import { formatIsoShort } from "@/components/ui/format";
import {
  ClassificationBadge,
  DataModeBadge,
  StageTimeline,
} from "@/components/ui/status-badges";
import type {
  ResearchFindingOutput,
  ResearchReportResponse,
} from "@/src/shared/types";

const EXAMPLE_QUESTIONS = [
  "Compare BTC and ETH over the last 30 days. Which performed better?",
  "Compare BTC, ETH, and SOL over the last 90 days and flag any statistical volume anomalies.",
  "Analyze Solana over the last 30 days including return and volume z-score.",
  "What is the current global crypto market cap and BTC dominance?",
];

function ResearchWorkbench() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialId = searchParams.get("id");
  const initialPrompt = searchParams.get("q") ?? "";

  const [question, setQuestion] = useState(
    initialPrompt || EXAMPLE_QUESTIONS[0]!
  );
  const [activeReport, setActiveReport] =
    useState<ResearchReportResponse | null>(null);
  const [selectedFinding, setSelectedFinding] =
    useState<ResearchFindingOutput | null>(null);

  const historyQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["research-history"],
    queryFn: async () => {
      const res = await fetch("/api/research?limit=10");
      return res.json();
    },
  });

  // Load report by URL ?id=... if navigated from Telegram or Evidence Ledger
  useEffect(() => {
    if (!initialId) return;
    fetch(`/api/research/${encodeURIComponent(initialId)}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          setActiveReport(json.data);
          setQuestion(json.data.question);
        }
      })
      .catch(() => {});
  }, [initialId]);

  const researchMutation = useMutation({
    mutationFn: async (q: string) => {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Research job failed");
      }
      return json.data as ResearchReportResponse;
    },
    onSuccess: (report) => {
      setActiveReport(report);
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || researchMutation.isPending) return;
    researchMutation.mutate(question.trim());
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-9 space-y-6">
        <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-sky-400">
              AI Market Research
            </p>
            <h1 className="text-xl font-semibold text-slate-100">
              Evidence-Backed Research Engine
            </h1>
            <p className="text-xs text-slate-400">
              Ask a market question. Assets resolve to CMC IDs, backend code
              computes all arithmetic via decimal.js, and every finding links to
              verifiable evidence records.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask e.g. Compare BTC and ETH over the last 30 days. Which performed better?"
              className="w-full rounded-md border border-slate-700 bg-[#0b1120] p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_QUESTIONS.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setQuestion(ex);
                      researchMutation.mutate(ex);
                    }}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-sky-500/50 hover:text-sky-300 transition-colors"
                  >
                    Example {idx + 1}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={researchMutation.isPending || !question.trim()}
                className="inline-flex items-center gap-2 rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
              >
                {researchMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying Signal...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Run Research
                  </>
                )}
              </button>
            </div>
          </form>

          {researchMutation.isError && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {(researchMutation.error as Error).message}
            </div>
          )}
        </section>

        {activeReport && (
          <div className="space-y-5">
            {/* Report Header & Stage Timeline */}
            <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs text-sky-400">
                      {activeReport.researchId}
                    </span>
                    <DataModeBadge mode={activeReport.dataMode} />
                    <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {activeReport.status}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-100">
                    {activeReport.question}
                  </h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    Generated: {formatIsoShort(activeReport.generatedAt)} ·
                    Engine: {activeReport.model} · Currency:{" "}
                    {activeReport.scope.currency}
                    {activeReport.scope.periodDays
                      ? ` · Window: ${activeReport.scope.periodDays}d`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Executive Summary
                </p>
                <p className="text-sm text-slate-100 leading-relaxed">
                  {activeReport.executiveSummary}
                </p>
              </div>

              {activeReport.scope.assets.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-400">Resolved Scope:</span>
                  {activeReport.scope.assets.map((a) => (
                    <span
                      key={a.cmcId}
                      className="rounded border border-slate-700 bg-[#0b1120] px-2 py-0.5 font-mono text-slate-200"
                    >
                      {a.name} ({a.symbol}) · CMC #{a.cmcId}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-1">
                <p className="text-[10px] font-mono uppercase text-slate-500 mb-1.5">
                  Job Lifecycle Stages
                </p>
                <StageTimeline stages={activeReport.stageHistory} />
              </div>
            </section>

            {/* Normalized Comparison Chart when multi-asset comparison exists */}
            {activeReport.comparison && (
              <NormalizedComparisonChart report={activeReport.comparison} />
            )}

            {/* Findings List with Evidence Inspection */}
            <section className="rounded-lg border border-slate-800 bg-[#111827] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  Verified Findings ({activeReport.findings.length})
                </h3>
                <span className="text-xs text-slate-400">
                  Click any finding to inspect source endpoint, timestamps &amp;
                  formula
                </span>
              </div>

              <div className="space-y-2.5">
                {activeReport.findings.map((finding) => (
                  <div
                    key={finding.id}
                    className="rounded-md border border-slate-800 bg-[#0b1120] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:border-sky-500/40 transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ClassificationBadge
                          classification={finding.classification}
                        />
                        <span className="font-mono text-[11px] text-slate-500">
                          {finding.id}
                        </span>
                        {finding.evidenceIds.map((evId) => (
                          <span
                            key={evId}
                            className="font-mono text-[10px] rounded bg-slate-800 px-1.5 py-0.5 text-sky-300"
                          >
                            {evId}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm text-slate-100 leading-relaxed">
                        {finding.statement}
                      </p>
                      {finding.limitations && (
                        <p className="text-xs text-amber-300/90">
                          Note: {finding.limitations}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFinding(finding)}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-800 shrink-0"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Inspect Evidence
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Authoritative Backend Calculations Table */}
            {activeReport.calculations.length > 0 && (
              <section className="rounded-lg border border-slate-800 bg-[#111827] overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Deterministic Backend Calculations (decimal.js)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-[#0b1120] text-slate-400 font-mono text-[11px]">
                      <tr>
                        <th className="py-2 px-4">ID</th>
                        <th className="py-2 px-4">Asset</th>
                        <th className="py-2 px-4">Metric</th>
                        <th className="py-2 px-4">Value</th>
                        <th className="py-2 px-4">Formula</th>
                        <th className="py-2 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono">
                      {activeReport.calculations.map((calc) => (
                        <tr key={calc.id ?? calc.metric}>
                          <td className="py-2 px-4 text-sky-300">{calc.id}</td>
                          <td className="py-2 px-4 text-slate-200">
                            {calc.assetSymbol ?? "Pair"}
                          </td>
                          <td className="py-2 px-4 text-slate-300">
                            {calc.metric}
                          </td>
                          <td className="py-2 px-4 text-slate-100 font-semibold">
                            {calc.value ?? "N/A"} {calc.unit}
                          </td>
                          <td className="py-2 px-4 text-slate-400">
                            {calc.formula}
                          </td>
                          <td className="py-2 px-4">
                            <ClassificationBadge classification={calc.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Methodology, Limitations & Next Question */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-2">
                <h3 className="text-xs font-mono uppercase text-slate-400">
                  Methodology
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {activeReport.methodology}
                </p>
                {activeReport.nextQuestion && (
                  <div className="pt-2 border-t border-slate-800">
                    <p className="text-[11px] text-slate-400 mb-1">
                      Suggested follow-up:
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestion(activeReport.nextQuestion!);
                        researchMutation.mutate(activeReport.nextQuestion!);
                      }}
                      className="text-left text-xs text-sky-400 hover:text-sky-300"
                    >
                      → {activeReport.nextQuestion}
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-2">
                <h3 className="text-xs font-mono uppercase text-amber-400">
                  Disclosed Limitations &amp; Uncertainty
                </h3>
                {activeReport.limitations.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No missing observations or staleness flags reported.
                  </p>
                ) : (
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
                    {activeReport.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Recent Persisted Reports Sidebar */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Clock className="h-4 w-4 text-sky-400" />
            Recent Research Jobs
          </div>
          {!historyQuery.data?.data?.reports?.length ? (
            <div className="text-xs text-slate-500 space-y-2 py-2">
              <FileSearch className="h-5 w-5 text-slate-600" />
              <p>
                Run your first research question to populate the persistent
                evidence ledger.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {historyQuery.data.data.reports.map((rpt) => (
                <button
                  key={rpt.researchId}
                  type="button"
                  onClick={() => {
                    setActiveReport(rpt);
                    setQuestion(rpt.question);
                  }}
                  className={`w-full text-left rounded-md border p-2.5 text-xs transition-colors ${
                    activeReport?.researchId === rpt.researchId
                      ? "border-sky-500/60 bg-sky-500/10"
                      : "border-slate-800 bg-[#0b1120] hover:border-slate-700"
                  }`}
                >
                  <p className="font-mono text-[10px] text-sky-400">
                    {rpt.researchId} · {rpt.findings.length} findings
                  </p>
                  <p className="text-slate-200 line-clamp-2 mt-0.5">
                    {rpt.question}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono mt-1">
                    {formatIsoShort(rpt.generatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      <EvidenceDrawer
        open={Boolean(selectedFinding)}
        onClose={() => setSelectedFinding(null)}
        finding={selectedFinding}
        evidence={activeReport?.evidence ?? []}
        calculations={activeReport?.calculations ?? []}
      />
    </div>
  );
}

export default function ResearchPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-slate-800 bg-[#111827] p-6 text-sm text-slate-400">
          Loading AI Research workbench...
        </div>
      }
    >
      <ResearchWorkbench />
    </Suspense>
  );
}
