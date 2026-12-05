import type {
  DataMode,
  EvidenceClassification,
  StageTransition,
} from "@/src/shared/types";

const CLASSIFICATION_STYLES: Record<EvidenceClassification, string> = {
  VERIFIED: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  REPORTED: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  ESTIMATED: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  UNAVAILABLE: "border-slate-600 bg-slate-800 text-slate-300",
  RISK_SIGNAL: "border-rose-500/40 bg-rose-500/10 text-rose-300",
};

export function ClassificationBadge({
  classification,
}: {
  classification: EvidenceClassification;
}) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide ${CLASSIFICATION_STYLES[classification]}`}
    >
      {classification.replace("_", " ")}
    </span>
  );
}

export function DataModeBadge({ mode }: { mode: DataMode }) {
  if (mode === "LIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        LIVE CMC DATA
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      DEMO FIXTURE MODE
    </span>
  );
}

export function StageTimeline({ stages }: { stages: StageTransition[] }) {
  if (!stages.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {stages.map((s, idx) => (
        <div key={`${s.stage}-${idx}`} className="flex items-center gap-1.5">
          <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            {s.stage}
          </span>
          {idx < stages.length - 1 && (
            <span className="text-slate-600 text-xs">→</span>
          )}
        </div>
      ))}
    </div>
  );
}
