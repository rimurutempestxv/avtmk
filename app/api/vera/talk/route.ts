import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/src/modules/auth/service";
import { runVeraConversationTurn } from "@/src/modules/vera/voice";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export const maxDuration = 45;

const talkBodySchema = z.object({
  message: z.string().trim().min(1, "Please say or type a question.").max(500),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "vera"]),
        text: z.string().max(1200),
      })
    )
    .max(12)
    .optional(),
  voice: z.enum(["Kore", "Aoede", "Zephyr", "Puck"]).optional(),
  speak: z.boolean().optional().default(true),
  currentPath: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    const raw = await request.json().catch(() => null);
    const parsed = talkBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid voice request.",
      });
    }

    const result = await runVeraConversationTurn({
      ...parsed.data,
      userId: session?.userId,
    });
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
