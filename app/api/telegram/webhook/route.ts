import { NextResponse } from "next/server";
import { verifyTelegramSecretToken } from "@/src/integrations/telegram/client";
import { handleTelegramUpdate } from "@/src/integrations/telegram/handler";
import { telegramUpdateSchema } from "@/src/integrations/telegram/types";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const secretHeader = request.headers.get("x-telegram-bot-api-secret-token");
    if (!verifyTelegramSecretToken(secretHeader)) {
      throw new AppError({
        code: "UNAUTHORIZED",
        message: "Invalid Telegram webhook secret token.",
      });
    }

    const body = await request.json().catch(() => null);
    const parsed = telegramUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Malformed Telegram update payload.",
      });
    }

    const result = await handleTelegramUpdate(parsed.data);
    return NextResponse.json({
      success: true,
      data: {
        duplicate: result.duplicate,
        processed: true,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
