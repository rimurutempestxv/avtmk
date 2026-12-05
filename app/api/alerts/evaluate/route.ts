import { NextResponse } from "next/server";
import { evaluateActiveAlerts } from "@/src/modules/alerts/service";
import { toErrorResponse } from "@/src/shared/errors";

export async function POST() {
  try {
    const result = await evaluateActiveAlerts();
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
