import { getServerEnv } from "@/src/config/env";
import { prisma } from "@/src/db/prisma";
import {
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/src/integrations/telegram/client";
import type { TelegramUpdatePayload } from "@/src/integrations/telegram/types";
import {
  addToUserWatchlist,
  createPriceAlert,
  getUserWatchlist,
  listUserAlerts,
} from "@/src/modules/alerts/service";
import { resolveAssetStrict } from "@/src/modules/assets/resolver";
import { getAssetQuoteById, getMarketOverview } from "@/src/modules/market/service";
import { runResearchJob } from "@/src/modules/research/orchestrator";
import { AppError } from "@/src/shared/errors";

const globalForTg = globalThis as unknown as {
  veritySeenTelegramUpdates?: Set<string>;
};

const seenUpdates =
  globalForTg.veritySeenTelegramUpdates ?? new Set<string>();
if (process.env.NODE_ENV !== "production") {
  globalForTg.veritySeenTelegramUpdates = seenUpdates;
}

async function claimUpdateId(
  updateId: string,
  meta: { chatId?: string; telegramUserId?: string; command?: string }
): Promise<boolean> {
  if (seenUpdates.has(updateId)) {
    return false;
  }

  const env = getServerEnv();
  if (env.DATABASE_URL) {
    try {
      await prisma.telegramUpdate.create({
        data: {
          updateId,
          chatId: meta.chatId ?? null,
          telegramUserId: meta.telegramUserId ?? null,
          command: meta.command ?? null,
          status: "RECEIVED",
        },
      });
    } catch {
      // Unique constraint violation => duplicate delivery
      seenUpdates.add(updateId);
      return false;
    }
  }

  seenUpdates.add(updateId);
  return true;
}

async function markUpdateStatus(
  updateId: string,
  status: "PROCESSED" | "FAILED" | "IGNORED",
  errorMessage?: string
): Promise<void> {
  const env = getServerEnv();
  if (!env.DATABASE_URL) return;
  try {
    await prisma.telegramUpdate.update({
      where: { updateId },
      data: {
        status,
        processedAt: new Date(),
        errorMessage: errorMessage ?? null,
      },
    });
  } catch {
    // Non-blocking audit update
  }
}

export async function handleTelegramUpdate(
  payload: TelegramUpdatePayload
): Promise<{ duplicate: boolean; replyText: string }> {
  const updateId = String(payload.update_id);
  const message = payload.message;
  const text = message?.text?.trim() ?? "";
  const chatId = message?.chat.id;
  const telegramUserId = message?.from?.id
    ? `tg_${message.from.id}`
    : "demo_user";

  const firstToken = text.split(/\s+/)[0]?.toLowerCase() ?? "";
  const command = firstToken.split("@")[0] ?? "";

  const claimed = await claimUpdateId(updateId, {
    chatId: chatId !== undefined ? String(chatId) : undefined,
    telegramUserId,
    command,
  });

  if (!claimed) {
    return { duplicate: true, replyText: "" };
  }

  if (!message || chatId === undefined || !text) {
    await markUpdateStatus(updateId, "IGNORED");
    return { duplicate: false, replyText: "" };
  }

  const env = getServerEnv();
  const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const parts = text.split(/\s+/).slice(1);

  let reply = "";

  try {
    switch (command) {
      case "/start":
      case "/help": {
        reply = [
          "<b>Verity Markets</b> — Know the market. Verify the signal.",
          "",
          "Every figure is resolved via CoinMarketCap IDs and computed deterministically on the backend.",
          "",
          "<b>Commands:</b>",
          "• <code>/market</code> — Global crypto market snapshot",
          "• <code>/price BTC</code> — Latest USD quote &amp; timestamps",
          "• <code>/analyze BTC</code> — Evidence-backed 30-day asset report",
          "• <code>/compare BTC ETH</code> — Aligned 30-day comparison",
          "• <code>/watch BTC</code> / <code>/watchlist</code> — Manage watchlist",
          "• <code>/alert BTC above 100000</code> / <code>/alerts</code> — Threshold alerts",
        ].join("\n");
        break;
      }

      case "/market": {
        const overview = await getMarketOverview();
        const g = overview.global;
        reply = [
          `<b>Global Crypto Market</b> (${escapeTelegramHtml(g.dataMode)})`,
          `• Total Market Cap: <b>$${Number(g.totalMarketCapUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}</b>`,
          `• 24h Volume: <b>$${Number(g.totalVolume24hUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}</b>`,
          `• BTC Dominance: <b>${g.btcDominance?.toFixed(2) ?? "N/A"}%</b> | ETH: <b>${g.ethDominance?.toFixed(2) ?? "N/A"}%</b>`,
          `• Source timestamp: <code>${escapeTelegramHtml(g.quoteTimestamp)}</code>`,
          `• Web dashboard: ${escapeTelegramHtml(appUrl)}`,
        ].join("\n");
        break;
      }

      case "/price": {
        const query = parts[0];
        if (!query) {
          reply = "Usage: <code>/price BTC</code> or <code>/price 1</code> (CMC ID).";
          break;
        }
        const { asset } = await resolveAssetStrict(query);
        const { quote } = await getAssetQuoteById(asset.cmcId);
        reply = [
          `<b>${escapeTelegramHtml(asset.name)} (${escapeTelegramHtml(asset.symbol)})</b> · CMC #${asset.cmcId}`,
          `• Price: <b>$${escapeTelegramHtml(quote.priceUsd ?? "N/A")} USD</b>`,
          `• 24h Change: <b>${quote.percentChange24h?.toFixed(2) ?? "N/A"}%</b>`,
          `• Market Cap: $${Number(quote.marketCapUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
          `• 24h Volume: $${Number(quote.volume24hUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
          `• Source: CoinMarketCap (${escapeTelegramHtml(quote.dataMode)}) · <code>${escapeTelegramHtml(quote.quoteTimestamp)}</code>`,
        ].join("\n");
        break;
      }

      case "/analyze": {
        const target = parts.join(" ");
        if (!target) {
          reply = "Usage: <code>/analyze BTC</code>";
          break;
        }
        const report = await runResearchJob({
          question: `Analyze ${target} over the last 30 days including return and volume behavior.`,
          idempotencyKey: `tg_${updateId}`,
          userId: telegramUserId,
        });
        const topFindings = report.findings
          .slice(0, 3)
          .map(
            (f) =>
              `• [${escapeTelegramHtml(f.classification)}] ${escapeTelegramHtml(f.statement)}`
          )
          .join("\n");
        reply = [
          `<b>Verity Research · ${escapeTelegramHtml(report.researchId)}</b>`,
          escapeTelegramHtml(report.executiveSummary ?? ""),
          "",
          topFindings,
          "",
          `Inspect full evidence ledger: ${escapeTelegramHtml(`${appUrl}/research?id=${report.researchId}`)}`,
        ].join("\n");
        break;
      }

      case "/compare": {
        if (parts.length < 2) {
          reply = "Usage: <code>/compare BTC ETH</code> (up to 5 assets)";
          break;
        }
        const report = await runResearchJob({
          question: `Compare ${parts.slice(0, 5).join(" and ")} over the last 30 days and explain which performed better.`,
          idempotencyKey: `tg_${updateId}`,
          userId: telegramUserId,
        });
        const topFindings = report.findings
          .slice(0, 4)
          .map(
            (f) =>
              `• [${escapeTelegramHtml(f.classification)}] ${escapeTelegramHtml(f.statement)}`
          )
          .join("\n");
        reply = [
          `<b>Verity Comparison · ${escapeTelegramHtml(report.researchId)}</b>`,
          escapeTelegramHtml(report.executiveSummary ?? ""),
          "",
          topFindings,
          "",
          `Inspect chart &amp; evidence: ${escapeTelegramHtml(`${appUrl}/research?id=${report.researchId}`)}`,
        ].join("\n");
        break;
      }

      case "/watch": {
        const query = parts[0];
        if (!query) {
          reply = "Usage: <code>/watch BTC</code>";
          break;
        }
        const { asset } = await resolveAssetStrict(query);
        await addToUserWatchlist({ cmcId: asset.cmcId, userId: telegramUserId });
        reply = `Added <b>${escapeTelegramHtml(asset.name)} (${escapeTelegramHtml(asset.symbol)})</b> [CMC #${asset.cmcId}] to your watchlist.`;
        break;
      }

      case "/watchlist": {
        const wl = await getUserWatchlist(telegramUserId);
        if (wl.items.length === 0) {
          reply = "Your watchlist is empty. Add an asset with <code>/watch BTC</code>.";
        } else {
          reply = [
            "<b>Your Watchlist:</b>",
            ...wl.items.map(
              (i) =>
                `• ${escapeTelegramHtml(i.asset.name)} (${escapeTelegramHtml(i.asset.symbol)}) — CMC #${i.asset.cmcId}`
            ),
          ].join("\n");
        }
        break;
      }

      case "/alert": {
        // Supports `/alert BTC above 100000` or `/alert BTC 100000` (asks direction if omitted)
        const symbol = parts[0];
        if (!symbol || parts.length < 2) {
          reply =
            "Usage: <code>/alert BTC above 100000</code> or <code>/alert ETH below 3000</code>.\n<i>Note: alerts are checked periodically with a cooldown and may not fire at exact tick crossing.</i>";
          break;
        }
        const dirRaw = parts[1]?.toLowerCase();
        if (dirRaw !== "above" && dirRaw !== "below") {
          reply = `Please specify direction (<code>above</code> or <code>below</code>): e.g. <code>/alert ${escapeTelegramHtml(symbol.toUpperCase())} above ${escapeTelegramHtml(parts[1] ?? "100000")}</code>`;
          break;
        }
        const threshold = parts[2];
        if (!threshold) {
          reply = `Missing USD threshold price. Example: <code>/alert ${escapeTelegramHtml(symbol.toUpperCase())} ${dirRaw} 100000</code>`;
          break;
        }
        const { asset } = await resolveAssetStrict(symbol);
        const alert = await createPriceAlert({
          cmcId: asset.cmcId,
          operator: dirRaw === "above" ? "ABOVE" : "BELOW",
          thresholdUsd: threshold,
          userId: telegramUserId,
        });
        reply = `Alert created (<code>${escapeTelegramHtml(alert.id)}</code>): notify when <b>${escapeTelegramHtml(asset.symbol)}</b> is <b>${alert.operator} $${escapeTelegramHtml(alert.thresholdUsd)} USD</b> (cooldown ${alert.cooldownSeconds}s; periodic check).`;
        break;
      }

      case "/alerts": {
        const alerts = await listUserAlerts(telegramUserId);
        if (alerts.length === 0) {
          reply =
            "You have no active alerts. Create one with <code>/alert BTC above 100000</code>.";
        } else {
          reply = [
            "<b>Active Price Alerts (Periodic Check):</b>",
            ...alerts.map(
              (a) =>
                `• ${escapeTelegramHtml(a.asset.symbol)} ${a.operator} $${escapeTelegramHtml(a.thresholdUsd)} USD (cooldown ${a.cooldownSeconds}s)`
            ),
          ].join("\n");
        }
        break;
      }

      default: {
        // Treat plain text messages as research questions
        const report = await runResearchJob({
          question: text,
          idempotencyKey: `tg_${updateId}`,
          userId: telegramUserId,
        });
        reply = [
          `<b>Verity Research · ${escapeTelegramHtml(report.researchId)}</b>`,
          escapeTelegramHtml(report.executiveSummary ?? ""),
          "",
          `Full report &amp; evidence: ${escapeTelegramHtml(`${appUrl}/research?id=${report.researchId}`)}`,
        ].join("\n");
        break;
      }
    }

    await sendTelegramMessage(chatId, reply);
    await markUpdateStatus(updateId, "PROCESSED");
    return { duplicate: false, replyText: reply };
  } catch (err) {
    const errMsg =
      err instanceof AppError
        ? err.message
        : "Unable to complete that request right now.";
    reply = `<b>Verity Markets Notice:</b> ${escapeTelegramHtml(errMsg)}`;
    await sendTelegramMessage(chatId, reply);
    await markUpdateStatus(updateId, "FAILED", errMsg);
    return { duplicate: false, replyText: reply };
  }
}
