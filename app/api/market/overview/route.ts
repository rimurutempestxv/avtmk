import { NextResponse } from "next/server";
import { getMarketOverview } from "@/src/modules/market/service";
import { toErrorResponse } from "@/src/shared/errors";
import { clientIpFromRequest, enforceRateLimit } from "@/src/shared/rate-limit";

export async function GET(request: Request) {
  try {
    enforceRateLimit({
      key: `market:overview:${clientIpFromRequest(request)}`,
      maxRequests: 60,
      windowMs: 60_000,
    });
    const data = await getMarketOverview();
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
