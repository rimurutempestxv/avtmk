import { NextResponse } from "next/server";
import { getVeraIntelligence } from "@/src/modules/vera/engine";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET() {
  try {
    const intelligence = await getVeraIntelligence();
    return NextResponse.json(
      {
        success: true,
        data: intelligence,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
