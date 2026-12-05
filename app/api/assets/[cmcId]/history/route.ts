import { NextResponse } from "next/server";
import { getAssetHistoryById } from "@/src/modules/market/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function GET(
  request: Request,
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

    const { searchParams } = new URL(request.url);
    const daysRaw = Number(searchParams.get("days") ?? 30);
    const days = Number.isFinite(daysRaw) ? Math.floor(daysRaw) : 30;
    const interval =
      searchParams.get("interval") === "hourly" ? "hourly" : "daily";

    const data = await getAssetHistoryById({ cmcId, days, interval });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
