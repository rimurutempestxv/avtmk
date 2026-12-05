import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import {
  fetchCmcAssetMap,
  type CmcCallContext,
  type CmcCallMeta,
} from "@/src/integrations/cmc/client";
import { AppError } from "@/src/shared/errors";
import { logger } from "@/src/shared/logger";
import type { AssetIdentity } from "@/src/shared/types";

export interface AssetSearchResult {
  query: string;
  exactSymbolMatches: number;
  ambiguous: boolean;
  candidates: AssetIdentity[];
  meta: CmcCallMeta;
}

async function upsertAssetsToDb(assets: AssetIdentity[]): Promise<void> {
  const env = getServerEnv();
  if (!env.DATABASE_URL || assets.length === 0) return;

  try {
    await Promise.all(
      assets.slice(0, 10).map((asset) =>
        prisma.asset.upsert({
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
        })
      )
    );
  } catch (err) {
    logger.warn("Asset upsert skipped", {
      reason: err instanceof Error ? err.message : "unknown",
    });
  }
}

function rankSort(a: AssetIdentity, b: AssetIdentity): number {
  const rankA = a.rank ?? Number.MAX_SAFE_INTEGER;
  const rankB = b.rank ?? Number.MAX_SAFE_INTEGER;
  if (rankA !== rankB) return rankA - rankB;
  return a.cmcId - b.cmcId;
}

export async function searchAssets(
  rawQuery: string,
  options?: { limit?: number; ctx?: CmcCallContext }
): Promise<AssetSearchResult> {
  const query = rawQuery.trim();
  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 25);

  if (!query) {
    const { data, meta } = await fetchCmcAssetMap({ limit }, options?.ctx);
    return {
      query: "",
      exactSymbolMatches: 0,
      ambiguous: false,
      candidates: [...data].sort(rankSort).slice(0, limit),
      meta,
    };
  }

  // If user passed a numeric CMC ID directly
  if (/^\d+$/.test(query)) {
    const targetId = Number(query);
    const { data, meta } = await fetchCmcAssetMap({ limit: 500 }, options?.ctx);
    const exact = data.filter((a) => a.cmcId === targetId);
    await upsertAssetsToDb(exact);
    return {
      query,
      exactSymbolMatches: exact.length,
      ambiguous: false,
      candidates: exact,
      meta,
    };
  }

  const upper = query.toUpperCase();
  const lower = query.toLowerCase();

  // Fetch map (try exact symbol query first if ticker-like, then broader map)
  const { data: fullMap, meta } = await fetchCmcAssetMap(
    { limit: 500 },
    options?.ctx
  );

  const exactSymbol = fullMap
    .filter((a) => a.symbol.toUpperCase() === upper)
    .sort(rankSort);
  const exactNameOrSlug = fullMap
    .filter(
      (a) =>
        a.name.toLowerCase() === lower || a.slug.toLowerCase() === lower
    )
    .sort(rankSort);
  const partialMatches = fullMap
    .filter(
      (a) =>
        a.symbol.toUpperCase().includes(upper) ||
        a.name.toLowerCase().includes(lower) ||
        a.slug.toLowerCase().includes(lower)
    )
    .sort(rankSort);

  const seen = new Set<number>();
  const merged: AssetIdentity[] = [];
  for (const list of [exactNameOrSlug, exactSymbol, partialMatches]) {
    for (const item of list) {
      if (!seen.has(item.cmcId)) {
        seen.add(item.cmcId);
        merged.push(item);
      }
    }
  }

  const candidates = merged.slice(0, limit);
  await upsertAssetsToDb(candidates);

  // Ambiguous whenever multiple assets share the exact queried ticker symbol,
  // unless the user explicitly entered a distinct unique name/slug different from the ticker.
  const uniqueNonTickerNameMatch =
    exactNameOrSlug.length === 1 &&
    exactNameOrSlug[0]!.symbol.toLowerCase() !== lower;
  const ambiguous = exactSymbol.length > 1 && !uniqueNonTickerNameMatch;

  return {
    query,
    exactSymbolMatches: exactSymbol.length,
    ambiguous,
    candidates,
    meta,
  };
}

export async function resolveAssetStrict(
  query: string,
  options?: { ctx?: CmcCallContext }
): Promise<{ asset: AssetIdentity; meta: CmcCallMeta }> {
  const result = await searchAssets(query, { limit: 10, ctx: options?.ctx });

  if (result.candidates.length === 0) {
    throw new AppError({
      code: "ASSET_NOT_FOUND",
      message: `No CoinMarketCap asset matched "${query}".`,
      retryable: false,
    });
  }

  if (result.ambiguous) {
    throw new AppError({
      code: "ASSET_AMBIGUOUS",
      message: `Symbol "${query}" matches multiple CoinMarketCap assets. Specify a CMC ID to disambiguate.`,
      retryable: false,
      details: {
        candidates: result.candidates.slice(0, 5).map((c) => ({
          cmcId: c.cmcId,
          symbol: c.symbol,
          name: c.name,
          slug: c.slug,
          rank: c.rank,
        })),
      },
    });
  }

  return {
    asset: result.candidates[0]!,
    meta: result.meta,
  };
}

export async function resolveAssetById(
  cmcId: number,
  ctx?: CmcCallContext
): Promise<{ asset: AssetIdentity; meta: CmcCallMeta }> {
  if (!Number.isInteger(cmcId) || cmcId <= 0) {
    throw new AppError({
      code: "VALIDATION_ERROR",
      message: "Invalid CoinMarketCap ID; expected a positive integer.",
    });
  }

  const result = await searchAssets(String(cmcId), { limit: 1, ctx });
  if (result.candidates.length === 0) {
    throw new AppError({
      code: "ASSET_NOT_FOUND",
      message: `Asset with CMC ID ${cmcId} was not found.`,
    });
  }

  return {
    asset: result.candidates[0]!,
    meta: result.meta,
  };
}
