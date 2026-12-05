import crypto from "node:crypto";
import { getServerEnv } from "@/src/config/env";
import { logger } from "@/src/shared/logger";

const MAX_TELEGRAM_MESSAGE_LEN = 4000;

export function verifyTelegramSecretToken(
  receivedToken: string | null
): boolean {
  const env = getServerEnv();
  const configured = env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!configured) {
    // Reject unconfigured webhook secret in production; allow only if explicitly testing
    return env.NODE_ENV !== "production";
  }
  if (!receivedToken) return false;

  const a = Buffer.from(receivedToken);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export async function sendTelegramMessage(
  chatId: string | number,
  htmlText: string
): Promise<{ ok: boolean; error?: string }> {
  const env = getServerEnv();
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    logger.info("Telegram send skipped (TELEGRAM_BOT_TOKEN not configured)", {
      chatId: String(chatId),
      preview: htmlText.slice(0, 120),
    });
    return { ok: true };
  }

  const truncated =
    htmlText.length > MAX_TELEGRAM_MESSAGE_LEN
      ? `${htmlText.slice(0, MAX_TELEGRAM_MESSAGE_LEN - 40)}\n\n<i>(Truncated; inspect full web report.)</i>`
      : htmlText;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: truncated,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.warn("Telegram sendMessage failed", {
        status: res.status,
        body: body.slice(0, 200),
      });
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    logger.warn("Telegram network error", {
      reason: err instanceof Error ? err.message : "unknown",
    });
    return { ok: false, error: "Network error" };
  }
}
