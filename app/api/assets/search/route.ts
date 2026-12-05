import { NextResponse } from "next/server";
import { searchAssets } from "@/src/modules/assets/resolver";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const limitRaw = Number(searchParams.get("limit") ?? 10);
    const data = await searchAssets(q, {
      limit: Number.isFinite(limitRaw) ? limitRaw : 10,
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
