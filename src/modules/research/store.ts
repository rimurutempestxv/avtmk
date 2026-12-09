import { Prisma } from "@prisma/client";
import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import { logger } from "@/src/shared/logger";
import type {
  CalculationResult,
  DataMode,
  EvidenceRecordDTO,
  ResearchFindingOutput,
  ResearchReportResponse,
  StageTransition,
} from "@/src/shared/types";

const globalForStore = globalThis as unknown as {
  verityMemoryReports?: Map<string, ResearchReportResponse>;
  verityMemoryReportOwners?: Map<string, string | null>;
  verityIdempotencyIndex?: Map<string, string>;
};

const memoryReports =
  globalForStore.verityMemoryReports ?? new Map<string, ResearchReportResponse>();
const memoryReportOwners =
  globalForStore.verityMemoryReportOwners ?? new Map<string, string | null>();
const idempotencyIndex =
  globalForStore.verityIdempotencyIndex ?? new Map<string, string>();

if (process.env.NODE_ENV !== "production") {
  globalForStore.verityMemoryReports = memoryReports;
  globalForStore.verityMemoryReportOwners = memoryReportOwners;
  globalForStore.verityIdempotencyIndex = idempotencyIndex;
}

function hasDatabase(): boolean {
  const env = getServerEnv();
  return Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
}

export async function findResearchByIdempotencyKey(
  key: string
): Promise<ResearchReportResponse | null> {
  const memId = idempotencyIndex.get(key);
  if (memId) {
    return memoryReports.get(memId) ?? null;
  }

  if (!hasDatabase()) return null;

  try {
    const existing = await prisma.researchJob.findUnique({
      where: { idempotencyKey: key },
      select: { id: true },
    });
    if (!existing) return null;
    return getPersistedResearchReport(existing.id);
  } catch {
    return null;
  }
}

export async function persistResearchReport(params: {
  report: ResearchReportResponse;
  idempotencyKey?: string;
  userId?: string | null;
}): Promise<void> {
  const { report, idempotencyKey, userId } = params;

  memoryReports.set(report.researchId, report);
  memoryReportOwners.set(report.researchId, userId ?? null);
  if (idempotencyKey) {
    idempotencyIndex.set(idempotencyKey, report.researchId);
  }

  if (!hasDatabase()) return;

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.researchJob.upsert({
          where: { id: report.researchId },
          create: {
            id: report.researchId,
            userId: userId ?? null,
            idempotencyKey: idempotencyKey ?? null,
            question: report.question,
            status: report.status,
            periodDays: report.scope.periodDays,
            periodStart: report.scope.periodStart
              ? new Date(report.scope.periodStart)
              : null,
            periodEnd: report.scope.periodEnd
              ? new Date(report.scope.periodEnd)
              : null,
            currency: report.scope.currency,
            model: report.model,
            summary: report.executiveSummary,
            methodology: report.methodology,
            limitations: report.limitations as unknown as Prisma.InputJsonValue,
            nextQuestion: report.nextQuestion,
            stageHistory: report.stageHistory as unknown as Prisma.InputJsonValue,
            cmcCallCount: report.usage.cmcCalls,
            geminiToolCalls: report.usage.geminiToolCalls,
            startedAt: report.stageHistory[0]?.at
              ? new Date(report.stageHistory[0].at)
              : new Date(report.generatedAt),
            completedAt: new Date(report.generatedAt),
          },
          update: {
            status: report.status,
            model: report.model,
            summary: report.executiveSummary,
            methodology: report.methodology,
            limitations: report.limitations as unknown as Prisma.InputJsonValue,
            nextQuestion: report.nextQuestion,
            stageHistory: report.stageHistory as unknown as Prisma.InputJsonValue,
            cmcCallCount: report.usage.cmcCalls,
            geminiToolCalls: report.usage.geminiToolCalls,
            completedAt: new Date(report.generatedAt),
          },
        });

        if (report.evidence.length > 0) {
          await tx.evidenceRecord.createMany({
            skipDuplicates: true,
            data: report.evidence.map((ev) => ({
              id: ev.id,
              researchJobId: report.researchId,
              source: ev.source,
              endpoint: ev.endpoint,
              assetCmcId: ev.assetCmcId,
              requestParams: ev.requestParams as unknown as Prisma.InputJsonValue,
              dataSnapshot: ev.dataSnapshot as unknown as Prisma.InputJsonValue,
              retrievedAt: new Date(ev.retrievedAt),
              sourceTimestamp: ev.sourceTimestamp
                ? new Date(ev.sourceTimestamp)
                : null,
              classification: ev.classification,
              validationStatus: ev.validationStatus,
              qualityNotes: ev.qualityNotes,
            })),
          });
        }

        if (report.calculations.length > 0) {
          await tx.calculationRecord.createMany({
            skipDuplicates: true,
            data: report.calculations.map((calc, idx) => ({
              id: calc.id ?? `calc_${report.researchId}_${idx}`,
              researchJobId: report.researchId,
              metric: calc.metric,
              inputs: calc.inputs as unknown as Prisma.InputJsonValue,
              formula: calc.formula,
              value: calc.value,
              unit: calc.unit,
              periodStart: calc.periodStart ? new Date(calc.periodStart) : null,
              periodEnd: calc.periodEnd ? new Date(calc.periodEnd) : null,
              evidenceIds: calc.evidenceIds,
              version: calc.calculationVersion,
              status: calc.status,
              limitation: calc.limitation ?? null,
            })),
          });
        }

        const validCalcIds = new Set(
          report.calculations.map(
            (c, idx) => c.id ?? `calc_${report.researchId}_${idx}`
          )
        );
        const validEvidenceIds = new Set(report.evidence.map((e) => e.id));

        if (report.findings.length > 0) {
          await tx.finding.createMany({
            skipDuplicates: true,
            data: report.findings.map((finding, idx) => ({
              id: `${report.researchId}_${finding.id}`,
              researchJobId: report.researchId,
              statement: finding.statement,
              classification: finding.classification,
              calculationId:
                finding.calculationId && validCalcIds.has(finding.calculationId)
                  ? finding.calculationId
                  : null,
              limitations: finding.limitations ?? null,
              displayOrder: finding.displayOrder ?? idx,
            })),
          });

          const joinRows: Array<{ findingId: string; evidenceId: string }> = [];
          for (const finding of report.findings) {
            const findingId = `${report.researchId}_${finding.id}`;
            for (const evId of finding.evidenceIds) {
              if (validEvidenceIds.has(evId)) {
                joinRows.push({ findingId, evidenceId: evId });
              }
            }
          }

          if (joinRows.length > 0) {
            await tx.findingEvidence.createMany({
              skipDuplicates: true,
              data: joinRows,
            });
          }
        }
      },
      { maxWait: 10_000, timeout: 15_000 }
    );
  } catch (err) {
    logger.warn("Database persistence skipped/failed; report kept in memory", {
      researchId: report.researchId,
      reason: err instanceof Error ? err.message : "unknown",
    });
  }
}

export async function getPersistedResearchReport(
  researchId: string
): Promise<ResearchReportResponse | null> {
  const mem = memoryReports.get(researchId);
  if (mem) return mem;

  if (!hasDatabase()) return null;

  try {
    const job = await prisma.researchJob.findUnique({
      where: { id: researchId },
      include: {
        evidence: { orderBy: { createdAt: "asc" } },
        calculations: { orderBy: { createdAt: "asc" } },
        findings: {
          orderBy: { displayOrder: "asc" },
          include: { evidences: true },
        },
      },
    });

    if (!job) return null;

    memoryReportOwners.set(job.id, job.userId ?? null);

    const evidence: EvidenceRecordDTO[] = job.evidence.map((e) => ({
      id: e.id,
      researchJobId: e.researchJobId,
      source: e.source,
      endpoint: e.endpoint,
      assetCmcId: e.assetCmcId,
      requestParams: (e.requestParams ?? {}) as Record<string, unknown>,
      dataSnapshot: e.dataSnapshot,
      retrievedAt: e.retrievedAt.toISOString(),
      sourceTimestamp: e.sourceTimestamp?.toISOString() ?? null,
      classification: e.classification,
      validationStatus: e.validationStatus,
      qualityNotes: e.qualityNotes,
      dataMode: (e.qualityNotes?.includes("DEMO_FIXTURE")
        ? "DEMO_FIXTURE"
        : "LIVE") as DataMode,
    }));

    const calculations: CalculationResult[] = job.calculations.map((c) => ({
      id: c.id,
      metric: c.metric,
      value: c.value,
      unit: c.unit,
      formula: c.formula,
      inputs: (c.inputs ?? {}) as Record<string, string | number>,
      periodStart: c.periodStart?.toISOString() ?? "",
      periodEnd: c.periodEnd?.toISOString() ?? "",
      evidenceIds: c.evidenceIds,
      calculationVersion: c.version,
      status: c.status,
      limitation: c.limitation ?? undefined,
    }));

    const findings: ResearchFindingOutput[] = job.findings.map((f) => ({
      id: f.id.replace(`${job.id}_`, ""),
      statement: f.statement,
      classification: f.classification,
      calculationId: f.calculationId ?? undefined,
      evidenceIds: f.evidences.map((fe) => fe.evidenceId),
      limitations: f.limitations ?? undefined,
      displayOrder: f.displayOrder,
    }));

    const dataMode: DataMode = evidence.some(
      (e) => e.dataMode === "DEMO_FIXTURE"
    )
      ? "DEMO_FIXTURE"
      : "LIVE";

    return {
      researchId: job.id,
      status: job.status,
      question: job.question,
      dataMode,
      model: job.model,
      scope: {
        currency: "USD",
        periodDays: job.periodDays,
        periodStart: job.periodStart?.toISOString() ?? null,
        periodEnd: job.periodEnd?.toISOString() ?? null,
        assets: [],
      },
      executiveSummary: job.summary,
      findings,
      calculations,
      evidence,
      comparison: null,
      methodology: job.methodology,
      limitations: Array.isArray(job.limitations)
        ? (job.limitations as string[])
        : [],
      nextQuestion: job.nextQuestion,
      stageHistory: Array.isArray(job.stageHistory)
        ? (job.stageHistory as unknown as StageTransition[])
        : [],
      usage: {
        cmcCalls: job.cmcCallCount,
        geminiToolCalls: job.geminiToolCalls,
      },
      generatedAt: (job.completedAt ?? job.createdAt).toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Fetch a single research report ONLY if it belongs to the active wallet user
 * or the active guest browser session. Prevents cross-wallet data leaks.
 */
export async function getScopedResearchReport(params: {
  researchId: string;
  userId?: string | null;
  allowedReportIds?: readonly string[];
}): Promise<ResearchReportResponse | null> {
  const { researchId, userId, allowedReportIds } = params;

  let ownerId: string | null | undefined = memoryReportOwners.get(researchId);

  if (ownerId === undefined && hasDatabase()) {
    try {
      const row = await prisma.researchJob.findUnique({
        where: { id: researchId },
        select: { userId: true },
      });
      if (!row) return null;
      ownerId = row.userId ?? null;
      memoryReportOwners.set(researchId, ownerId);
    } catch {
      return null;
    }
  }

  if (ownerId) {
    // Report belongs to a specific connected wallet user
    if (!userId || ownerId !== userId) {
      return null;
    }
    return getPersistedResearchReport(researchId);
  }

  // Unowned (guest) report: only visible to the guest whose cookie lists this ID
  if (!allowedReportIds || !allowedReportIds.includes(researchId)) {
    return null;
  }
  return getPersistedResearchReport(researchId);
}

export interface ListReportsScope {
  limit?: number;
  /** Connected wallet user ID. When set, ONLY this wallet's reports are returned. */
  userId?: string | null;
  /** Guest browser session report IDs (from HttpOnly cookie). Used when userId is null. */
  allowedReportIds?: readonly string[];
}

export async function listRecentResearchReports(
  limitOrScope: number | ListReportsScope = 15
): Promise<ResearchReportResponse[]> {
  // Backwards-compatible internal call with a plain number
  if (typeof limitOrScope === "number") {
    const limit = limitOrScope;
    const memList = Array.from(memoryReports.values()).sort(
      (a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt)
    );
    if (!hasDatabase()) return memList.slice(0, limit);
    try {
      const jobs = await prisma.researchJob.findMany({
        orderBy: { createdAt: "desc" },
        take: limit,
        select: { id: true },
      });
      const reports = await Promise.all(
        jobs.map((j) => getPersistedResearchReport(j.id))
      );
      const merged = new Map<string, ResearchReportResponse>();
      for (const r of reports) if (r) merged.set(r.researchId, r);
      for (const r of memList) if (!merged.has(r.researchId)) merged.set(r.researchId, r);
      return Array.from(merged.values())
        .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
        .slice(0, limit);
    } catch {
      return memList.slice(0, limit);
    }
  }

  const limit = Math.min(Math.max(limitOrScope.limit ?? 15, 1), 50);
  const { userId, allowedReportIds } = limitOrScope;

  // Connected wallet: strictly scoped to THIS wallet's userId
  if (userId) {
    const memList = Array.from(memoryReports.values())
      .filter((r) => memoryReportOwners.get(r.researchId) === userId)
      .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt));

    if (!hasDatabase()) {
      return memList.slice(0, limit);
    }

    try {
      const jobs = await prisma.researchJob.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: { id: true },
      });

      const reports = await Promise.all(
        jobs.map((j) => getPersistedResearchReport(j.id))
      );
      const merged = new Map<string, ResearchReportResponse>();
      for (const r of reports) {
        if (r) merged.set(r.researchId, r);
      }
      for (const r of memList) {
        if (!merged.has(r.researchId)) merged.set(r.researchId, r);
      }

      return Array.from(merged.values())
        .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
        .slice(0, limit);
    } catch {
      return memList.slice(0, limit);
    }
  }

  // Guest session: ONLY return reports explicitly created in THIS browser session
  const allowed = (allowedReportIds ?? []).slice(0, limit);
  if (allowed.length === 0) {
    return [];
  }

  const reports = await Promise.all(
    allowed.map((id) =>
      getScopedResearchReport({
        researchId: id,
        userId: null,
        allowedReportIds: allowed,
      })
    )
  );

  return reports
    .filter((r): r is ResearchReportResponse => r !== null)
    .sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
    .slice(0, limit);
}
