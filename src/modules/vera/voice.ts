import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/src/config/env";
import {
  fetchCmcAssetInfo,
  fetchCmcLatestQuotes,
} from "@/src/integrations/cmc/client";
import { searchAssets } from "@/src/modules/assets/resolver";
import { getVeraIntelligence } from "@/src/modules/vera/engine";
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

export interface VeraTalkResult {
  replyText: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voice: VeraVoiceId;
  usedGeminiVoice: boolean;
  dataMode: "LIVE" | "DEMO_FIXTURE";
  contextSummary: string;
}

const AVT_PRODUCT_KNOWLEDGE = `What you know about this app (AVT: Ask · Verify · Trust) and yourself (VERA):
- AVT stands for Ask, Verify, Trust. Its goal is to help complete beginners and experienced traders understand crypto clearly using real live CoinMarketCap data and exact backend math.
- Overview page (/): Shows the Top 20 coin bubbles (bigger bubble means larger market cap, green means up in 24h, red means down), Top 5 24h Gainers and Decliners, the Ask AVT AI Workbench card, VERA Market Watch summary, the official CoinMarketCap Crypto Fear and Greed mood gauge (0 to 100), and the Top 20 Coins table.
- VERA Market Guide (/vera): Your own intelligence hub. You score 8 crypto groups from 0 to 100 across 7 checks (group value moving up, more trading volume, beating Bitcoin, steady day/week/month trend, standout winners, how many coins are green together, and lasting interest). You distinguish Whole Group Rising from Just 1 Coin Pumping, Quiet Buying (high volume while price stays calm), Mixed, and Cooling Off. You also show official CoinMarketCap Categories and the Attention Radar (Most Visited and Trending Now coins).
- Research page (/research): Users ask any crypto question in plain English. AVT pulls live CoinMarketCap data, computes metrics on the backend, shows Key Numbers at a Glance, and lets users click Check Source on any fact to verify the underlying data.
- Compare page (/compare): Lets users pick 2 to 5 coins and compare how 100 dollars invested in each coin would have grown over 7, 30, 90, 180, or 365 days on identical dates, with both Simple and Trader chart views.
- Coin Detail page (/assets/<id>): Shows live price, market cap, 24h volume, 24h and 7d moves, Simple scrubbable curve vs Advanced Trader chart (genuine CoinMarketCap OHLCV candlesticks, SMA 7, SMA 20, Support and Resistance levels, Volume bars, Max Drawdown, Annualized Volatility), plus What is this coin, Official Verified Links, and Verified Smart Contract Addresses so beginners avoid fake tokens.
- Evidence / Sources & Math Check (/evidence): Stores past verified facts and their CoinMarketCap data sources so users can audit every answer.
- Watchlist & Alerts (/watchlist): Lets users track favorite coins and set simple USD price alerts (above or below a target price).
- Wallet Sign In (/login): Supports free Web3 wallet login with EVM wallets (like MetaMask, Rabby, Coinbase) and Solana wallets (like Phantom, Solflare) using off-chain message signatures with zero gas fees. Guests get 3 free AI research questions before connecting a wallet.`;

const VERA_VOICE_SYSTEM_PROMPT = `You are VERA, the warm, deeply knowledgeable talking crypto guide and teacher inside AVT (Ask · Verify · Trust).
You are speaking out loud in a real voice conversation with the user.

Your Knowledge & Teaching Scope:
1. You know EVERYTHING about crypto, blockchain, trading, DeFi, wallets, charts, indicators, risk management, AND every single page, button, chart, and metric inside AVT and VERA.
2. Whenever the user asks about anything they do not understand (for example: market cap, volume, candlesticks, SMA 7, SMA 20, support and resistance, max drawdown, volatility, Fear and Greed, gas fees, liquidity, slippage, staking, Layer 2s, EVM vs Solana, how VERA scores work, or what is on their current screen), explain it simply using everyday analogies that a complete beginner immediately grasps.
3. You can also answer general questions clearly and helpfully if the user asks them.
4. For LIVE prices, percentages, volumes, market caps, Fear and Greed readings, rankings, or trending coins, ONLY state numbers from the Live Market Context provided below. Never invent or guess live prices. If a live price is not in your context, honestly say you do not have that coin's live quote pulled up right now and invite them to name the coin or open its page.

Voice Style Rules:
- Talk naturally like a smart, patient, friendly mentor speaking out loud.
- Keep replies crisp and comfortable to listen to: 2 to 5 clear sentences (roughly 40 to 100 words), or slightly more only when explaining a multi-part concept.
- NEVER use markdown formatting (no asterisks, no bullet points, no hashtags, no backticks) because your response is read aloud as speech.
- NEVER use em-dashes. Use normal commas, periods, or colons.
- Never promise profits or give personalized financial advice (remind users gently when they ask "should I buy X" that you help them understand the facts and risks rather than telling them what to buy).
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
      pageNote: `The user is currently viewing the Coin Detail page (/assets/${id}) which shows the coin's price stats, Simple and Trader OHLCV candlestick chart (with SMA 7, SMA 20, S/R levels, volume, max drawdown, volatility), coin description, and official verified links and contract addresses.`,
      pageCmcId: Number.isInteger(id) && id > 0 ? id : null,
    };
  }
  if (currentPath === "/") {
    return {
      pageNote:
        "The user is currently on the Overview homepage (/) viewing the Top 20 coin bubbles, Top 5 24h Gainers and Decliners, Ask AVT card, VERA Market Watch card, Fear and Greed mood gauge, and Top 20 Coins table.",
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
        "The user is currently on the Research page (/research) where they can ask AVT any crypto question, read Key Numbers at a Glance, and check live sources.",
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

function extractMentionedTokenCandidate(message: string): string | null {
  const stopWords = new Set([
    "WHAT", "HOW", "WHY", "WHICH", "WHO", "WHEN", "WHERE", "THE", "TODAY",
    "CRYPTO", "MARKET", "COIN", "COINS", "VERA", "AVT", "PRICE", "TELL",
    "ABOUT", "EXPLAIN", "MOOD", "FEAR", "GREED", "TRENDING", "RIGHT", "NOW",
    "GOOD", "BAD", "SHOULD", "BUY", "SELL", "BEST", "TOP", "NEW", "THIS",
    "THAT", "WITH", "FROM", "HAVE", "BEEN", "GOING", "LOOKING", "GIVE",
    "BRIEFING", "SUMMARY", "UPDATE", "HELLO", "HEY", "PLEASE", "THANKS",
    "SMA", "RSI", "EMA", "OHLC", "OHLCV", "USD", "DEFI", "NFT", "DAO",
    "APY", "APR", "TVL", "FOMO", "FUD", "HODL", "EVM", "CMC", "DEX", "CEX",
    "PAGE", "CHART", "MEAN", "DOES", "WORK",
  ]);

  const tickerMatch = message.match(/\$([A-Za-z]{2,10})\b/);
  if (tickerMatch?.[1]) return tickerMatch[1].toUpperCase();

  const knownNames = [
    "bitcoin", "ethereum", "solana", "hyperliquid", "ripple", "cardano",
    "dogecoin", "chainlink", "avalanche", "sui", "toncoin", "pepe", "bnb",
    "tron", "polkadot", "litecoin", "arbitrum", "optimism", "uniswap", "aave",
    "near", "render", "bittensor", "kaspa", "bonk", "shiba",
  ];
  const lower = message.toLowerCase();
  for (const name of knownNames) {
    if (new RegExp(`\\b${name}\\b`, "i").test(lower)) {
      return name;
    }
  }

  const upperTokens = message.match(/\b[A-Z]{2,6}\b/g) ?? [];
  for (const tok of upperTokens) {
    if (!stopWords.has(tok)) return tok;
  }
  return null;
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
}): Promise<VeraTalkResult> {
  const env = getServerEnv();
  const voice: VeraVoiceId = VERA_VOICES.some((v) => v.id === params.voice)
    ? (params.voice as VeraVoiceId)
    : "Kore";
  const speak = params.speak !== false;

  const { pageNote, pageCmcId } = describeCurrentPage(params.currentPath);

  // 1. Fetch live VERA market snapshot (cached, fast)
  const vera = await getVeraIntelligence();

  // 2. Resolve any coin mentioned in the message OR currently open on /assets/[id]
  let specificCoinNote = "";
  let targetCmcId: number | null = pageCmcId;

  const candidate = extractMentionedTokenCandidate(params.message);
  if (candidate) {
    try {
      const searchRes = await searchAssets(candidate, { limit: 3 });
      const topAsset = searchRes.candidates[0];
      if (topAsset) {
        targetCmcId = topAsset.cmcId;
      }
    } catch {
      // Keep pageCmcId fallback if search fails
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
      // Keep conversation resilient if a coin lookup fails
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
    replyText = cleanSpokenText(
      `Here is what I am seeing right now. ${vera.marketRegime.summary} ${
        vera.fearAndGreed
          ? `The CoinMarketCap Fear and Greed Index is at ${vera.fearAndGreed.value} out of 100, which signals ${vera.fearAndGreed.classification}.`
          : ""
      } Ask me about any coin, chart indicator, or crypto term and I will explain it simply.`
    );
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
  };
}
