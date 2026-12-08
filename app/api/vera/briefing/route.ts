import { NextResponse } from "next/server";
import { getVeraDailyBriefing, type VeraVoiceId } from "@/src/modules/vera/voice";
import { toErrorResponse } from "@/src/shared/errors";

export const maxDuration = 35;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const voiceRaw = searchParams.get("voice") ?? "Kore";
    const allowed: VeraVoiceId[] = ["Kore", "Aoede", "Zephyr", "Puck"];
    const voice: VeraVoiceId = allowed.includes(voiceRaw as VeraVoiceId)
      ? (voiceRaw as VeraVoiceId)
      : "Kore";

    const data = await getVeraDailyBriefing(voice);
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
