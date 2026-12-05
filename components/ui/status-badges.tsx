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
  VERIFIED:
    "border-[#8fa68e]/50 bg-[#8fa68e]/12 text-[#b7ccb6]",
  REPORTED:
    "border-[#d4b46a]/50 bg-[#d4b46a]/12 text-[#e3c98a]",
  ESTIMATED:
    "border-[#7ca3c4]/50 bg-[#7ca3c4]/12 text-[#a8c5dd]",
  UNAVAILABLE:
    "border-[var(--p-line-strong)] bg-[var(--p-bg)] text-[var(--p-muted)]",
  RISK_SIGNAL:
    "border-[#d47a72]/55 bg-[#d47a72]/14 text-[#e5a29c]",
};

export function ClassificationBadge({
  classification,
}: {
  classification: EvidenceClassification;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-2.5 py-0.5 text-[13px] font-medium leading-snug ${CLASSIFICATION_STYLES[classification]}`}
    >
      {CLASSIFICATION_LABELS[classification]}
    </span>
  );
}

export function DataModeBadge({ mode }: { mode: DataMode }) {
  if (mode === "LIVE") {
    return (
      <span className="inline-flex items-center gap-2 rounded-[4px] border border-[#8fa68e]/45 bg-[#8fa68e]/10 px-2.5 py-0.5 text-[13px] font-medium text-[#b7ccb6]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#8fa68e]" />
        Live CMC data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-[4px] border border-[#d4b46a]/45 bg-[#d4b46a]/10 px-2.5 py-0.5 text-[13px] font-medium text-[#e3c98a]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#d4b46a]" />
      Demo fixture data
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
    <div className="flex flex-wrap items-center gap-2">
      {stages.map((s, idx) => (
        <div key={`${s.stage}-${idx}`} className="flex items-center gap-2">
          <span className="rounded-[4px] border border-[var(--p-line)] bg-[var(--p-bg)] px-2.5 py-1 text-[13px] font-mono-num text-[var(--p-ink)]">
            {STAGE_LABELS[s.stage] ?? s.stage}
          </span>
          {idx < stages.length - 1 && (
            <span className="text-[var(--p-muted)] text-[13px]" aria-hidden="true">
              →
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
