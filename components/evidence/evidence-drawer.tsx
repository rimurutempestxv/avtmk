"use client";

import { useState } from "react";
import { Calculator, Check, Copy, Database, X } from "lucide-react";
import { formatIsoShort } from "@/components/ui/format";
import {
  ClassificationBadge,
  DataModeBadge,
} from "@/components/ui/status-badges";
import type {
  CalculationResult,
  EvidenceRecordDTO,
  ResearchFindingOutput,
} from "@/src/shared/types";

export function EvidenceDrawer({
  open,
  onClose,
  finding,
  evidence,
  calculations,
}: {
  open: boolean;
  onClose: () => void;
  finding: ResearchFindingOutput | null;
  evidence: EvidenceRecordDTO[];
  calculations: CalculationResult[];
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open || !finding) return null;

  const linkedEvidence = evidence.filter((e) =>
    finding.evidenceIds.includes(e.id)
  );
  const linkedCalc = finding.calculationId
    ? calculations.find((c) => c.id === finding.calculationId) ?? null
    : null;

  const copyText = (id: string) => {
    navigator.clipboard?.writeText(id).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence ledger for ${finding.id}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[var(--bg)] border-l border-[var(--border)] h-full overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="space-y-2">
            <p className="text-[13px] font-mono-num text-[var(--muted)] m-0">
              Source ledger · {finding.id}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <ClassificationBadge classification={finding.classification} />
              {linkedEvidence[0] && (
                <DataModeBadge mode={linkedEvidence[0].dataMode} />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="button !p-0 w-10 h-10 !min-h-0"
            aria-label="Close evidence drawer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="card-surface p-5 space-y-2">
          <p className="text-[12px] font-medium text-[var(--muted)] m-0">
            Verified statement
          </p>
          <p className="text-[15px] text-[var(--ink)] leading-relaxed m-0">
            {finding.statement}
          </p>
          {finding.limitations && (
            <p className="text-[13px] text-[var(--warn)] pt-1 m-0">
              Limitation: {finding.limitations}
            </p>
          )}
        </div>

        {linkedCalc && (
          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--ink)]">
                <Calculator className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                Calculation record ({linkedCalc.id})
              </div>
              {linkedCalc.id && (
                <button
                  type="button"
                  onClick={() => copyText(linkedCalc.id!)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 h-8 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  aria-label="Copy calculation ID"
                >
                  {copiedId === linkedCalc.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--pos)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy ID
                    </>
                  )}
                </button>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-[14px] m-0">
              <div>
                <dt className="text-[12px] text-[var(--muted)]">Metric</dt>
                <dd className="font-mono-num text-[var(--ink)] m-0">
                  {linkedCalc.metric}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--muted)]">Result</dt>
                <dd className="font-mono-num text-[var(--accent)] font-medium m-0">
                  {linkedCalc.value ?? "Unavailable"} {linkedCalc.unit}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[var(--muted)]">Formula</dt>
                <dd className="font-mono-num text-[13px] text-[var(--ink)] bg-[var(--surface-muted)] rounded-[12px] px-3 py-2 mt-1 m-0">
                  {linkedCalc.formula}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[var(--muted)]">Window</dt>
                <dd className="font-mono-num text-[13px] text-[var(--ink)] m-0 mt-0.5">
                  {formatIsoShort(linkedCalc.periodStart)} →{" "}
                  {formatIsoShort(linkedCalc.periodEnd)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[var(--muted)]">
                  Inputs (decimal.js)
                </dt>
                <dd className="font-mono-num text-[12px] text-[var(--ink)] bg-[var(--surface-muted)] rounded-[12px] p-3 mt-1 overflow-x-auto m-0">
                  <pre className="m-0">
                    {JSON.stringify(linkedCalc.inputs, null, 2)}
                  </pre>
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--ink)]">
            <Database className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Linked evidence records ({linkedEvidence.length})
          </div>

          {linkedEvidence.length === 0 ? (
            <p className="text-[14px] text-[var(--muted)]">
              No backend evidence records linked to this finding.
            </p>
          ) : (
            linkedEvidence.map((ev) => (
              <div key={ev.id} className="card-surface p-5 space-y-3 text-[14px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-medium text-[var(--accent)]">
                    {ev.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(ev.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3 h-8 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                    aria-label={`Copy ${ev.id}`}
                  >
                    {copiedId === ev.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--pos)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy ID
                      </>
                    )}
                  </button>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14px] m-0">
                  <div>
                    <dt className="text-[12px] text-[var(--muted)]">Provider</dt>
                    <dd className="font-mono-num text-[var(--ink)] m-0">
                      {ev.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--muted)]">CMC ID</dt>
                    <dd className="font-mono-num text-[var(--ink)] m-0">
                      {ev.assetCmcId ?? "Global"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[var(--muted)]">Endpoint</dt>
                    <dd className="font-mono-num text-[13px] text-[var(--ink)] m-0 break-all">
                      {ev.endpoint}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--muted)]">
                      Source timestamp
                    </dt>
                    <dd className="font-mono-num text-[12px] text-[var(--ink)] m-0">
                      {formatIsoShort(ev.sourceTimestamp)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[var(--muted)]">
                      Retrieved at
                    </dt>
                    <dd className="font-mono-num text-[12px] text-[var(--ink)] m-0">
                      {formatIsoShort(ev.retrievedAt)}
                    </dd>
                  </div>
                </dl>

                {ev.qualityNotes && (
                  <p className="text-[13px] text-[var(--warn)] m-0">
                    {ev.qualityNotes}
                  </p>
                )}

                <details className="pt-1">
                  <summary className="cursor-pointer text-[13px] font-medium text-[var(--muted-dark)] hover:text-[var(--ink)]">
                    Inspect normalised snapshot JSON
                  </summary>
                  <pre className="mt-2 max-h-52 overflow-auto rounded-[12px] bg-[var(--surface-muted)] p-3 font-mono-num text-[12px] text-[var(--ink)]">
                    {JSON.stringify(ev.dataSnapshot, null, 2)}
                  </pre>
                </details>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
