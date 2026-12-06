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
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REPORTED:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  ESTIMATED:
    "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  UNAVAILABLE:
    "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted-dark)]",
  RISK_SIGNAL:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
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
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Live CMC data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[12px] font-medium text-amber-700 dark:text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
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
          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-0.5 text-[12px] font-mono-num text-[var(--ink)]">
            {STAGE_LABELS[s.stage] ?? s.stage}
          </span>
          {idx < stages.length - 1 && (
            <span className="text-[var(--muted)] text-[12px]" aria-hidden="true">
              →
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
