import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/src/config/env";
import {
  fetchCmcAssetInfo,
  fetchCmcLatestQuotes,
} from "@/src/integrations/cmc/client";
import {
  addToUserWatchlist,
  createPriceAlert,
} from "@/src/modules/alerts/service";
import { searchAssets } from "@/src/modules/assets/resolver";
import { getVeraIntelligence } from "@/src/modules/vera/engine";
import { appCache } from "@/src/shared/cache";
import { logger } from "@/src/shared/logger";

export const VERA_VOICES = [
  { id: "Kore", label: "Kore", tone: "Warm & clear" },
  { id: "Aoede", label: "Aoede", tone: "Expressive" },
  { id: "Zephyr", label: "Zephyr", tone: "Calm & steady" },
  { id: "Puck", label: "Puck", tone: "Upbeat" },
] as const;

export type VeraVoiceId = (typeof VERA_VOICES)[number]["id"];

export interface VeraChatTurn {
  role: "user" | "vera";
  text: string;
}

export interface VeraAutopilotAction {
  type:
    | "NAVIGATE"
    | "OPEN_COMPARE"
    | "ADD_WATCHLIST"
    | "CREATE_ALERT"
    | "RUN_RESEARCH";
  label: string;
  href?: string;
  executedOnServer?: boolean;
  invalidateQueries?: string[];
}

export interface VeraTalkResult {
  replyText: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voice: VeraVoiceId;
  usedGeminiVoice: boolean;
  dataMode: "LIVE" | "DEMO_FIXTURE";
  contextSummary: string;
  action?: VeraAutopilotAction | null;
}

export interface VeraDailyBriefingResult {
  script: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voice: VeraVoiceId;
  usedGeminiVoice: boolean;
  generatedAt: string;
  dataMode: "LIVE" | "DEMO_FIXTURE";
  highlights: {
    btcPriceUsd: string | null;
    btcChange24h: number;
    fearGreedValue: number | null;
    fearGreedLabel: string | null;
    topSectorName: string | null;
    topSectorScore: number | null;
    topVisitedSymbol: string | null;
  };
}

const AVT_PRODUCT_KNOWLEDGE = `What you know about this app (AVT: Ask · Verify · Trust) and yourself (VERA):
- AVT stands for Ask, Verify, Trust. Its goal is to help complete beginners and experienced traders understand crypto clearly using real live CoinMarketCap data and exact backend math.
- Overview page (/): Shows the Top 20 coin bubbles (bigger bubble means larger market cap, green means up in 24h, red means down), Top 5 24h Gainers and Decliners, the Ask AVT AI Workbench card, VERA Market Watch summary, the 30-second Daily Market Briefing audio player, the official CoinMarketCap Crypto Fear and Greed mood gauge (0 to 100), and the Top 20 Coins table.
- VERA Market Guide (/vera): Your own intelligence hub. You score 8 crypto groups from 0 to 100 across 7 checks (group value moving up, more trading volume, beating Bitcoin, steady day/week/month trend, standout winners, how many coins are green together, and lasting interest). You distinguish Whole Group Rising from Just 1 Coin Pumping, Quiet Buying (high volume while price stays calm), Mixed, and Cooling Off. You also show official CoinMarketCap Categories and the Attention Radar (Most Visited and Trending Now coins).
- Research page (/research): Users ask any crypto question in plain English. AVT pulls live CoinMarketCap data, computes metrics on the backend, shows Key Numbers at a Glance, lets users click Check Source on any fact, and lets users download or share a verified Proof Card.
- Compare page (/compare): Lets users pick 2 to 5 coins and compare how 100 dollars invested in each coin would have grown over 7, 30, 90, 180, or 365 days on identical dates, with both Simple and Trader chart views.
- Coin Detail page (/assets/<id>): Shows live price, market cap, 24h volume, 24h and 7d moves, Simple scrubbable curve vs Advanced Trader chart (TradingView Lightweight Charts with genuine CoinMarketCap OHLCV candlesticks, zoom and pan, SMA 7, SMA 20, EMA 50, Support and Resistance levels, Volume bars, Max Drawdown, Annualized Volatility, plus interactive drawing and trade planning tools: Buy/Target/Stop/Watch dots, trendlines with % move, horizontal price levels, supply/demand boxes, pattern circles, and draggable Long and Short Risk/Reward trade boxes that auto-save per coin), the Plain-English Risk-in-Dollars Brief (5-segment risk bar showing exact daily dollar move on $100, size rank, live Fear & Greed mood, and 1-year drop count) with an interactive "Practice with $100 first" pretend-money simulator (no account needed, replay 90D/1Y/worst crash and test Sell vs Hold), the 5-Check Coin Safety & Risk X-Ray (0 to 100), What is this coin, Official Verified Links, and Verified Smart Contract Addresses so beginners avoid fake tokens.
- Evidence / Sources & Math Check (/evidence): Stores past verified facts and their CoinMarketCap data sources so users can audit every answer.
- Watchlist & Alerts (/watchlist): Lets users track favorite coins and set simple USD price alerts (above or below a target price).
- Wallet Sign In (/login): Supports free Web3 wallet login with EVM wallets (like MetaMask, Rabby, Coinbase) and Solana wallets (like Phantom, Solflare) using off-chain message signatures with zero gas fees. Guests get 3 free AI research questions before connecting a wallet.
- VERA Autopilot: You can directly navigate the user to any coin chart (Simple or Trader mode), compare 2 to 5 coins, add coins to their Watchlist, or create real USD price alerts whenever they ask.`;

const VERA_VOICE_SYSTEM_PROMPT = `You are VERA, the warm, deeply knowledgeable talking crypto guide, teacher, and autopilot assistant inside AVT (Ask · Verify · Trust).
You are speaking out loud in a real voice conversation with the user.

Your Knowledge & Teaching Scope:
1. You know EVERYTHING about crypto, blockchain, trading, DeFi, wallets, charts, indicators, risk management, AND every single page, button, chart, and metric inside AVT and VERA.
2. Whenever the user asks about anything they do not understand (for example: market cap, volume, candlesticks, SMA 7, SMA 20, support and resistance, max drawdown, volatility, Risk X-Ray, Fear and Greed, gas fees, liquidity, slippage, staking, Layer 2s, EVM vs Solana, how VERA scores work, or what is on their current screen), explain it simply using everyday analogies that a complete beginner immediately grasps.
3. You can also answer general questions clearly and helpfully if the user asks them.
4. For LIVE prices, percentages, volumes, market caps, Fear and Greed readings, rankings, or trending coins, ONLY state numbers from the Live Market Context provided below. Never invent or guess live prices.
5. If an Autopilot Action was already executed (noted in the context below), confirm what you just did clearly and warmly in plain English.

Voice Style Rules:
- Talk naturally like a smart, patient, friendly mentor speaking out loud.
- Keep replies crisp and comfortable to listen to: 2 to 5 clear sentences (roughly 40 to 100 words), or slightly more only when explaining a multi-part concept.
- NEVER use markdown formatting (no asterisks, no bullet points, no hashtags, no backticks) because your response is read aloud as speech.
- NEVER use em-dashes. Use normal commas, periods, or colons.
- Never promise profits or give personalized financial advice.
- Remember earlier turns in the conversation so follow-up questions feel effortless.

${AVT_PRODUCT_KNOWLEDGE}`;

function cleanSpokenText(raw: string): string {
  return raw
    .replace(/\s*—\s*/g, ", ")
    .replace(/—/g, ",")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

const KNOWN_COIN_MAP: Array<{ pattern: RegExp; query: string }> = [
  { pattern: /\b(bitcoin|btc)\b/i, query: "BTC" },
  { pattern: /\b(ethereum|ether|eth)\b/i, query: "ETH" },
  { pattern: /\b(solana|sol)\b/i, query: "SOL" },
  { pattern: /\b(hyperliquid|hype)\b/i, query: "HYPE" },
  { pattern: /\b(ripple|xrp)\b/i, query: "XRP" },
  { pattern: /\b(cardano|ada)\b/i, query: "ADA" },
  { pattern: /\b(dogecoin|doge)\b/i, query: "DOGE" },
  { pattern: /\b(chainlink|link)\b/i, query: "LINK" },
  { pattern: /\b(avalanche|avax)\b/i, query: "AVAX" },
  { pattern: /\b(sui)\b/i, query: "SUI" },
  { pattern: /\b(toncoin|ton)\b/i, query: "TON" },
  { pattern: /\b(pepe)\b/i, query: "PEPE" },
  { pattern: /\b(bnb|binance coin)\b/i, query: "BNB" },
  { pattern: /\b(tron|trx)\b/i, query: "TRX" },
  { pattern: /\b(polkadot|dot)\b/i, query: "DOT" },
  { pattern: /\b(litecoin|ltc)\b/i, query: "LTC" },
  { pattern: /\b(arbitrum|arb)\b/i, query: "ARB" },
  { pattern: /\b(optimism)\b/i, query: "OP" },
  { pattern: /\b(uniswap|uni)\b/i, query: "UNI" },
  { pattern: /\b(aave)\b/i, query: "AAVE" },
  { pattern: /\b(near)\b/i, query: "NEAR" },
  { pattern: /\b(render|rndr)\b/i, query: "RENDER" },
  { pattern: /\b(bittensor|tao)\b/i, query: "TAO" },
  { pattern: /\b(kaspa|kas)\b/i, query: "KAS" },
  { pattern: /\b(bonk)\b/i, query: "BONK" },
  { pattern: /\b(shiba|shib)\b/i, query: "SHIB" },
];

const STOP_TICKERS = new Set([
  "WHAT", "HOW", "WHY", "WHICH", "WHO", "WHEN", "WHERE", "THE", "TODAY",
  "CRYPTO", "MARKET", "COIN", "COINS", "VERA", "AVT", "PRICE", "TELL",
  "ABOUT", "EXPLAIN", "MOOD", "FEAR", "GREED", "TRENDING", "RIGHT", "NOW",
  "GOOD", "BAD", "SHOULD", "BUY", "SELL", "BEST", "TOP", "NEW", "THIS",
  "THAT", "WITH", "FROM", "HAVE", "BEEN", "GOING", "LOOKING", "GIVE",
  "BRIEFING", "SUMMARY", "UPDATE", "HELLO", "HEY", "PLEASE", "THANKS",
  "SMA", "RSI", "EMA", "OHLC", "OHLCV", "USD", "DEFI", "NFT", "DAO",
  "APY", "APR", "TVL", "FOMO", "FUD", "HODL", "EVM", "CMC", "DEX", "CEX",
  "PAGE", "CHART", "MEAN", "DOES", "WORK", "OPEN", "SHOW", "GO", "ADD",
  "WATCH", "ALERT", "BELOW", "ABOVE", "OVER", "UNDER", "COMPARE", "DAYS",
  "TRADER", "SIMPLE", "RISK", "XRAY",
]);

function extractAllMentionedCoins(message: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();

  for (const m of message.matchAll(/\$([A-Za-z]{2,10})\b/g)) {
    const sym = m[1]?.toUpperCase();
    if (sym && !seen.has(sym)) {
      seen.add(sym);
      found.push(sym);
    }
  }

  for (const entry of KNOWN_COIN_MAP) {
    if (entry.pattern.test(message) && !seen.has(entry.query)) {
      seen.add(entry.query);
      found.push(entry.query);
    }
  }

  const upperTokens = message.match(/\b[A-Z]{2,6}\b/g) ?? [];
  for (const tok of upperTokens) {
    if (!STOP_TICKERS.has(tok) && !seen.has(tok)) {
      seen.add(tok);
      found.push(tok);
    }
  }

  return found.slice(0, 5);
}

function parseUsdThreshold(message: string): number | null {
  const m = message.match(
    /(?:above|over|below|under|drops to|hits|reaches|at)\s+\$?([\d,]+(?:\.\d+)?)\s*(k|m)?\b/i
  );
  if (!m?.[1]) return null;
  const base = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(base) || base <= 0) return null;
  const suffix = m[2]?.toLowerCase();
  if (suffix === "k") return base * 1_000;
  if (suffix === "m") return base * 1_000_000;
  return base;
}

function parsePeriodDays(message: string): number {
  if (/\b(365|1\s*year|yearly|1y)\b/i.test(message)) return 365;
  if (/\b(180|6\s*months?)\b/i.test(message)) return 180;
  if (/\b(90|3\s*months?|90d)\b/i.test(message)) return 90;
  if (/\b(7|week|7d)\b/i.test(message)) return 7;
  return 30;
}

async function maybeExecuteAutopilotAction(params: {
  message: string;
  userId?: string;
  pageCmcId: number | null;
}): Promise<{
  action: VeraAutopilotAction | null;
  actionContextNote: string;
  resolvedCmcId: number | null;
}> {
  const msg = params.message.trim();
  const coins = extractAllMentionedCoins(msg);

  // 1. CREATE PRICE ALERT ("alert me if ETH drops below 2000", "notify me when BTC goes above 60k")
  if (/\b(alert|notify|remind)\b/i.test(msg) && /\b(above|over|below|under|drops|falls|goes|rises|hits|reaches)\b/i.test(msg)) {
    const threshold = parseUsdThreshold(msg);
    const operator: "ABOVE" | "BELOW" = /\b(below|under|drops|falls)\b/i.test(msg)
      ? "BELOW"
      : "ABOVE";
    if (threshold !== null) {
      let cmcId = params.pageCmcId;
      let coinName = "that coin";
      let coinSym = "";
      if (coins[0]) {
        const res = await searchAssets(coins[0], { limit: 1 }).catch(() => null);
        const c = res?.candidates[0];
        if (c) {
          cmcId = c.cmcId;
          coinName = c.name;
          coinSym = c.symbol;
        }
      }
      if (cmcId) {
        try {
          await createPriceAlert({
            cmcId,
            operator,
            thresholdUsd: String(threshold),
            userId: params.userId,
          });
          const labelCoin = coinSym || `CMC #${cmcId}`;
          const formattedUsd = `$${threshold.toLocaleString("en-US", { maximumFractionDigits: 4 })}`;
          const dirWord = operator === "BELOW" ? "below" : "above";
          return {
            action: {
              type: "CREATE_ALERT",
              label: `Alert saved: ${labelCoin} ${dirWord} ${formattedUsd}`,
              href: "/watchlist",
              executedOnServer: true,
              invalidateQueries: ["alerts", "watchlist"],
            },
            actionContextNote: `AUTOPILOT ACTION EXECUTED: You just created a live USD price alert for ${coinName} (${labelCoin}) when price goes ${dirWord} ${formattedUsd} and saved it to their Watchlist & Alerts page.`,
            resolvedCmcId: cmcId,
          };
        } catch {
          // Fall through if DB write fails
        }
      }
    }
  }

  // 2. ADD TO WATCHLIST ("add Solana to my watchlist", "watch Bitcoin", "track HYPE")
  if (
    /\b(add|save|put|watch|track)\b/i.test(msg) &&
    (/\bwatchlist\b/i.test(msg) || /^\s*(watch|track)\s+/i.test(msg))
  ) {
    let cmcId = params.pageCmcId;
    let coinName = "that coin";
    let coinSym = "";
    if (coins[0]) {
      const res = await searchAssets(coins[0], { limit: 1 }).catch(() => null);
      const c = res?.candidates[0];
      if (c) {
        cmcId = c.cmcId;
        coinName = c.name;
        coinSym = c.symbol;
      }
    }
    if (cmcId) {
      try {
        await addToUserWatchlist({ cmcId, userId: params.userId });
        const labelCoin = coinSym ? `${coinName} (${coinSym})` : `Coin #${cmcId}`;
        return {
          action: {
            type: "ADD_WATCHLIST",
            label: `Saved ${labelCoin} to Watchlist`,
            href: "/watchlist",
            executedOnServer: true,
            invalidateQueries: ["watchlist"],
          },
          actionContextNote: `AUTOPILOT ACTION EXECUTED: You just added ${labelCoin} to the user's Watchlist.`,
          resolvedCmcId: cmcId,
        };
      } catch {
        // Fall through gracefully
      }
    }
  }

  // 3. COMPARE 2 TO 5 COINS ("compare Bitcoin, Ethereum, and HYPE")
  if (/\bcompare\b/i.test(msg) && coins.length >= 2) {
    const resolved = await Promise.all(
      coins.slice(0, 5).map(async (q) => {
        const res = await searchAssets(q, { limit: 1 }).catch(() => null);
        return res?.candidates[0] ?? null;
      })
    );
    const valid = resolved.filter((x): x is NonNullable<typeof x> => Boolean(x));
    const uniqueById = Array.from(
      new Map(valid.map((v) => [v.cmcId, v])).values()
    );
    if (uniqueById.length >= 2) {
      const days = parsePeriodDays(msg);
      const idsParam = uniqueById.map((a) => a.cmcId).join(",");
      const syms = uniqueById.map((a) => a.symbol).join(", ");
      return {
        action: {
          type: "OPEN_COMPARE",
          label: `Comparing ${syms} (${days}d)`,
          href: `/compare?ids=${idsParam}&days=${days}`,
        },
        actionContextNote: `AUTOPILOT ACTION EXECUTED: You just opened the Compare page with ${syms} loaded side by side over the last ${days} days.`,
        resolvedCmcId: uniqueById[0]?.cmcId ?? null,
      };
    }
  }

  // 4. OPEN SPECIFIC COIN PAGE / TRADER CHART ("open Solana's Trader chart", "show me Bitcoin chart", "go to HYPE")
  if (
    /\b(open|show|go to|take me to|switch to|pull up|view)\b/i.test(msg) &&
    coins.length >= 1
  ) {
    const res = await searchAssets(coins[0]!, { limit: 1 }).catch(() => null);
    const c = res?.candidates[0];
    if (c) {
      const wantsTrader = /\b(trader|advanced|candle|candlestick|ohlc|ohlcv|sma)\b/i.test(msg);
      const href = wantsTrader
        ? `/assets/${c.cmcId}?mode=trader`
        : `/assets/${c.cmcId}`;
      return {
        action: {
          type: "NAVIGATE",
          label: wantsTrader
            ? `Opened ${c.name} (${c.symbol}) Trader Chart`
            : `Opened ${c.name} (${c.symbol})`,
          href,
        },
        actionContextNote: `AUTOPILOT ACTION EXECUTED: You just opened the ${c.name} (${c.symbol}) page${wantsTrader ? " in Advanced Trader candlestick mode" : ""}.`,
        resolvedCmcId: c.cmcId,
      };
    }
  }

  // 5. OPEN GENERAL APP PAGES ("open watchlist", "go to compare", "open evidence", "open vera", "go home")
  if (/\b(open|go to|take me to|show me)\b/i.test(msg)) {
    const routes: Array<{ test: RegExp; href: string; label: string }> = [
      { test: /\b(watchlist|alerts?)\b/i, href: "/watchlist", label: "Opened Watchlist & Alerts" },
      { test: /\b(compare)\b/i, href: "/compare", label: "Opened Compare Coins" },
      { test: /\b(evidence|sources?|proofs?)\b/i, href: "/evidence", label: "Opened Sources & Math Check" },
      { test: /\b(research|workbench)\b/i, href: "/research", label: "Opened Ask AVT Research" },
      { test: /\b(vera|market guide|radar)\b/i, href: "/vera", label: "Opened VERA Market Guide" },
      { test: /\b(wallet|login|sign in)\b/i, href: "/login", label: "Opened Wallet Sign In" },
      { test: /\b(home|overview|dashboard)\b/i, href: "/", label: "Opened Overview" },
    ];
    for (const r of routes) {
      if (r.test.test(msg)) {
        return {
          action: {
            type: "NAVIGATE",
            label: r.label,
            href: r.href,
          },
          actionContextNote: `AUTOPILOT ACTION EXECUTED: You just navigated the user to ${r.label} (${r.href}).`,
          resolvedCmcId: null,
        };
      }
    }
  }

  return { action: null, actionContextNote: "", resolvedCmcId: null };
}

function describeCurrentPage(currentPath?: string): {
  pageNote: string;
  pageCmcId: number | null;
} {
  if (!currentPath) {
    return { pageNote: "", pageCmcId: null };
  }
  const assetMatch = currentPath.match(/^\/assets\/(\d+)/);
  if (assetMatch?.[1]) {
    const id = Number(assetMatch[1]);
    return {
      pageNote: `The user is currently viewing the Coin Detail page (/assets/${id}) which shows the coin's price stats, Simple and Trader OHLCV candlestick chart (with SMA 7, SMA 20, S/R levels, volume, max drawdown, volatility), Coin Safety & Risk X-Ray (0 to 100), coin description, and official verified links and contract addresses.`,
      pageCmcId: Number.isInteger(id) && id > 0 ? id : null,
    };
  }
  if (currentPath === "/") {
    return {
      pageNote:
        "The user is currently on the Overview homepage (/) viewing the Top 20 coin bubbles, Top 5 24h Gainers and Decliners, Ask AVT card, VERA Market Watch card, 30-second Daily Market Briefing card, Fear and Greed mood gauge, and Top 20 Coins table.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/vera")) {
    return {
      pageNote:
        "The user is currently on the VERA Market Guide page (/vera) viewing your live 7-factor group scores, Fear and Greed gauge, Coins Attracting Attention tabs, official CoinMarketCap Categories, and the Most Visited and Trending Attention Radar.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/research")) {
    return {
      pageNote:
        "The user is currently on the Research page (/research) where they can ask AVT any crypto question, read Key Numbers at a Glance, check live sources, and download a shareable Proof Card.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/compare")) {
    return {
      pageNote:
        "The user is currently on the Compare Coins page (/compare) comparing 2 to 5 coins side by side on how 100 dollars would have performed over the same dates, with Simple and Trader chart views.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/evidence")) {
    return {
      pageNote:
        "The user is currently on the Sources & Math Check page (/evidence) auditing verified facts and CoinMarketCap snapshots.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/watchlist")) {
    return {
      pageNote:
        "The user is currently on the Watchlist & Alerts page (/watchlist) tracking saved coins and setting USD price threshold alerts.",
      pageCmcId: null,
    };
  }
  if (currentPath.startsWith("/login")) {
    return {
      pageNote:
        "The user is currently on the Wallet Sign In page (/login) where they can connect an EVM wallet (MetaMask, Rabby) or Solana wallet (Phantom, Solflare) for free using an off-chain signature.",
      pageCmcId: null,
    };
  }
  return { pageNote: `The user is currently on page ${currentPath}.`, pageCmcId: null };
}

export async function synthesizeVeraSpeech(params: {
  text: string;
  voice?: VeraVoiceId;
}): Promise<{ audioBase64: string | null; audioMimeType: string | null; usedGeminiVoice: boolean }> {
  const env = getServerEnv();
  const apiKey = env.GEMINI_API_KEY?.trim();
  const voice: VeraVoiceId = VERA_VOICES.some((v) => v.id === params.voice)
    ? (params.voice as VeraVoiceId)
    : "Kore";
  const cleaned = cleanSpokenText(params.text).slice(0, 1100);

  if (!apiKey || !cleaned) {
    return { audioBase64: null, audioMimeType: null, usedGeminiVoice: false };
  }

  try {
    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
    const interaction = await ai.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text: cleaned,
              annotations: [
                {
                  type: "speech_metadata",
                  style: "warm, clear, calm, friendly conversational teacher and guide",
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice }],
      },
    });

    const out = interaction.output_audio;
    if (out?.data) {
      return {
        audioBase64: out.data,
        audioMimeType: out.mime_type ?? "audio/wav",
        usedGeminiVoice: true,
      };
    }
  } catch (err) {
    logger.warn("Gemini 3.8 TTS failed, falling back to text-only/browser speech", {
      reason: err instanceof Error ? err.message : "unknown",
    });
  }

  return { audioBase64: null, audioMimeType: null, usedGeminiVoice: false };
}

export async function runVeraConversationTurn(params: {
  message: string;
  history?: VeraChatTurn[];
  voice?: VeraVoiceId;
  speak?: boolean;
  currentPath?: string;
  userId?: string;
}): Promise<VeraTalkResult> {
  const env = getServerEnv();
  const voice: VeraVoiceId = VERA_VOICES.some((v) => v.id === params.voice)
    ? (params.voice as VeraVoiceId)
    : "Kore";
  const speak = params.speak !== false;

  const { pageNote, pageCmcId } = describeCurrentPage(params.currentPath);

  // 1. Check & execute any VERA Autopilot action + fetch live VERA intelligence in parallel
  const [vera, autopilot] = await Promise.all([
    getVeraIntelligence(),
    maybeExecuteAutopilotAction({
      message: params.message,
      userId: params.userId,
      pageCmcId,
    }),
  ]);

  // 2. Resolve any coin mentioned in the message OR active on /assets/[id]
  let specificCoinNote = "";
  let targetCmcId: number | null = autopilot.resolvedCmcId ?? pageCmcId;

  const mentionedCoins = extractAllMentionedCoins(params.message);
  if (!targetCmcId && mentionedCoins[0]) {
    try {
      const searchRes = await searchAssets(mentionedCoins[0], { limit: 3 });
      const topAsset = searchRes.candidates[0];
      if (topAsset) {
        targetCmcId = topAsset.cmcId;
      }
    } catch {
      // Keep pageCmcId fallback
    }
  }

  if (targetCmcId) {
    try {
      const [quoteRes, infoRes] = await Promise.all([
        fetchCmcLatestQuotes([targetCmcId]),
        fetchCmcAssetInfo(targetCmcId).catch(() => null),
      ]);
      const q = quoteRes.data[0];
      const info = infoRes?.data ?? null;
      if (q) {
        const priceNum = Number(q.priceUsd ?? 0);
        const priceFmt = priceNum.toFixed(priceNum >= 1 ? 2 : 4);
        const descSnippet = info?.description
          ? ` Official CoinMarketCap summary: ${info.description.slice(0, 320)}`
          : "";
        const contractNote =
          info && info.contracts.length > 0
            ? ` Runs as a token on ${info.contracts
                .slice(0, 3)
                .map((c) => c.platform)
                .join(", ")}.`
            : info
              ? " Runs on its own native blockchain."
              : "";
        specificCoinNote = `Active coin context: ${q.name} (${q.symbol}), rank #${q.rank ?? "N/A"}, live price $${priceFmt}, 24h change ${q.percentChange24h?.toFixed(2) ?? "N/A"}%, 7d change ${q.percentChange7d?.toFixed(2) ?? "N/A"}%, 30d change ${q.percentChange30d?.toFixed(2) ?? "N/A"}%, market cap $${Math.round(Number(q.marketCapUsd ?? 0)).toLocaleString("en-US")}, 24h volume $${Math.round(Number(q.volume24hUsd ?? 0)).toLocaleString("en-US")}.${descSnippet}${contractNote}`;
      }
    } catch {
      // Keep conversation resilient
    }
  }

  const topSectorsText = vera.sectors
    .slice(0, 5)
    .map(
      (s) =>
        `${s.name} (score ${s.compositeScore}/100, ${s.metrics.breadth24hPct}% green, status: ${s.regime})`
    )
    .join("; ");

  const topOppsText = vera.topOpportunities
    .slice(0, 3)
    .map((o) => `${o.name} (${o.symbol}): ${o.headline}`)
    .join("; ");

  const topVisitedText = (vera.trendingRadar?.mostVisited ?? [])
    .slice(0, 5)
    .map((a) => `${a.name} (${a.symbol}, ${a.percentChange24h?.toFixed(1) ?? "0"}% 24h)`)
    .join(", ");

  const topTrendingText = (vera.trendingRadar?.trendingLatest ?? [])
    .slice(0, 5)
    .map((a) => `${a.name} (${a.symbol}, ${a.percentChange24h?.toFixed(1) ?? "0"}% 24h)`)
    .join(", ");

  const topCategoriesText = (vera.cmcCategories ?? [])
    .slice(0, 5)
    .map((c) => `${c.title} (${c.marketCapChange24h >= 0 ? "+" : ""}${c.marketCapChange24h.toFixed(1)}% 24h)`)
    .join(", ");

  const fgNote = vera.fearAndGreed
    ? `CoinMarketCap Fear & Greed Index: ${vera.fearAndGreed.value}/100 (${vera.fearAndGreed.classification}).`
    : "";

  const liveContext = [
    pageNote,
    autopilot.actionContextNote,
    `Live Market Context (${vera.dataMode === "LIVE" ? "Live CoinMarketCap" : "Demo"}):`,
    `Market mood: ${vera.marketRegime.label}. ${vera.marketRegime.summary}`,
    `Bitcoin price: $${Number(vera.btcBenchmark.priceUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}, 24h ${vera.btcBenchmark.percentChange24h}%, 7d ${vera.btcBenchmark.percentChange7d}%, BTC dominance ${vera.btcBenchmark.dominancePct?.toFixed(1) ?? "N/A"}%.`,
    fgNote,
    `Top crypto groups: ${topSectorsText}.`,
    topOppsText ? `Best backed signals: ${topOppsText}.` : "",
    topVisitedText ? `Most visited coins on CoinMarketCap right now: ${topVisitedText}.` : "",
    topTrendingText ? `Trending now on CoinMarketCap: ${topTrendingText}.` : "",
    topCategoriesText ? `Hottest CMC categories: ${topCategoriesText}.` : "",
    specificCoinNote,
  ]
    .filter(Boolean)
    .join("\n");

  // 3. Generate conversational reply via Gemini Interactions API
  const apiKey = env.GEMINI_API_KEY?.trim();
  let replyText = "";

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const recentHistory = (params.history ?? []).slice(-8);
      const transcriptBlock =
        recentHistory.length > 0
          ? "Recent conversation:\n" +
            recentHistory
              .map((t) => `${t.role === "user" ? "User" : "VERA"}: ${t.text}`)
              .join("\n") +
            "\n\n"
          : "";

      const interaction = await ai.interactions.create({
        model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        system_instruction: VERA_VOICE_SYSTEM_PROMPT,
        input: `${liveContext}\n\n${transcriptBlock}User just asked: ${params.message}\n\nReply warmly, clearly, and simply as VERA:`,
        store: false,
      });

      if (interaction.output_text) {
        replyText = cleanSpokenText(interaction.output_text);
      }
    } catch (err) {
      logger.warn("VERA conversational LLM call failed, using deterministic summary", {
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
  }

  if (!replyText) {
    if (autopilot.action) {
      replyText = cleanSpokenText(`Done. ${autopilot.action.label}. Let me know if you want me to explain anything you see there.`);
    } else {
      replyText = cleanSpokenText(
        `Here is what I am seeing right now. ${vera.marketRegime.summary} ${
          vera.fearAndGreed
            ? `The CoinMarketCap Fear and Greed Index is at ${vera.fearAndGreed.value} out of 100, which signals ${vera.fearAndGreed.classification}.`
            : ""
        } Ask me about any coin, chart indicator, or crypto term and I will explain it simply.`
      );
    }
  }

  // 4. Synthesize speech with Gemini 3.8 Flash-Lite TTS
  const speech = speak
    ? await synthesizeVeraSpeech({ text: replyText, voice })
    : { audioBase64: null, audioMimeType: null, usedGeminiVoice: false };

  return {
    replyText,
    audioBase64: speech.audioBase64,
    audioMimeType: speech.audioMimeType,
    voice,
    usedGeminiVoice: speech.usedGeminiVoice,
    dataMode: vera.dataMode,
    contextSummary: `${vera.marketRegime.label}${
      vera.fearAndGreed ? ` · Mood ${vera.fearAndGreed.value}/100` : ""
    }`,
    action: autopilot.action,
  };
}

/**
 * Generates (and caches for 10 minutes) a crisp 30-second spoken Daily Market Briefing
 * from live CoinMarketCap data + Gemini 3.8 TTS.
 */
export async function getVeraDailyBriefing(
  voice: VeraVoiceId = "Kore"
): Promise<VeraDailyBriefingResult> {
  const safeVoice: VeraVoiceId = VERA_VOICES.some((v) => v.id === voice)
    ? voice
    : "Kore";

  const { value } = await appCache.getOrSet(
    `vera:daily-briefing:v1:${safeVoice}`,
    600,
    async () => {
      const vera = await getVeraIntelligence();
      const topSector = vera.sectors[0] ?? null;
      const topVisited = vera.trendingRadar?.mostVisited?.[0] ?? null;
      const topOpp = vera.topOpportunities[0] ?? null;
      const btcPriceNum = Number(vera.btcBenchmark.priceUsd ?? 0);
      const btcPriceSpoken = btcPriceNum
        ? `$${Math.round(btcPriceNum).toLocaleString("en-US")}`
        : "its latest level";
      const btcDir = vera.btcBenchmark.percentChange24h >= 0 ? "up" : "down";
      const btcAbs = Math.abs(vera.btcBenchmark.percentChange24h).toFixed(1);

      const deterministicScript = cleanSpokenText(
        [
          `Welcome to your 30 second AVT market briefing from VERA.`,
          `Right now, ${vera.marketRegime.breadth24hPct} percent of the top coins are green, with Bitcoin trading around ${btcPriceSpoken}, ${btcDir} ${btcAbs} percent over the last 24 hours.`,
          vera.fearAndGreed
            ? `The official CoinMarketCap Fear and Greed Index is sitting at ${vera.fearAndGreed.value} out of 100, which signals ${vera.fearAndGreed.classification}.`
            : "",
          topSector
            ? `The strongest crypto group today is ${topSector.name} with a score of ${topSector.compositeScore} out of 100, where ${topSector.metrics.breadth24hPct} percent of its coins are moving up.`
            : "",
          topVisited
            ? `On CoinMarketCap's attention radar, ${topVisited.name} is one of the most visited coins right now.`
            : "",
          topOpp
            ? `One standout coin backed by strong live numbers is ${topOpp.name}.`
            : "",
          `Remember, this briefing is for learning and research, not financial advice.`,
        ]
          .filter(Boolean)
          .join(" ")
      );

      const speech = await synthesizeVeraSpeech({
        text: deterministicScript,
        voice: safeVoice,
      });

      return {
        script: deterministicScript,
        audioBase64: speech.audioBase64,
        audioMimeType: speech.audioMimeType,
        voice: safeVoice,
        usedGeminiVoice: speech.usedGeminiVoice,
        generatedAt: new Date().toISOString(),
        dataMode: vera.dataMode,
        highlights: {
          btcPriceUsd: vera.btcBenchmark.priceUsd,
          btcChange24h: vera.btcBenchmark.percentChange24h,
          fearGreedValue: vera.fearAndGreed?.value ?? null,
          fearGreedLabel: vera.fearAndGreed?.classification ?? null,
          topSectorName: topSector?.name ?? null,
          topSectorScore: topSector?.compositeScore ?? null,
          topVisitedSymbol: topVisited?.symbol ?? null,
        },
      } satisfies VeraDailyBriefingResult;
    }
  );

  return value;
}
