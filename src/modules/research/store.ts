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
  verityIdempotencyIndex?: Map<string, string>;
};

const memoryReports =
  globalForStore.verityMemoryReports ?? new Map<string, ResearchReportResponse>();
const idempotencyIndex =
  globalForStore.verityIdempotencyIndex ?? new Map<string, string>();

if (process.env.NODE_ENV !== "production") {
  globalForStore.verityMemoryReports = memoryReports;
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

  // Always cache in memory for fast local reads
  memoryReports.set(report.researchId, report);
  if (idempotencyKey) {
    idempotencyIndex.set(idempotencyKey, report.researchId);
  }

  if (!hasDatabase()) return;

  try {
    await prisma.$transaction(async (tx) => {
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

      // Evidence records
      for (const ev of report.evidence) {
        await tx.evidenceRecord.upsert({
          where: { id: ev.id },
          create: {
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
          },
          update: {},
        });
      }

      // Calculations
      for (const calc of report.calculations) {
        const calcId = calc.id ?? `calc_${report.researchId}_${calc.metric}`;
        await tx.calculationRecord.upsert({
          where: { id: calcId },
          create: {
            id: calcId,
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
          },
          update: {},
        });
      }

      // Findings + FindingEvidence join rows
      for (const finding of report.findings) {
        const findingId = `${report.researchId}_${finding.id}`;
        await tx.finding.upsert({
          where: { id: findingId },
          create: {
            id: findingId,
            researchJobId: report.researchId,
            statement: finding.statement,
            classification: finding.classification,
            calculationId: finding.calculationId ?? null,
            limitations: finding.limitations ?? null,
            displayOrder: finding.displayOrder ?? 0,
          },
          update: {},
        });

        for (const evId of finding.evidenceIds) {
          await tx.findingEvidence.upsert({
            where: {
              findingId_evidenceId: {
                findingId,
                evidenceId: evId,
              },
            },
            create: {
              findingId,
              evidenceId: evId,
            },
            update: {},
          });
        }
      }
    });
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

    const dataMode: DataMode = evidence.some((e) => e.dataMode === "DEMO_FIXTURE")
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

export async function listRecentResearchReports(
  limit = 15
): Promise<ResearchReportResponse[]> {
  const memList = Array.from(memoryReports.values()).sort(
    (a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt)
  );

  if (!hasDatabase()) {
    return memList.slice(0, limit);
  }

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
