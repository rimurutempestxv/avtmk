"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  FileSearch,
  Search,
} from "lucide-react";
import {
  RippleButton,
  RippleButtonRipples,
} from "@animate-ui/react/primitives/buttons/ripple";
import SplitText from "@/components/SplitText";
import { BadgeCheck } from "@/components/animate-ui/icons/badge-check";
import { EvidenceDrawer } from "@/components/evidence/evidence-drawer";
import type { SessionApiResponse } from "@/components/layout/app-shell";
import { AvtLogo } from "@/components/ui/brand-logos";
import {
  CompareButton,
  EvidenceButton,
  ResearchButton,
} from "@/components/ui/avt-action-buttons";
import { formatIsoShort } from "@/components/ui/format";
import { Input } from "@/components/ui/input";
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
  const [searchQuery, setSearchQuery] = useState("");
  const [drawerContext, setDrawerContext] = useState<{
    report: ResearchReportResponse;
    finding: ResearchFindingOutput;
  } | null>(null);

  const sessionQuery = useQuery<SessionApiResponse>({
    queryKey: ["auth-session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session");
      return res.json();
    },
  });
  const ownerScope =
    sessionQuery.data?.data?.user?.walletAddress ?? "guest";

  const reportsQuery = useQuery<{
    success: boolean;
    data: { reports: ResearchReportResponse[] };
  }>({
    queryKey: ["evidence-ledger-reports", ownerScope],
    queryFn: async () => {
      const res = await fetch("/api/research?limit=30");
      return res.json();
    },
  });

  const reports = reportsQuery.data?.data?.reports ?? [];
  const allFindings = reports.flatMap((report) =>
    report.findings.map((finding) => ({ report, finding }))
  );

  const verifiedCount = allFindings.filter(
    (r) => r.finding.classification === "VERIFIED"
  ).length;
  const riskCount = allFindings.filter(
    (r) => r.finding.classification === "RISK_SIGNAL"
  ).length;
  const totalEvidenceRecords = reports.reduce(
    (acc, r) => acc + r.evidence.length,
    0
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const rows = allFindings.filter(({ report, finding }) => {
    if (filter !== "ALL" && finding.classification !== filter) return false;
    if (!normalizedSearch) return true;
    return (
      finding.statement.toLowerCase().includes(normalizedSearch) ||
      report.researchId.toLowerCase().includes(normalizedSearch) ||
      report.question.toLowerCase().includes(normalizedSearch) ||
      finding.evidenceIds.some((id) =>
        id.toLowerCase().includes(normalizedSearch)
      )
    );
  });

  return (
    <div>
      <header className="hero wrap">
        <AvtLogo size={44} rounded="rounded-[14px]" />
        <div className="mt-4">
          <SplitText
            text="Sources & Math Check"
            tag="h1"
            trigger="load"
            effect="rise"
            delay={24}
            duration={0.75}
            textAlign="left"
            className="font-display text-[32px] sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.1] text-[var(--ink)] m-0"
          />
        </div>
        <p className="intro mt-2">
          Every answer AVT gives is saved here so you can double-check the exact
          live price, timestamp, and math behind it.
        </p>
        <div className="actions">
          <ResearchButton href="/research" size="md">
            Ask a new question
          </ResearchButton>
          <CompareButton href="/compare" size="md">
            Compare Coins
          </CompareButton>
        </div>
      </header>

      <div className="wrap space-y-6">
        {/* Summary Audit KPI Row */}
        <section
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          aria-label="Evidence ledger statistics"
        >
          <MagicCard>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                <span>Saved facts</span>
                <FileSearch className="h-3.5 w-3.5" />
              </div>
              <p className="font-mono-num text-[26px] font-semibold text-[var(--ink)] m-0">
                {allFindings.length}
              </p>
            </div>
          </MagicCard>

          <MagicCard>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                <span>Verified facts</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              <p className="font-mono-num text-[26px] font-semibold text-emerald-600 dark:text-emerald-400 m-0">
                {verifiedCount}
              </p>
            </div>
          </MagicCard>

          <MagicCard>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                <span>Warning flags</span>
                <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
              </div>
              <p className="font-mono-num text-[26px] font-semibold text-rose-600 dark:text-rose-400 m-0">
                {riskCount}
              </p>
            </div>
          </MagicCard>

          <MagicCard>
            <div className="p-5 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] text-[var(--muted)]">
                <span>Saved price snapshots</span>
                <Database className="h-3.5 w-3.5" />
              </div>
              <p className="font-mono-num text-[26px] font-semibold text-[var(--ink)] m-0">
                {totalEvidenceRecords}
              </p>
            </div>
          </MagicCard>
        </section>

        {/* Filter Pills + Live Ledger Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <RippleButton
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                hoverScale={1}
                tapScale={0.97}
                className={`relative overflow-hidden rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer border ${
                  filter === f.id
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-ink)] border-[var(--btn-primary-bg)]"
                    : "bg-[var(--surface)] text-[var(--muted-dark)] border-[var(--border)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="relative z-10">{f.label}</span>
                <RippleButtonRipples color="rgba(128, 128, 128, 0.25)" scale={6} />
              </RippleButton>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="h-4 w-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search facts or questions…"
              wrapperClassName="rounded-full pl-10 pr-4 py-2"
              className="text-[13.5px]"
            />
          </div>
        </div>

        {rows.length === 0 ? (
          <MagicCard>
            <div className="p-12 text-center space-y-2.5">
              <div className="inline-flex justify-center text-[var(--muted)]">
                <BadgeCheck size={28} animateOnView aria-hidden="true" />
              </div>
              <p className="text-[16px] font-medium text-[var(--ink)] m-0">
                No matching findings recorded yet
              </p>
              <p className="text-[14px] text-[var(--muted)] m-0">
                Run an AI research report or broaden your search filter to
                inspect persisted evidence IDs, endpoints, and calculation
                formulas here.
              </p>
            </div>
          </MagicCard>
        ) : (
          <MagicCard>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border-soft)] bg-[var(--surface-elevated)]/50 text-[12px] text-[var(--muted)] font-medium">
                    <th className="py-3.5 px-6">Status</th>
                    <th className="py-3.5 px-4">Verified Fact</th>
                    <th className="py-3.5 px-4">Sources</th>
                    <th className="py-3.5 px-4">Data</th>
                    <th className="py-3.5 px-4">Checked</th>
                    <th className="py-3.5 px-6 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]">
                  {rows.map(({ report, finding }) => (
                    <tr
                      key={`${report.researchId}-${finding.id}`}
                      className="hover:bg-[var(--surface-elevated)]/50 transition-colors"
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
                        <div className="flex items-center gap-2 mt-2">
                          <Link
                            href={`/research?id=${encodeURIComponent(report.researchId)}`}
                            className="inline-flex items-center gap-1 text-[12px] text-[var(--muted)] hover:text-[var(--ink)]"
                          >
                            Open full answer
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {finding.evidenceIds.length > 0 ? (
                            finding.evidenceIds.map((evId, idx) => (
                              <button
                                key={evId}
                                type="button"
                                onClick={() =>
                                  setDrawerContext({ report, finding })
                                }
                                className="text-[11.5px] rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-0.5 text-[var(--ink)] hover:border-[var(--muted)] cursor-pointer"
                              >
                                Source {idx + 1}
                              </button>
                            ))
                          ) : (
                            <span className="font-mono-num text-[12px] text-[var(--muted)]">
                              None
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <DataModeBadge mode={report.dataMode} />
                      </td>
                      <td className="py-4 px-4 font-mono-num text-[12px] text-[var(--muted)] align-top whitespace-nowrap">
                        {formatIsoShort(report.generatedAt)}
                      </td>
                      <td className="py-4 px-6 text-right align-top">
                        <EvidenceButton
                          onClick={() => setDrawerContext({ report, finding })}
                          size="sm"
                          label="Inspect"
                          backLabel="View math"
                        />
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
