import { NextResponse } from "next/server";
import { z } from "zod";
import { synthesizeVeraSpeech } from "@/src/modules/vera/voice";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export const maxDuration = 30;

const speakBodySchema = z.object({
  text: z.string().trim().min(1).max(900),
  voice: z.enum(["Kore", "Aoede", "Zephyr", "Puck"]).optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => null);
    const parsed = speakBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Provide text for VERA to speak.",
      });
    }

    const result = await synthesizeVeraSpeech(parsed.data);
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
