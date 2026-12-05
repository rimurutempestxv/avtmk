import { NextResponse } from "next/server";
import { z } from "zod";
import { compareAssetsByIds } from "@/src/modules/market/compare";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const compareSchema = z.object({
  cmcIds: z.array(z.number().int().positive()).min(2).max(5),
  periodDays: z.number().int().min(2).max(365).default(30),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = compareSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Provide 2 to 5 valid numeric CMC IDs and a period between 2 and 365 days.",
        details: { issues: parsed.error.issues },
      });
    }

    const report = await compareAssetsByIds(parsed.data);
    return NextResponse.json({ success: true, data: report });
  } catch (err) {
    return toErrorResponse(err);
  }
}
