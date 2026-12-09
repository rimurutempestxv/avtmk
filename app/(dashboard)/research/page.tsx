"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  Lock,
  Wallet,
} from "lucide-react";
import SplitText from "@/components/SplitText";
import { NormalizedComparisonChart } from "@/components/charts/normalized-comparison-chart";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import type { SessionApiResponse } from "@/components/layout/app-shell";
import { AvtLogo } from "@/components/ui/brand-logos";
import {
  EvidenceButton,
  ResearchButton,
} from "@/components/ui/avt-action-buttons";
import { SmoothInput } from "@/components/ui/smooth-input";
import { TokenLogo } from "@/components/ui/token-logo";
import { formatIsoShort } from "@/components/ui/format";
import { MagicCard } from "@/components/ui/magic-card";
import {
  ClassificationBadge,
  DataModeBadge,
  StageTimeline,
} from "@/components/ui/status-badges";
import { ThinkingLoader } from "@/components/ui/thinking-loader";
import { ShareProofCard } from "@/components/research/share-proof-card";
import { ListenButton } from "@/components/voice/listen-button";
import type {
  ResearchFindingOutput,
  ResearchReportResponse,
} from "@/src/shared/types";

const EXAMPLE_QUESTIONS = [
  "Which crypto groups are rising together right now, and which are just one coin pumping?",
  "Which coins have heavy trading today even though their price hasn't jumped yet?",
  "Compare Bitcoin and Ethereum over the last 30 days. Which one did better?",
  "Which coins have the strongest real numbers backing them up right now?",
];

function describeCalculationSimple(metric: string, assetSymbol?: string | null): {
  title: string;
  plainNote: string;
} {
  const key = metric.toLowerCase();
  const coin = assetSymbol && assetSymbol !== "Pair" ? assetSymbol : "These coins";

  if (key.includes("outperform") || key.includes("spread")) {
    return {
      title: "Winner's lead",
      plainNote: "How far ahead the top performer finished compared to the runner up.",
    };
  }
  if (key.includes("return") || key.includes("price_change")) {
    return {
      title: "Total price change",
      plainNote: `How much ${coin} went up or down from the start to the end of this period.`,
    };
  }
  if (key.includes("market_cap")) {
    return {
      title: "Total market value change",
      plainNote: `How much the total size of ${coin} grew or shrank over this period.`,
    };
  }
  if (key.includes("zscore") || key.includes("anomaly") || key.includes("spike")) {
    return {
      title: "Trading activity spike",
      plainNote: `How much busier ${coin} trading was compared to its usual daily pace.`,
    };
  }
  if (key.includes("volume")) {
    return {
      title: "Trading volume change",
      plainNote: `Change in how much money was actively buying and selling ${coin}.`,
    };
  }
  if (key.includes("drawdown")) {
    return {
      title: "Biggest temporary dip",
      plainNote: `The largest drop ${coin} had from a peak during this time window.`,
    };
  }
  if (key.includes("volatil")) {
    return {
      title: "Price swing size",
      plainNote: `How bumpy or calm ${coin}'s daily price moves have been.`,
    };
  }
  if (key.includes("dominance")) {
    return {
      title: "Market share",
      plainNote: `Share of the entire crypto market held by ${coin}.`,
    };
  }

  const readable = metric
    .replaceAll("_", " ")
    .replace(/\bpct\b/gi, "%")
    .replace(/\busd\b/gi, "USD")
    .trim();
  return {
    title: readable.charAt(0).toUpperCase() + readable.slice(1),
    plainNote: "Calculated directly from live CoinMarketCap snapshots.",
  };
}

function formatSimpleCalcValue(value: string | number | null | undefined, unit?: string | null): string {
  if (value === null || value === undefined || value === "") return "N/A";
  const num = Number(value);
  const cleanUnit = (unit ?? "").trim();
  if (!Number.isFinite(num)) return `${value}${cleanUnit ? ` ${cleanUnit}` : ""}`;
  if (cleanUnit === "%") {
    return `${num > 0 ? "+" : ""}${num.toFixed(2)}%`;
  }
  if (cleanUnit.toUpperCase() === "USD" || cleanUnit === "$") {
    return `$${num.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  if (cleanUnit.toLowerCase() === "z-score" || cleanUnit.toLowerCase() === "sigma") {
    return `${num.toFixed(2)}x usual`;
  }
  return `${num.toLocaleString("en-US", { maximumFractionDigits: 2 })}${cleanUnit ? ` ${cleanUnit}` : ""}`;
}

const RESEARCH_PHASES = [
  "Finding the right coins",
  "Checking live prices",
  "Doing the exact math",
  "Double-checking sources",
  "Writing your plain-English answer",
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

  const historyOwner =
    sessionQuery.data?.data?.user?.walletAddress ?? "guest";

  const historyQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["research-history", historyOwner],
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
          <AvtLogo size={42} rounded="rounded-[13px]" />
          {authUser ? (
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 px-3.5 py-1 text-[12px] font-mono-num font-medium text-emerald-700 dark:text-emerald-300 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" />
              Private to {authUser.shortAddress} · {authUser.queryCount} saved
              searches
            </Link>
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
            text="Ask AVT Anything"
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
          Ask any crypto question in plain English. AVT pulls live
          CoinMarketCap prices, checks the math for you, and shows the exact
          source behind every fact.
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
                      What would you like to know?
                    </label>
                    <SmoothInput
                      id="research-question"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Example: Compare Bitcoin and Ethereum over the last 30 days. Which one did better?"
                      wrapperClassName="px-4 py-4 rounded-2xl bg-[var(--input-bg)]"
                      className="text-[16px] sm:text-[17px]"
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

                    <ResearchButton
                      type="submit"
                      loading={researchMutation.isPending}
                      disabled={!question.trim()}
                      size="md"
                      className="px-6 w-full sm:w-auto"
                    >
                      {researchMutation.isPending ? "Checking…" : "Ask AVT"}
                    </ResearchButton>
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
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <DataModeBadge mode={activeReport.dataMode} />
                          <ThinkingLoader
                            done
                            doneLabel="Verified & saved"
                            size="sm"
                          />
                        </div>
                        <ShareProofCard report={activeReport} />
                      </div>
                      <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] m-0">
                        {activeReport.question}
                      </h2>
                      <p className="font-mono-num text-[12px] text-[var(--muted)] m-0">
                        Checked {formatIsoShort(activeReport.generatedAt)} ·{" "}
                        {activeReport.scope.currency}
                        {activeReport.scope.periodDays
                          ? ` · Last ${activeReport.scope.periodDays} days`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-[var(--muted)] m-0">
                        Quick summary
                      </p>
                      <ListenButton
                        text={activeReport.executiveSummary ?? ""}
                        label="Listen"
                      />
                    </div>
                    <p className="text-[15px] leading-[1.65] text-[var(--ink)] m-0">
                      {activeReport.executiveSummary}
                    </p>
                  </div>

                  {activeReport.scope.assets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="text-[var(--muted)]">
                        Coins checked:
                      </span>
                      {activeReport.scope.assets.map((a) => (
                        <span
                          key={a.cmcId}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 font-medium text-[var(--ink)]"
                        >
                          <TokenLogo cmcId={a.cmcId} symbol={a.symbol} size={16} />
                          {a.name} ({a.symbol})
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
                      Key Verified Facts ({activeReport.findings.length})
                    </h3>
                    <span className="text-[13px] text-[var(--muted)]">
                      Tap any fact to check its live source and exact math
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
                            {finding.evidenceIds.length > 0 && (
                              <span className="text-[12px] text-[var(--muted)]">
                                Backed by {finding.evidenceIds.length}{" "}
                                {finding.evidenceIds.length === 1
                                  ? "live source"
                                  : "live sources"}
                              </span>
                            )}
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

                        <EvidenceButton
                          onClick={() => setSelectedFinding(finding)}
                          size="sm"
                          label="Check source"
                          backLabel="Verify proof"
                          className="shrink-0"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </MagicCard>

              {activeReport.calculations.length > 0 && (
                <MagicCard>
                  <div className="p-6 space-y-4">
                    <div>
                      <h3 className="font-display text-[17px] font-semibold text-[var(--ink)] m-0">
                        Key Numbers at a Glance
                      </h3>
                      <p className="text-[13px] text-[var(--muted)] m-0 mt-0.5">
                        Simple breakdown of the real numbers behind this answer.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeReport.calculations.map((calc, idx) => {
                        const info = describeCalculationSimple(
                          calc.metric,
                          calc.assetSymbol,
                        );
                        const formatted = formatSimpleCalcValue(
                          calc.value,
                          calc.unit,
                        );
                        const isNeg = formatted.startsWith("-");
                        const isPos = formatted.startsWith("+");
                        return (
                          <div
                            key={`${calc.id ?? calc.metric}-${idx}`}
                            className="rounded-[16px] border border-[var(--border-soft)] bg-[var(--surface-elevated)]/60 p-4 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-[var(--muted-dark)]">
                                {calc.assetSymbol && calc.assetSymbol !== "Pair"
                                  ? `${calc.assetSymbol} · ${info.title}`
                                  : info.title}
                              </span>
                              <ClassificationBadge classification={calc.status} />
                            </div>
                            <p
                              className="font-mono-num text-[21px] font-semibold m-0"
                              style={{
                                color: isPos
                                  ? "var(--pos)"
                                  : isNeg
                                    ? "var(--neg)"
                                    : "var(--ink)",
                              }}
                            >
                              {formatted}
                            </p>
                            <p className="text-[12.5px] leading-snug text-[var(--muted)] m-0">
                              {info.plainNote}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </MagicCard>
              )}

              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <MagicCard>
                  <div className="p-6 space-y-2.5">
                    <h3 className="font-display text-[15px] font-semibold text-[var(--ink)] m-0">
                      How We Checked This
                    </h3>
                    <p className="text-[14px] leading-relaxed text-[var(--muted-dark)] m-0">
                      {activeReport.methodology}
                    </p>
                    {activeReport.nextQuestion && !isGuestLocked && (
                      <div className="pt-3 border-t border-[var(--border-soft)] space-y-1">
                        <p className="text-[12px] text-[var(--muted)] m-0">
                          Good next question to ask:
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
                      Good to Keep in Mind
                    </h3>
                    {activeReport.limitations.length === 0 ? (
                      <p className="text-[14px] text-[var(--muted)] m-0">
                        All price points were fresh and complete for this window.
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
                Saved Past Answers
              </div>

              {!historyQuery.data?.data?.reports?.length ? (
                <p className="text-[14px] text-[var(--muted)] m-0">
                  Ask your first question on the left and AVT will save the
                  answer and all its sources here.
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
                        <p className="text-[14px] font-medium text-[var(--ink)] line-clamp-2 m-0">
                          {rpt.question}
                        </p>
                        <p className="font-mono-num text-[11.5px] text-[var(--muted)] mt-1.5 m-0">
                          {rpt.findings.length}{" "}
                          {rpt.findings.length === 1 ? "fact" : "facts"} ·{" "}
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
