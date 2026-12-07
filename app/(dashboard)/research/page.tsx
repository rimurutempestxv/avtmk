"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import {
  type SessionApiResponse,
  VerityGlyph,
} from "@/components/layout/app-shell";
import { formatIsoShort } from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import {
  ClassificationBadge,
  DataModeBadge,
  StageTimeline,
} from "@/components/ui/status-badges";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import type {
  ResearchFindingOutput,
  ResearchReportResponse,
} from "@/src/shared/types";

const EXAMPLE_QUESTIONS = [
  "Which sectors are gaining broad-based capital right now according to VERA?",
  "Which coins are showing unusual accumulation-like market behaviour with rising volume?",
  "Compare BTC and ETH over the last 30 days. Which performed better?",
  "Which emerging opportunities have the strongest supporting evidence right now?",
];

const RESEARCH_PHASES = [
  "Resolving CoinMarketCap IDs",
  "Fetching live quotes & history",
  "Computing decimal.js metrics",
  "Validating evidence lineage",
  "Synthesising verified report",
];

class ResearchApiError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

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
  const [runCount, setRunCount] = useState(0);

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });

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
      setRunCount((c) => c + 1);
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new ResearchApiError(
          json.error?.message ?? "Research job failed",
          json.error?.code
        );
      }
      return json.data as ResearchReportResponse;
    },
    onSuccess: (report) => {
      setActiveReport(report);
      queryClient.invalidateQueries({ queryKey: ["research-history"] });
      queryClient.invalidateQueries({ queryKey: ["auth-session"] });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ["auth-session"] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || researchMutation.isPending) return;
    researchMutation.mutate(question.trim());
  };

  const session = sessionQuery.data?.data;
  const authUser = session?.user ?? null;
  const guest = session?.guest ?? { used: 0, limit: 3, remaining: 3 };
  const isGuestLocked =
    !authUser &&
    (guest.remaining <= 0 ||
      (researchMutation.error instanceof ResearchApiError &&
        researchMutation.error.code === "GUEST_LIMIT_REACHED"));

  return (
    <div>
      <header className="hero wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="avatar">
            <VerityGlyph size={24} />
          </div>
          {authUser ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-[12px] font-mono-num font-medium text-emerald-700 dark:text-emerald-300">
              <Wallet className="h-3.5 w-3.5" />
              {authUser.walletChain}: {authUser.shortAddress} ·{" "}
              {authUser.queryCount} accounted queries
            </span>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-elevated)]"
            >
              <Wallet className="h-3.5 w-3.5" />
              Guest trial:{" "}
              <strong className="font-mono-num">
                {guest.remaining}/{guest.limit}
              </strong>{" "}
              free queries left · Connect Wallet →
            </Link>
          )}
        </div>
        <div className="mt-4">
          <SplitText
            text="Ask · Verify · Trust Research"
            tag="h1"
            trigger="load"
            effect="rise"
            delay={20}
            duration={0.75}
            textAlign="left"
            className="font-display text-[32px] sm:text-[40px] font-semibold tracking-[-0.03em] leading-[1.12] text-[var(--ink)] m-0"
          />
        </div>
        <p className="intro mt-2">
          Ask a market question in plain language. AVT resolves CoinMarketCap
          IDs, computes backend decimal.js metrics, and links every finding to
          verifiable evidence IDs.
        </p>
      </header>

      <div className="wrap grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <MagicCard>
            <div className="p-6 space-y-4">
              {isGuestLocked ? (
                <div className="rounded-[16px] border border-amber-500/30 bg-amber-500/10 p-5 space-y-3">
                  <div className="flex items-center gap-2.5 text-[15px] font-semibold text-amber-800 dark:text-amber-200">
                    <Lock className="h-4 w-4 shrink-0" />
                    Free guest trial complete (3 / 3 queries used)
                  </div>
                  <p className="text-[14px] text-[var(--muted-dark)] m-0">
                    Sign in with your EVM (MetaMask, Rabby) or Solana (Phantom,
                    Solflare) wallet so all future research queries are
                    accounted for under your wallet profile.
                  </p>
                  <div className="pt-1">
                    <Link href="/login" className="button primary">
                      <Wallet className="h-4 w-4" />
                      Connect EVM or Solana Wallet
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="research-question"
                      className="block text-[13px] font-medium text-[var(--muted-dark)]"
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
                          className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12px] font-medium text-[var(--muted-dark)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] transition-colors cursor-pointer"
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
                      {researchMutation.isPending
                        ? "Verifying…"
                        : "Run research"}
                    </button>
                  </div>
                </form>
              )}

              {/* Affect UI ThinkingLoader while live research executes */}
              {researchMutation.isPending && (
                <div className="pt-2 flex items-center justify-start">
                  <ThinkingLoader
                    key={`run-${runCount}`}
                    phases={RESEARCH_PHASES}
                    interval={2600}
                    loop={false}
                  />
                </div>
              )}

              {researchMutation.isError && !isGuestLocked && (
                <div
                  role="alert"
                  className="rounded-[14px] border border-rose-500/30 bg-rose-500/10 p-3.5 text-[14px] text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {(researchMutation.error as Error).message}
                </div>
              )}
            </div>
          </MagicCard>

          {activeReport && (
            <div className="space-y-6">
              <MagicCard>
                <div className="p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-soft)]">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-num text-[13px] font-medium text-[var(--ink)]">
                          {activeReport.researchId}
                        </span>
                        <DataModeBadge mode={activeReport.dataMode} />
                        <ThinkingLoader
                          done
                          doneLabel="Verified & saved"
                          size="sm"
                        />
                      </div>
                      <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                        {activeReport.question}
                      </h2>
                      <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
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
                    <p className="text-[12px] font-medium text-[var(--muted)] m-0">
                      Executive summary
                    </p>
                    <p className="text-[15px] leading-[1.65] text-[var(--ink)] m-0">
                      {activeReport.executiveSummary}
                    </p>
                  </div>

                  {activeReport.scope.assets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="text-[var(--muted)]">
                        Resolved scope:
                      </span>
                      {activeReport.scope.assets.map((a) => (
                        <span
                          key={a.cmcId}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 font-mono-num text-[var(--ink)]"
                        >
                          {a.name} ({a.symbol}) · CMC #{a.cmcId}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-1 space-y-2">
                    <p className="text-[12px] font-medium text-[var(--muted)] m-0">
                      Execution stages
                    </p>
                    <StageTimeline stages={activeReport.stageHistory} />
                  </div>
                </div>
              </MagicCard>

              {activeReport.comparison && (
                <NormalizedComparisonChart report={activeReport.comparison} />
              )}

              <MagicCard>
                <div className="p-6 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                      Validated findings ({activeReport.findings.length})
                    </h3>
                    <span className="text-[13px] text-[var(--muted)]">
                      Click any finding to inspect endpoints, timestamps, and
                      formulas
                    </span>
                  </div>

                  <div className="space-y-3">
                    {activeReport.findings.map((finding) => (
                      <div
                        key={finding.id}
                        className="rounded-[16px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ClassificationBadge
                              classification={finding.classification}
                            />
                            <span className="font-mono-num text-[12px] text-[var(--muted)]">
                              {finding.id}
                            </span>
                            {finding.evidenceIds.map((evId) => (
                              <span
                                key={evId}
                                className="font-mono-num text-[12px] rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 text-[var(--ink)]"
                              >
                                {evId}
                              </span>
                            ))}
                          </div>
                          <p className="text-[15px] leading-relaxed text-[var(--ink)] m-0">
                            {finding.statement}
                          </p>
                          {finding.limitations && (
                            <p className="text-[13px] text-[var(--warn)] m-0">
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
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                          Inspect evidence
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </MagicCard>

              {activeReport.calculations.length > 0 && (
                <MagicCard>
                  <div className="px-6 py-4 border-b border-[var(--border-soft)]">
                    <h3 className="font-display text-[16px] font-semibold text-[var(--ink)] m-0">
                      Backend calculations (decimal.js)
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 text-[12px] text-[var(--muted)] font-medium">
                          <th className="py-3 px-5">ID</th>
                          <th className="py-3 px-4">Asset</th>
                          <th className="py-3 px-4">Metric</th>
                          <th className="py-3 px-4">Value</th>
                          <th className="py-3 px-4">Formula</th>
                          <th className="py-3 px-5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-soft)] font-mono-num">
                        {activeReport.calculations.map((calc) => (
                          <tr key={calc.id ?? calc.metric}>
                            <td className="py-3 px-5 text-[var(--ink)]">
                              {calc.id}
                            </td>
                            <td className="py-3 px-4 text-[var(--ink)]">
                              {calc.assetSymbol ?? "Pair"}
                            </td>
                            <td className="py-3 px-4 text-[var(--muted-dark)]">
                              {calc.metric}
                            </td>
                            <td className="py-3 px-4 text-[var(--ink)] font-medium">
                              {calc.value ?? "N/A"} {calc.unit}
                            </td>
                            <td className="py-3 px-4 text-[12px] text-[var(--muted)]">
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
                </MagicCard>
              )}

              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <MagicCard>
                  <div className="p-6 space-y-2.5">
                    <h3 className="font-display text-[15px] font-semibold text-[var(--ink)] m-0">
                      Methodology
                    </h3>
                    <p className="text-[14px] leading-relaxed text-[var(--muted-dark)] m-0">
                      {activeReport.methodology}
                    </p>
                    {activeReport.nextQuestion && !isGuestLocked && (
                      <div className="pt-3 border-t border-[var(--border-soft)] space-y-1">
                        <p className="text-[12px] text-[var(--muted)] m-0">
                          Suggested follow-up:
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setQuestion(activeReport.nextQuestion!);
                            researchMutation.mutate(activeReport.nextQuestion!);
                          }}
                          className="text-left text-[14px] font-medium text-[var(--ink)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                        >
                          → {activeReport.nextQuestion}
                        </button>
                      </div>
                    )}
                  </div>
                </MagicCard>

                <MagicCard>
                  <div className="p-6 space-y-2.5">
                    <h3 className="font-display text-[15px] font-semibold text-[var(--warn)] m-0">
                      Limitations and uncertainty
                    </h3>
                    {activeReport.limitations.length === 0 ? (
                      <p className="text-[14px] text-[var(--muted)] m-0">
                        No missing observations or staleness flags reported.
                      </p>
                    ) : (
                      <ul className="list-disc pl-5 space-y-1 text-[14px] text-[var(--ink)] m-0">
                        {activeReport.limitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </MagicCard>
              </section>
            </div>
          )}
        </div>

        {/* Persisted Reports Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <MagicCard>
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink)]">
                <Clock className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
                Persisted research reports
              </div>

              {!historyQuery.data?.data?.reports?.length ? (
                <p className="text-[14px] text-[var(--muted)] m-0">
                  Submit a market question to save a report and its evidence
                  records to PostgreSQL.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {historyQuery.data.data.reports.map((rpt) => {
                    const isSelected =
                      activeReport?.researchId === rpt.researchId;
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
                            ? "border-[var(--ink)] bg-[var(--surface-elevated)]"
                            : "border-[var(--border-soft)] bg-[var(--surface-elevated)]/40 hover:bg-[var(--surface-elevated)]"
                        }`}
                      >
                        <p className="font-mono-num text-[12px] text-[var(--muted-dark)] m-0">
                          {rpt.researchId} · {rpt.findings.length} findings
                        </p>
                        <p className="text-[14px] text-[var(--ink)] line-clamp-2 mt-1 m-0">
                          {rpt.question}
                        </p>
                        <p className="font-mono-num text-[12px] text-[var(--muted)] mt-1.5 m-0">
                          {formatIsoShort(rpt.generatedAt)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </MagicCard>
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
        <div className="wrap hero text-[15px] text-[var(--muted)]">
          Loading AVT research workbench…
        </div>
      }
    >
      <ResearchWorkbench />
    </Suspense>
  );
}
