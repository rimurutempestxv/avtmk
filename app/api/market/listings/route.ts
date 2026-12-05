import { NextResponse } from "next/server";
import { getMarketListings } from "@/src/modules/market/service";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const start = Number(searchParams.get("start") ?? 1);
    const limit = Number(searchParams.get("limit") ?? 25);

    const data = await getMarketListings({
      start: Number.isFinite(start) ? start : 1,
      limit: Number.isFinite(limit) ? limit : 25,
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
