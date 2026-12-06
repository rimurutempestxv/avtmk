import type {
  DataMode,
  EvidenceClassification,
  StageTransition,
} from "@/src/shared/types";

const CLASSIFICATION_LABELS: Record<EvidenceClassification, string> = {
  VERIFIED: "Verified",
  REPORTED: "Reported",
  ESTIMATED: "Estimated",
  UNAVAILABLE: "Unavailable",
  RISK_SIGNAL: "Risk signal",
};

const CLASSIFICATION_STYLES: Record<EvidenceClassification, string> = {
  VERIFIED: "border-[#bce6d6] bg-[#edf9f4] text-[#0c6b49]",
  REPORTED: "border-[#f3d9a8] bg-[#fef7ea] text-[#94580a]",
  ESTIMATED: "border-[#c2e1f4] bg-[#eef7fc] text-[#0e5c89]",
  UNAVAILABLE: "border-[#e2e5e9] bg-[#f0f1f3] text-[#55545c]",
  RISK_SIGNAL: "border-[#f4c6cc] bg-[#fdf1f2] text-[#a82d3d]",
};

export function ClassificationBadge({
  classification,
}: {
  classification: EvidenceClassification;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12px] font-medium leading-snug ${CLASSIFICATION_STYLES[classification]}`}
    >
      {CLASSIFICATION_LABELS[classification]}
    </span>
  );
}

export function DataModeBadge({ mode }: { mode: DataMode }) {
  if (mode === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bce6d6] bg-[#edf9f4] px-3 py-1 text-[12px] font-medium text-[#0c6b49]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#0f8a5f]" />
        Live CMC data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f3d9a8] bg-[#fef7ea] px-3 py-1 text-[12px] font-medium text-[#94580a]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#b46d11]" />
      Demo fixture
    </span>
  );
}

const STAGE_LABELS: Record<string, string> = {
  QUEUED: "Queued",
  PLANNING: "Planning",
  RETRIEVING: "Retrieving",
  NORMALIZING: "Normalising",
  CALCULATING: "Calculating",
  VALIDATING: "Validating",
  GENERATING_REPORT: "Synthesising",
  COMPLETED: "Completed",
  COMPLETED_WITH_GAPS: "Completed with gaps",
  FAILED: "Failed",
};

export function StageTimeline({ stages }: { stages: StageTransition[] }) {
  if (!stages.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {stages.map((s, idx) => (
        <div key={`${s.stage}-${idx}`} className="flex items-center gap-1.5">
          <span className="rounded-full border border-[#e7e8e9] bg-[#fafafa] px-2.5 py-0.5 text-[12px] font-mono-num text-[#06121a]">
            {STAGE_LABELS[s.stage] ?? s.stage}
          </span>
          {idx < stages.length - 1 && (
            <span className="text-[#9a9fa4] text-[12px]" aria-hidden="true">
              →
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
