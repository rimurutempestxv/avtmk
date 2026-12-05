"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Loader2,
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
  "Compare BTC, ETH, and SOL over the last 90 days and flag statistical volume anomalies.",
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
    <div className="vm-wrap py-12 lg:py-16 space-y-10">
      <div className="vm-enter-1 max-w-[64ch] space-y-3">
        <h1 className="font-display text-[36px] sm:text-[48px] leading-[1.06] tracking-[-0.035em] text-[var(--p-ink)] m-0">
          AI market research workbench
        </h1>
        <p className="text-[16px] text-[var(--p-muted)] m-0">
          Gemini selects approved CoinMarketCap tools and writes the summary
          only after backend decimal.js calculations and evidence validation
          complete.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          <section className="vm-panel p-6 space-y-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="research-question"
                  className="block text-[14px] font-medium text-[var(--p-ink)]"
                >
                  Market question
                </label>
                <textarea
                  id="research-question"
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Compare BTC and ETH over the last 30 days. Which performed better?"
                  className="vm-input !min-h-[104px] resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {EXAMPLE_QUESTIONS.map((ex, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setQuestion(ex);
                        researchMutation.mutate(ex);
                      }}
                      className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-3 min-h-[36px] text-[13px] font-medium text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)] transition-colors"
                    >
                      Prompt {idx + 1}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={researchMutation.isPending || !question.trim()}
                  className="vm-btn vm-btn-primary w-full sm:w-auto"
                >
                  {researchMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Verifying data…
                    </>
                  ) : (
                    <>
                      Run research
                      <ArrowRight className="h-4 w-4 m-arrow" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </form>

            {researchMutation.isError && (
              <div
                role="alert"
                className="rounded-[4px] border border-[#d47a72]/50 bg-[#d47a72]/12 p-3.5 text-[14px] text-[#e5a29c] flex items-center gap-2.5"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {(researchMutation.error as Error).message}
              </div>
            )}
          </section>

          {activeReport && (
            <div className="space-y-6">
              <section className="vm-panel p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[var(--p-line)]">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono-num text-[14px] text-[var(--p-accent)]">
                        {activeReport.researchId}
                      </span>
                      <DataModeBadge mode={activeReport.dataMode} />
                      <span className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-0.5 text-[13px] font-mono-num text-[var(--p-muted)]">
                        {activeReport.status}
                      </span>
                    </div>
                    <h2 className="font-display text-[24px] leading-snug text-[var(--p-ink)] m-0">
                      {activeReport.question}
                    </h2>
                    <p className="font-mono-num text-[13px] text-[var(--p-muted)] m-0">
                      {formatIsoShort(activeReport.generatedAt)} · Model:{" "}
                      {activeReport.model} · Currency:{" "}
                      {activeReport.scope.currency}
                      {activeReport.scope.periodDays
                        ? ` · ${activeReport.scope.periodDays}d window`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                    Executive summary
                  </h3>
                  <p className="text-[16px] leading-[1.65] text-[var(--p-ink)] max-w-[64ch] m-0">
                    {activeReport.executiveSummary}
                  </p>
                </div>

                {activeReport.scope.assets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="text-[var(--p-muted)]">Resolved scope:</span>
                    {activeReport.scope.assets.map((a) => (
                      <span
                        key={a.cmcId}
                        className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 font-mono-num text-[var(--p-ink)]"
                      >
                        {a.name} ({a.symbol}) · CMC #{a.cmcId}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 space-y-2">
                  <p className="text-[13px] font-medium text-[var(--p-muted)] m-0">
                    Execution stages
                  </p>
                  <StageTimeline stages={activeReport.stageHistory} />
                </div>
              </section>

              {activeReport.comparison && (
                <NormalizedComparisonChart report={activeReport.comparison} />
              )}

              <section className="vm-panel p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-[22px] text-[var(--p-ink)] m-0">
                    Validated findings ({activeReport.findings.length})
                  </h3>
                  <span className="text-[13px] text-[var(--p-muted)]">
                    Open any finding to inspect endpoints, timestamps, and
                    formulas.
                  </span>
                </div>

                <div className="space-y-3">
                  {activeReport.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className="rounded-[6px] border border-[var(--p-line)] bg-[var(--p-bg)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ClassificationBadge
                            classification={finding.classification}
                          />
                          <span className="font-mono-num text-[13px] text-[var(--p-muted)]">
                            {finding.id}
                          </span>
                          {finding.evidenceIds.map((evId) => (
                            <span
                              key={evId}
                              className="font-mono-num text-[13px] rounded-[4px] bg-[var(--p-surface)] border border-[var(--p-line)] px-2 py-0.5 text-[var(--p-accent)]"
                            >
                              {evId}
                            </span>
                          ))}
                        </div>
                        <p className="text-[16px] leading-relaxed text-[var(--p-ink)] max-w-[60ch] m-0">
                          {finding.statement}
                        </p>
                        {finding.limitations && (
                          <p className="text-[14px] text-[#e3c98a] m-0">
                            Note: {finding.limitations}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedFinding(finding)}
                        className="vm-btn vm-btn-secondary shrink-0"
                      >
                        <ShieldCheck className="h-4 w-4 text-[var(--p-accent)]" aria-hidden="true" />
                        Inspect evidence
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {activeReport.calculations.length > 0 && (
                <section className="vm-panel overflow-hidden">
                  <div className="px-6 py-4 border-b border-[var(--p-line)]">
                    <h3 className="font-display text-[20px] text-[var(--p-ink)] m-0">
                      Backend calculations (decimal.js)
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[14px]">
                      <thead>
                        <tr className="border-b border-[var(--p-line)] bg-[var(--p-bg)] text-[13px] text-[var(--p-muted)] font-medium">
                          <th className="py-3 px-5">ID</th>
                          <th className="py-3 px-5">Asset</th>
                          <th className="py-3 px-5">Metric</th>
                          <th className="py-3 px-5">Value</th>
                          <th className="py-3 px-5">Formula</th>
                          <th className="py-3 px-5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--p-line)] font-mono-num">
                        {activeReport.calculations.map((calc) => (
                          <tr key={calc.id ?? calc.metric}>
                            <td className="py-3 px-5 text-[var(--p-accent)]">
                              {calc.id}
                            </td>
                            <td className="py-3 px-5 text-[var(--p-ink)]">
                              {calc.assetSymbol ?? "Pair"}
                            </td>
                            <td className="py-3 px-5 text-[var(--p-muted)]">
                              {calc.metric}
                            </td>
                            <td className="py-3 px-5 text-[var(--p-ink)] font-medium">
                              {calc.value ?? "N/A"} {calc.unit}
                            </td>
                            <td className="py-3 px-5 text-[13px] text-[var(--p-muted)]">
                              {calc.formula}
                            </td>
                            <td className="py-3 px-5 font-sans">
                              <ClassificationBadge classification={calc.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="vm-panel p-6 space-y-3">
                  <h3 className="font-display text-[18px] text-[var(--p-ink)] m-0">
                    Methodology
                  </h3>
                  <p className="text-[15px] leading-relaxed text-[var(--p-muted)] m-0">
                    {activeReport.methodology}
                  </p>
                  {activeReport.nextQuestion && (
                    <div className="pt-3 border-t border-[var(--p-line)] space-y-1.5">
                      <p className="text-[13px] text-[var(--p-muted)] m-0">
                        Follow-up question:
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuestion(activeReport.nextQuestion!);
                          researchMutation.mutate(activeReport.nextQuestion!);
                        }}
                        className="text-left text-[14px] text-[var(--p-accent)] hover:text-[var(--p-ink)] bg-transparent border-0 p-0 cursor-pointer"
                      >
                        → {activeReport.nextQuestion}
                      </button>
                    </div>
                  )}
                </div>

                <div className="vm-panel p-6 space-y-3">
                  <h3 className="font-display text-[18px] text-[#e3c98a] m-0">
                    Limitations and uncertainty
                  </h3>
                  {activeReport.limitations.length === 0 ? (
                    <p className="text-[15px] text-[var(--p-muted)] m-0">
                      No missing observations or staleness flags reported.
                    </p>
                  ) : (
                    <ul className="list-disc pl-5 space-y-1.5 text-[15px] text-[var(--p-ink)] m-0">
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

        {/* Persisted Reports Rail */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="vm-panel p-5 space-y-4">
            <div className="flex items-center gap-2 text-[15px] font-medium text-[var(--p-ink)]">
              <Clock className="h-4 w-4 text-[var(--p-accent)]" aria-hidden="true" />
              Persisted research reports
            </div>

            {!historyQuery.data?.data?.reports?.length ? (
              <p className="text-[14px] text-[var(--p-muted)] m-0">
                Submit a market question to save a report and its evidence
                records to PostgreSQL.
              </p>
            ) : (
              <div className="space-y-2.5">
                {historyQuery.data.data.reports.map((rpt) => {
                  const isSelected = activeReport?.researchId === rpt.researchId;
                  return (
                    <button
                      key={rpt.researchId}
                      type="button"
                      onClick={() => {
                        setActiveReport(rpt);
                        setQuestion(rpt.question);
                      }}
                      className={`w-full text-left rounded-[6px] border p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[var(--p-accent)] bg-[#8fa68e]/10"
                          : "border-[var(--p-line)] bg-[var(--p-bg)] hover:border-[var(--p-line-strong)]"
                      }`}
                    >
                      <p className="font-mono-num text-[13px] text-[var(--p-accent)] m-0">
                        {rpt.researchId} · {rpt.findings.length} findings
                      </p>
                      <p className="text-[14px] text-[var(--p-ink)] line-clamp-2 mt-1 m-0">
                        {rpt.question}
                      </p>
                      <p className="font-mono-num text-[13px] text-[var(--p-muted)] mt-1.5 m-0">
                        {formatIsoShort(rpt.generatedAt)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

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
        <div className="vm-wrap py-16 text-[16px] text-[var(--p-muted)]">
          Loading AI research workbench…
        </div>
      }
    >
      <ResearchWorkbench />
    </Suspense>
  );
}
