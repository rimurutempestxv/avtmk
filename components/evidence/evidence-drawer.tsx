"use client";

import { Calculator, Database, X } from "lucide-react";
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
  if (!open || !finding) return null;

  const linkedEvidence = evidence.filter((e) =>
    finding.evidenceIds.includes(e.id)
  );
  const linkedCalc = finding.calculationId
    ? calculations.find((c) => c.id === finding.calculationId) ?? null
    : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-[#0b1120] border-l border-slate-800 h-full overflow-y-auto p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
              Source &amp; Calculation Ledger · {finding.id}
            </p>
            <div className="flex items-center gap-2">
              <ClassificationBadge classification={finding.classification} />
              {linkedEvidence[0] && (
                <DataModeBadge mode={linkedEvidence[0].dataMode} />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-700 p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            aria-label="Close evidence drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-md border border-slate-800 bg-[#111827] p-4 space-y-2">
          <p className="text-xs font-mono uppercase text-slate-400">
            Verified Statement
          </p>
          <p className="text-sm text-slate-100 leading-relaxed">
            {finding.statement}
          </p>
          {finding.limitations && (
            <p className="text-xs text-amber-300/90 pt-1">
              Limitation: {finding.limitations}
            </p>
          )}
        </div>

        {linkedCalc && (
          <div className="rounded-md border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Calculator className="h-4 w-4 text-sky-400" />
              Backend Calculation Record ({linkedCalc.id})
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-slate-500">Metric</dt>
                <dd className="font-mono text-slate-200">{linkedCalc.metric}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Result</dt>
                <dd className="font-mono text-sky-300">
                  {linkedCalc.value ?? "UNAVAILABLE"} {linkedCalc.unit}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Formula</dt>
                <dd className="font-mono text-slate-200 bg-slate-950 rounded px-2 py-1 mt-0.5">
                  {linkedCalc.formula}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Window</dt>
                <dd className="font-mono text-slate-300">
                  {formatIsoShort(linkedCalc.periodStart)} →{" "}
                  {formatIsoShort(linkedCalc.periodEnd)}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Calculation Inputs (decimal.js)</dt>
                <dd className="font-mono text-[11px] text-slate-300 bg-slate-950 rounded p-2 mt-1 overflow-x-auto">
                  {JSON.stringify(linkedCalc.inputs, null, 2)}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Database className="h-4 w-4 text-sky-400" />
            Linked Evidence Records ({linkedEvidence.length})
          </div>

          {linkedEvidence.length === 0 ? (
            <p className="text-xs text-slate-400">
              No backend evidence records linked to this finding.
            </p>
          ) : (
            linkedEvidence.map((ev) => (
              <div
                key={ev.id}
                className="rounded-md border border-slate-800 bg-[#111827] p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-sky-300">
                    {ev.id}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {ev.validationStatus}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-300">
                  <div>
                    <span className="text-slate-500">Provider: </span>
                    <span className="font-mono">{ev.source}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">CMC ID: </span>
                    <span className="font-mono">{ev.assetCmcId ?? "Global"}</span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">Endpoint: </span>
                    <code className="text-sky-300">{ev.endpoint}</code>
                  </div>
                  <div>
                    <span className="text-slate-500">Source TS: </span>
                    <span className="font-mono">
                      {formatIsoShort(ev.sourceTimestamp)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Retrieved: </span>
                    <span className="font-mono">
                      {formatIsoShort(ev.retrievedAt)}
                    </span>
                  </div>
                </div>
                {ev.qualityNotes && (
                  <p className="text-[11px] text-amber-300/90">
                    {ev.qualityNotes}
                  </p>
                )}
                <details className="pt-1">
                  <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
                    Inspect normalised snapshot JSON
                  </summary>
                  <pre className="mt-2 max-h-48 overflow-auto rounded bg-slate-950 p-2.5 font-mono text-[10px] text-slate-300">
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
