import crypto from "node:crypto";
import Decimal from "decimal.js";
import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import { fetchCmcLatestQuotes } from "@/src/integrations/cmc/client";
import { resolveAssetById } from "@/src/modules/assets/resolver";
import { AppError } from "@/src/shared/errors";
import type { AssetIdentity } from "@/src/shared/types";

export interface WatchlistItemDTO {
  id: string;
  asset: AssetIdentity;
  createdAt: string;
}

export interface WatchlistDTO {
  id: string;
  name: string;
  items: WatchlistItemDTO[];
}

export interface PriceAlertDTO {
  id: string;
  userId: string;
  asset: AssetIdentity;
  metric: "price_usd";
  operator: "ABOVE" | "BELOW";
  thresholdUsd: string;
  cooldownSeconds: number;
  active: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface AlertEvaluationHit {
  alertId: string;
  assetSymbol: string;
  assetCmcId: number;
  operator: "ABOVE" | "BELOW";
  thresholdUsd: string;
  observedPriceUsd: string;
  quoteTimestamp: string;
  triggeredAt: string;
}

const DEFAULT_DEMO_USER = "demo_user";

const globalForAlerts = globalThis as unknown as {
  verityMemoryWatchlists?: Map<string, WatchlistDTO>;
  verityMemoryAlerts?: Map<string, PriceAlertDTO>;
};

const memoryWatchlists =
  globalForAlerts.verityMemoryWatchlists ?? new Map<string, WatchlistDTO>();
const memoryAlerts =
  globalForAlerts.verityMemoryAlerts ?? new Map<string, PriceAlertDTO>();

if (process.env.NODE_ENV !== "production") {
  globalForAlerts.verityMemoryWatchlists = memoryWatchlists;
  globalForAlerts.verityMemoryAlerts = memoryAlerts;
}

function hasDatabase(): boolean {
  const env = getServerEnv();
  return Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
}

/**
 * Pure deterministic alert evaluation predicate (Blueprint §13.4 & §15.1).
 */
export function shouldTriggerPriceAlert(params: {
  operator: "ABOVE" | "BELOW";
  thresholdUsd: string;
  observedPriceUsd: string | null;
  cooldownSeconds: number;
  lastTriggeredAt: string | null;
  active: boolean;
  nowMs?: number;
}): boolean {
  if (!params.active || !params.observedPriceUsd) return false;

  const now = params.nowMs ?? Date.now();
  if (params.lastTriggeredAt) {
    const elapsedSec = (now - Date.parse(params.lastTriggeredAt)) / 1000;
    if (elapsedSec < params.cooldownSeconds) {
      return false;
    }
  }

  let threshold: Decimal;
  let observed: Decimal;
  try {
    threshold = new Decimal(params.thresholdUsd);
    observed = new Decimal(params.observedPriceUsd);
    if (!threshold.isFinite() || !observed.isFinite() || threshold.lte(0)) {
      return false;
    }
  } catch {
    return false;
  }

  return params.operator === "ABOVE"
    ? observed.gte(threshold)
    : observed.lte(threshold);
}

async function ensureDbUser(userId: string): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) return existing.id;
  const created = await prisma.user.create({
    data: { id: userId },
  });
  return created.id;
}

async function ensureDbAsset(asset: AssetIdentity): Promise<string> {
  const upserted = await prisma.asset.upsert({
    where: { cmcId: asset.cmcId },
    create: {
      cmcId: asset.cmcId,
      name: asset.name,
      symbol: asset.symbol,
      slug: asset.slug,
      rank: asset.rank,
      isActive: asset.isActive,
    },
    update: {
      name: asset.name,
      symbol: asset.symbol,
      slug: asset.slug,
      rank: asset.rank,
      isActive: asset.isActive,
    },
  });
  return upserted.id;
}

export async function getUserWatchlist(
  userId = DEFAULT_DEMO_USER
): Promise<WatchlistDTO> {
  if (!hasDatabase()) {
    let wl = memoryWatchlists.get(userId);
    if (!wl) {
      wl = { id: `wl_${userId}`, name: "Primary Watchlist", items: [] };
      memoryWatchlists.set(userId, wl);
    }
    return wl;
  }

  try {
    await ensureDbUser(userId);
    let wl = await prisma.watchlist.findFirst({
      where: { userId },
      include: { items: { include: { asset: true }, orderBy: { createdAt: "desc" } } },
    });
    if (!wl) {
      wl = await prisma.watchlist.create({
        data: { userId, name: "Primary Watchlist" },
        include: { items: { include: { asset: true } } },
      });
    }
    return {
      id: wl.id,
      name: wl.name,
      items: wl.items.map((item) => ({
        id: item.id,
        createdAt: item.createdAt.toISOString(),
        asset: {
          cmcId: item.asset.cmcId,
          name: item.asset.name,
          symbol: item.asset.symbol,
          slug: item.asset.slug,
          rank: item.asset.rank,
          isActive: item.asset.isActive,
        },
      })),
    };
  } catch {
    return memoryWatchlists.get(userId) ?? {
      id: `wl_${userId}`,
      name: "Primary Watchlist",
      items: [],
    };
  }
}

export async function addToUserWatchlist(params: {
  cmcId: number;
  userId?: string;
}): Promise<WatchlistDTO> {
  const userId = params.userId ?? DEFAULT_DEMO_USER;
  const { asset } = await resolveAssetById(params.cmcId);

  if (!hasDatabase()) {
    const wl = await getUserWatchlist(userId);
    if (!wl.items.some((i) => i.asset.cmcId === asset.cmcId)) {
      wl.items.unshift({
        id: `wli_${crypto.randomBytes(4).toString("hex")}`,
        asset,
        createdAt: new Date().toISOString(),
      });
    }
    memoryWatchlists.set(userId, wl);
    return wl;
  }

  await ensureDbUser(userId);
  const assetDbId = await ensureDbAsset(asset);
  const wl = await getUserWatchlist(userId);

  await prisma.watchlistItem.upsert({
    where: {
      watchlistId_assetId: {
        watchlistId: wl.id,
        assetId: assetDbId,
      },
    },
    create: {
      watchlistId: wl.id,
      assetId: assetDbId,
    },
    update: {},
  });

  return getUserWatchlist(userId);
}

export async function removeFromUserWatchlist(params: {
  cmcId: number;
  userId?: string;
}): Promise<WatchlistDTO> {
  const userId = params.userId ?? DEFAULT_DEMO_USER;

  if (!hasDatabase()) {
    const wl = await getUserWatchlist(userId);
    wl.items = wl.items.filter((i) => i.asset.cmcId !== params.cmcId);
    memoryWatchlists.set(userId, wl);
    return wl;
  }

  const wl = await getUserWatchlist(userId);
  const asset = await prisma.asset.findUnique({ where: { cmcId: params.cmcId } });
  if (asset) {
    await prisma.watchlistItem.deleteMany({
      where: { watchlistId: wl.id, assetId: asset.id },
    });
  }
  return getUserWatchlist(userId);
}

export async function listUserAlerts(
  userId = DEFAULT_DEMO_USER
): Promise<PriceAlertDTO[]> {
  if (!hasDatabase()) {
    return Array.from(memoryAlerts.values())
      .filter((a) => a.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  try {
    const rows = await prisma.alert.findMany({
      where: { userId },
      include: { asset: true },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      asset: {
        cmcId: row.asset.cmcId,
        name: row.asset.name,
        symbol: row.asset.symbol,
        slug: row.asset.slug,
        rank: row.asset.rank,
        isActive: row.asset.isActive,
      },
      metric: "price_usd",
      operator: row.operator,
      thresholdUsd: row.threshold,
      cooldownSeconds: row.cooldownSeconds,
      active: row.active,
      lastTriggeredAt: row.lastTriggeredAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch {
    return Array.from(memoryAlerts.values()).filter((a) => a.userId === userId);
  }
}

export async function createPriceAlert(params: {
  cmcId: number;
  operator: "ABOVE" | "BELOW";
  thresholdUsd: string;
  cooldownSeconds?: number;
  userId?: string;
}): Promise<PriceAlertDTO> {
  const userId = params.userId ?? DEFAULT_DEMO_USER;
  const cooldownSeconds = Math.max(60, Math.min(params.cooldownSeconds ?? 3600, 86_400));

  let thresholdDec: Decimal;
  try {
    thresholdDec = new Decimal(params.thresholdUsd);
    if (!thresholdDec.isFinite() || thresholdDec.lte(0)) {
      throw new Error("Threshold must be positive");
    }
  } catch {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Alert threshold must be a positive USD decimal value.",
    });
  }

  const { asset } = await resolveAssetById(params.cmcId);
  const thresholdStr = thresholdDec.toString();

  if (!hasDatabase()) {
    const alert: PriceAlertDTO = {
      id: `alrt_${crypto.randomBytes(5).toString("hex")}`,
      userId,
      asset,
      metric: "price_usd",
      operator: params.operator,
      thresholdUsd: thresholdStr,
      cooldownSeconds,
      active: true,
      lastTriggeredAt: null,
      createdAt: new Date().toISOString(),
    };
    memoryAlerts.set(alert.id, alert);
    return alert;
  }

  await ensureDbUser(userId);
  const assetDbId = await ensureDbAsset(asset);
  const created = await prisma.alert.create({
    data: {
      userId,
      assetId: assetDbId,
      metric: "price_usd",
      operator: params.operator,
      threshold: thresholdStr,
      cooldownSeconds,
      active: true,
    },
    include: { asset: true },
  });

  return {
    id: created.id,
    userId: created.userId,
    asset,
    metric: "price_usd",
    operator: created.operator,
    thresholdUsd: created.threshold,
    cooldownSeconds: created.cooldownSeconds,
    active: created.active,
    lastTriggeredAt: created.lastTriggeredAt?.toISOString() ?? null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function deletePriceAlert(params: {
  alertId: string;
  userId?: string;
}): Promise<boolean> {
  const userId = params.userId ?? DEFAULT_DEMO_USER;

  if (!hasDatabase()) {
    const existing = memoryAlerts.get(params.alertId);
    if (!existing || existing.userId !== userId) return false;
    memoryAlerts.delete(params.alertId);
    return true;
  }

  const res = await prisma.alert.deleteMany({
    where: { id: params.alertId, userId },
  });
  return res.count > 0;
}

export async function evaluateActiveAlerts(
  userId?: string
): Promise<{ evaluated: number; triggered: AlertEvaluationHit[] }> {
  const alerts = userId
    ? await listUserAlerts(userId)
    : !hasDatabase()
      ? Array.from(memoryAlerts.values())
      : (
          await prisma.alert.findMany({
            where: { active: true },
            include: { asset: true },
          })
        ).map((row) => ({
          id: row.id,
          userId: row.userId,
          asset: {
            cmcId: row.asset.cmcId,
            name: row.asset.name,
            symbol: row.asset.symbol,
            slug: row.asset.slug,
            rank: row.asset.rank,
            isActive: row.asset.isActive,
          },
          metric: "price_usd" as const,
          operator: row.operator,
          thresholdUsd: row.threshold,
          cooldownSeconds: row.cooldownSeconds,
          active: row.active,
          lastTriggeredAt: row.lastTriggeredAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        }));

  const activeAlerts = alerts.filter((a) => a.active);
  if (activeAlerts.length === 0) {
    return { evaluated: 0, triggered: [] };
  }

  const cmcIds = Array.from(new Set(activeAlerts.map((a) => a.asset.cmcId)));
  const quotesRes = await fetchCmcLatestQuotes(cmcIds);
  const quoteMap = new Map(quotesRes.data.map((q) => [q.cmcId, q]));

  const triggered: AlertEvaluationHit[] = [];
  const nowIso = new Date().toISOString();

  for (const alert of activeAlerts) {
    const quote = quoteMap.get(alert.asset.cmcId);
    if (!quote?.priceUsd) continue;

    const hit = shouldTriggerPriceAlert({
      operator: alert.operator,
      thresholdUsd: alert.thresholdUsd,
      observedPriceUsd: quote.priceUsd,
      cooldownSeconds: alert.cooldownSeconds,
      lastTriggeredAt: alert.lastTriggeredAt,
      active: alert.active,
    });

    if (hit) {
      if (!hasDatabase()) {
        const mem = memoryAlerts.get(alert.id);
        if (mem) mem.lastTriggeredAt = nowIso;
      } else {
        await prisma.alert.update({
          where: { id: alert.id },
          data: { lastTriggeredAt: new Date(nowIso) },
        });
      }

      triggered.push({
        alertId: alert.id,
        assetSymbol: alert.asset.symbol,
        assetCmcId: alert.asset.cmcId,
        operator: alert.operator,
        thresholdUsd: alert.thresholdUsd,
        observedPriceUsd: quote.priceUsd,
        quoteTimestamp: quote.quoteTimestamp,
        triggeredAt: nowIso,
      });
    }
  }

  return {
    evaluated: activeAlerts.length,
    triggered,
  };
}
