import { NextResponse } from "next/server";
import {
  fetchCmcAssetInfo,
  fetchCmcFearAndGreed,
} from "@/src/integrations/cmc/client";
import { resolveAssetById } from "@/src/modules/assets/resolver";
import { getAssetQuoteById } from "@/src/modules/market/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cmcId: string }> }
) {
  try {
    const { cmcId: rawId } = await context.params;
    const cmcId = Number(rawId);
    if (!Number.isInteger(cmcId) || cmcId <= 0) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Asset ID must be a positive integer CMC ID.",
      });
    }

    const [assetRes, quoteRes, infoRes, fgRes] = await Promise.all([
      resolveAssetById(cmcId),
      getAssetQuoteById(cmcId),
      fetchCmcAssetInfo(cmcId).catch(() => null),
      fetchCmcFearAndGreed().catch(() => null),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        asset: assetRes.asset,
        quote: quoteRes.quote,
        info: infoRes?.data ?? null,
        fearAndGreed: fgRes?.data ?? null,
        meta: quoteRes.meta,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
