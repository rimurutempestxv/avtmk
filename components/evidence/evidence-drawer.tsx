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
      className="fixed inset-0 z-50 flex justify-end bg-[#06121a]/35 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence ledger for ${finding.id}`}
    >
      <div className="w-full max-w-xl bg-[#fafafa] border-l border-[#e7e8e9] h-full overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#e7e8e9] pb-5">
          <div className="space-y-2">
            <p className="text-[13px] font-mono-num text-[#777b7e] m-0">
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
          <p className="text-[12px] font-medium text-[#777b7e] m-0">
            Verified statement
          </p>
          <p className="text-[15px] text-[#06121a] leading-relaxed m-0">
            {finding.statement}
          </p>
          {finding.limitations && (
            <p className="text-[13px] text-[#94580a] pt-1 m-0">
              Limitation: {finding.limitations}
            </p>
          )}
        </div>

        {linkedCalc && (
          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-medium text-[#06121a]">
                <Calculator className="h-4 w-4 text-[#1475aa]" aria-hidden="true" />
                Calculation record ({linkedCalc.id})
              </div>
              {linkedCalc.id && (
                <button
                  type="button"
                  onClick={() => copyText(linkedCalc.id!)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#eaecef] bg-[#f0f1f3] px-3 h-8 text-[12px] font-medium text-[#06121a] hover:bg-[#e6e8eb] cursor-pointer"
                  aria-label="Copy calculation ID"
                >
                  {copiedId === linkedCalc.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#0f8a5f]" />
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
                <dt className="text-[12px] text-[#777b7e]">Metric</dt>
                <dd className="font-mono-num text-[#06121a] m-0">
                  {linkedCalc.metric}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[#777b7e]">Result</dt>
                <dd className="font-mono-num text-[#1475aa] font-medium m-0">
                  {linkedCalc.value ?? "Unavailable"} {linkedCalc.unit}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[#777b7e]">Formula</dt>
                <dd className="font-mono-num text-[13px] text-[#06121a] bg-[#f0f1f3] rounded-[12px] px-3 py-2 mt-1 m-0">
                  {linkedCalc.formula}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[#777b7e]">Window</dt>
                <dd className="font-mono-num text-[13px] text-[#06121a] m-0 mt-0.5">
                  {formatIsoShort(linkedCalc.periodStart)} →{" "}
                  {formatIsoShort(linkedCalc.periodEnd)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[12px] text-[#777b7e]">
                  Inputs (decimal.js)
                </dt>
                <dd className="font-mono-num text-[12px] text-[#06121a] bg-[#f0f1f3] rounded-[12px] p-3 mt-1 overflow-x-auto m-0">
                  <pre className="m-0">
                    {JSON.stringify(linkedCalc.inputs, null, 2)}
                  </pre>
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-medium text-[#06121a]">
            <Database className="h-4 w-4 text-[#1475aa]" aria-hidden="true" />
            Linked evidence records ({linkedEvidence.length})
          </div>

          {linkedEvidence.length === 0 ? (
            <p className="text-[14px] text-[#777b7e]">
              No backend evidence records linked to this finding.
            </p>
          ) : (
            linkedEvidence.map((ev) => (
              <div key={ev.id} className="card-surface p-5 space-y-3 text-[14px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-medium text-[#1475aa]">
                    {ev.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(ev.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#eaecef] bg-[#f0f1f3] px-3 h-8 text-[12px] font-medium text-[#06121a] hover:bg-[#e6e8eb] cursor-pointer"
                    aria-label={`Copy ${ev.id}`}
                  >
                    {copiedId === ev.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#0f8a5f]" />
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
                    <dt className="text-[12px] text-[#777b7e]">Provider</dt>
                    <dd className="font-mono-num text-[#06121a] m-0">
                      {ev.source}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#777b7e]">CMC ID</dt>
                    <dd className="font-mono-num text-[#06121a] m-0">
                      {ev.assetCmcId ?? "Global"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[12px] text-[#777b7e]">Endpoint</dt>
                    <dd className="font-mono-num text-[13px] text-[#06121a] m-0 break-all">
                      {ev.endpoint}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#777b7e]">
                      Source timestamp
                    </dt>
                    <dd className="font-mono-num text-[12px] text-[#06121a] m-0">
                      {formatIsoShort(ev.sourceTimestamp)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#777b7e]">
                      Retrieved at
                    </dt>
                    <dd className="font-mono-num text-[12px] text-[#06121a] m-0">
                      {formatIsoShort(ev.retrievedAt)}
                    </dd>
                  </div>
                </dl>

                {ev.qualityNotes && (
                  <p className="text-[13px] text-[#94580a] m-0">
                    {ev.qualityNotes}
                  </p>
                )}

                <details className="pt-1">
                  <summary className="cursor-pointer text-[13px] font-medium text-[#55545c] hover:text-[#06121a]">
                    Inspect normalised snapshot JSON
                  </summary>
                  <pre className="mt-2 max-h-52 overflow-auto rounded-[12px] bg-[#f0f1f3] p-3 font-mono-num text-[12px] text-[#06121a]">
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
