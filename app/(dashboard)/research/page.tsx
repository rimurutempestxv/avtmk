"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AlertCircle, Clock, Loader2, ShieldCheck } from "lucide-react";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import { VerityGlyph } from "@/components/layout/app-shell";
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
    <div>
      <header className="hero wrap">
        <div className="avatar">
          <VerityGlyph size={28} />
        </div>
        <h1>AI market research</h1>
        <p className="intro">
          Ask a market question in plain language. Gemini selects approved
          CoinMarketCap tools while backend decimal.js verifies every number.
        </p>
      </header>

      <div className="wrap grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="card-surface p-6 space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label
                  htmlFor="research-question"
                  className="block text-[13px] font-medium text-[#55545c]"
                >
                  Market question
                </label>
                <textarea
                  id="research-question"
                  rows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Compare BTC and ETH over the last 30 days. Which performed better?"
                  className="tpl-input !min-h-[100px] resize-y"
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
                      className="rounded-full border border-[#eaecef] bg-[#f0f1f3] px-3 py-1.5 text-[12px] font-medium text-[#55545c] hover:bg-[#e6e8eb] hover:text-[#06121a] transition-colors cursor-pointer"
                    >
                      Prompt {idx + 1}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={researchMutation.isPending || !question.trim()}
                  className="button primary w-full sm:w-auto"
                >
                  {researchMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Verifying signal…
                    </>
                  ) : (
                    "Run research"
                  )}
                </button>
              </div>
            </form>

            {researchMutation.isError && (
              <div
                role="alert"
                className="rounded-[14px] border border-[#f4c6cc] bg-[#fdf1f2] p-3.5 text-[14px] text-[#a82d3d] flex items-center gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {(researchMutation.error as Error).message}
              </div>
            )}
          </section>

          {activeReport && (
            <div className="space-y-6">
              <section className="card-surface p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#eaecef]">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-num text-[13px] font-medium text-[#1475aa]">
                        {activeReport.researchId}
                      </span>
                      <DataModeBadge mode={activeReport.dataMode} />
                      <span className="rounded-full border border-[#eaecef] bg-[#f0f1f3] px-2.5 py-0.5 text-[12px] font-mono-num text-[#55545c]">
                        {activeReport.status}
                      </span>
                    </div>
                    <h2 className="text-[22px] font-medium tracking-[-0.5px] text-[#06121a] m-0">
                      {activeReport.question}
                    </h2>
                    <p className="font-mono-num text-[12px] text-[#777b7e] m-0">
                      {formatIsoShort(activeReport.generatedAt)} · Model:{" "}
                      {activeReport.model} · Currency:{" "}
                      {activeReport.scope.currency}
                      {activeReport.scope.periodDays
                        ? ` · ${activeReport.scope.periodDays}d window`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[12px] font-medium text-[#777b7e] m-0">
                    Executive summary
                  </p>
                  <p className="text-[15px] leading-[1.65] text-[#06121a] m-0">
                    {activeReport.executiveSummary}
                  </p>
                </div>

                {activeReport.scope.assets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="text-[#777b7e]">Resolved scope:</span>
                    {activeReport.scope.assets.map((a) => (
                      <span
                        key={a.cmcId}
                        className="rounded-full border border-[#eaecef] bg-[#fafafa] px-3 py-1 font-mono-num text-[#06121a]"
                      >
                        {a.name} ({a.symbol}) · CMC #{a.cmcId}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-1 space-y-2">
                  <p className="text-[12px] font-medium text-[#777b7e] m-0">
                    Execution stages
                  </p>
                  <StageTimeline stages={activeReport.stageHistory} />
                </div>
              </section>

              {activeReport.comparison && (
                <NormalizedComparisonChart report={activeReport.comparison} />
              )}

              <section className="card-surface p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[18px] font-medium tracking-[-0.4px] text-[#06121a] m-0">
                    Validated findings ({activeReport.findings.length})
                  </h3>
                  <span className="text-[13px] text-[#777b7e]">
                    Click any finding to inspect endpoints, timestamps, and
                    formulas
                  </span>
                </div>

                <div className="space-y-3">
                  {activeReport.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className="rounded-[16px] border border-[#eaecef] bg-[#fafafa] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ClassificationBadge
                            classification={finding.classification}
                          />
                          <span className="font-mono-num text-[12px] text-[#777b7e]">
                            {finding.id}
                          </span>
                          {finding.evidenceIds.map((evId) => (
                            <span
                              key={evId}
                              className="font-mono-num text-[12px] rounded-full bg-white border border-[#eaecef] px-2.5 py-0.5 text-[#1475aa]"
                            >
                              {evId}
                            </span>
                          ))}
                        </div>
                        <p className="text-[15px] leading-relaxed text-[#06121a] m-0">
                          {finding.statement}
                        </p>
                        {finding.limitations && (
                          <p className="text-[13px] text-[#94580a] m-0">
                            Note: {finding.limitations}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedFinding(finding)}
                        className="button shrink-0 !py-2 !px-3.5"
                      >
                        <ShieldCheck
                          className="h-4 w-4 text-[#1475aa]"
                          aria-hidden="true"
                        />
                        Inspect evidence
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {activeReport.calculations.length > 0 && (
                <section className="card-surface overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#eaecef]">
                    <h3 className="text-[16px] font-medium text-[#06121a] m-0">
                      Backend calculations (decimal.js)
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[#eaecef] bg-[#fafafa] text-[12px] text-[#777b7e] font-medium">
                          <th className="py-3 px-5">ID</th>
                          <th className="py-3 px-4">Asset</th>
                          <th className="py-3 px-4">Metric</th>
                          <th className="py-3 px-4">Value</th>
                          <th className="py-3 px-4">Formula</th>
                          <th className="py-3 px-5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f1f3] font-mono-num">
                        {activeReport.calculations.map((calc) => (
                          <tr key={calc.id ?? calc.metric}>
                            <td className="py-3 px-5 text-[#1475aa]">
                              {calc.id}
                            </td>
                            <td className="py-3 px-4 text-[#06121a]">
                              {calc.assetSymbol ?? "Pair"}
                            </td>
                            <td className="py-3 px-4 text-[#62666a]">
                              {calc.metric}
                            </td>
                            <td className="py-3 px-4 text-[#06121a] font-medium">
                              {calc.value ?? "N/A"} {calc.unit}
                            </td>
                            <td className="py-3 px-4 text-[12px] text-[#777b7e]">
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

              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="card-surface p-6 space-y-2.5">
                  <h3 className="text-[15px] font-medium text-[#06121a] m-0">
                    Methodology
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#62666a] m-0">
                    {activeReport.methodology}
                  </p>
                  {activeReport.nextQuestion && (
                    <div className="pt-3 border-t border-[#f0f1f3] space-y-1">
                      <p className="text-[12px] text-[#777b7e] m-0">
                        Suggested follow-up:
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQuestion(activeReport.nextQuestion!);
                          researchMutation.mutate(activeReport.nextQuestion!);
                        }}
                        className="text-left text-[14px] font-medium text-[#1475aa] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                      >
                        → {activeReport.nextQuestion}
                      </button>
                    </div>
                  )}
                </div>

                <div className="card-surface p-6 space-y-2.5">
                  <h3 className="text-[15px] font-medium text-[#94580a] m-0">
                    Limitations and uncertainty
                  </h3>
                  {activeReport.limitations.length === 0 ? (
                    <p className="text-[14px] text-[#777b7e] m-0">
                      No missing observations or staleness flags reported.
                    </p>
                  ) : (
                    <ul className="list-disc pl-5 space-y-1 text-[14px] text-[#06121a] m-0">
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

        {/* Persisted Reports Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[#06121a]">
              <Clock className="h-4 w-4 text-[#1475aa]" aria-hidden="true" />
              Persisted research reports
            </div>

            {!historyQuery.data?.data?.reports?.length ? (
              <p className="text-[14px] text-[#777b7e] m-0">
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
                      className={`w-full text-left rounded-[14px] border p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[#1475aa] bg-[#eef7fc]"
                          : "border-[#eaecef] bg-[#fafafa] hover:bg-[#f0f1f3]"
                      }`}
                    >
                      <p className="font-mono-num text-[12px] text-[#1475aa] m-0">
                        {rpt.researchId} · {rpt.findings.length} findings
                      </p>
                      <p className="text-[14px] text-[#06121a] line-clamp-2 mt-1 m-0">
                        {rpt.question}
                      </p>
                      <p className="font-mono-num text-[12px] text-[#777b7e] mt-1.5 m-0">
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
        <div className="wrap hero text-[15px] text-[#777b7e]">
          Loading AI research workbench…
        </div>
      }
    >
      <ResearchWorkbench />
    </Suspense>
  );
}
