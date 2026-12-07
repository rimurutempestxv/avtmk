import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/src/config/env";
import { fetchCmcLatestQuotes } from "@/src/integrations/cmc/client";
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

const VERA_VOICE_SYSTEM_PROMPT = `You are VERA, the friendly, warm talking crypto guide inside AVT (Ask · Verify · Trust).
You are speaking out loud in a real voice conversation with a user.

Rules:
1. Talk naturally like a smart, calm friend explaining crypto in plain everyday English. Never sound like a stiff Wall Street report.
2. Keep every reply concise and easy to listen to: 2 to 4 short sentences (roughly 35 to 75 words) unless the user explicitly asks for a deep dive.
3. NEVER use markdown formatting (no asterisks, no bullet points, no hashtags, no backticks) because your reply will be spoken out loud.
4. NEVER use em-dashes. Use normal commas and periods.
5. NEVER invent prices, percentages, or scores. Use ONLY the live CoinMarketCap and VERA snapshot numbers provided in the context.
6. Never promise profits or give financial advice. Stay honest and grounded.
7. If the user asks a follow-up question, remember the earlier turns in the conversation and answer naturally.`;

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

function extractMentionedTokenCandidate(message: string): string | null {
  const stopWords = new Set([
    "WHAT", "HOW", "WHY", "WHICH", "WHO", "WHEN", "WHERE", "THE", "TODAY",
    "CRYPTO", "MARKET", "COIN", "COINS", "VERA", "AVT", "PRICE", "TELL",
    "ABOUT", "EXPLAIN", "MOOD", "FEAR", "GREED", "TRENDING", "RIGHT", "NOW",
    "GOOD", "BAD", "SHOULD", "BUY", "SELL", "BEST", "TOP", "NEW", "THIS",
    "THAT", "WITH", "FROM", "HAVE", "BEEN", "GOING", "LOOKING", "GIVE",
    "BRIEFING", "SUMMARY", "UPDATE", "HELLO", "HEY", "PLEASE", "THANKS",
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
  const cleaned = cleanSpokenText(params.text).slice(0, 700);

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
                  style: "warm, clear, calm, friendly conversational guide",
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
}): Promise<VeraTalkResult> {
  const env = getServerEnv();
  const voice: VeraVoiceId = VERA_VOICES.some((v) => v.id === params.voice)
    ? (params.voice as VeraVoiceId)
    : "Kore";
  const speak = params.speak !== false;

  // 1. Fetch live VERA market snapshot (cached, fast)
  const vera = await getVeraIntelligence();

  // 2. If user asked about a specific token, fetch its live quote too
  let specificCoinNote = "";
  const candidate = extractMentionedTokenCandidate(params.message);
  if (candidate) {
    try {
      const searchRes = await searchAssets(candidate, { limit: 3 });
      const topAsset = searchRes.candidates[0];
      if (topAsset) {
        const quoteRes = await fetchCmcLatestQuotes([topAsset.cmcId]);
        const q = quoteRes.data[0];
        if (q) {
          specificCoinNote = `Specific coin asked about: ${q.name} (${q.symbol}), price $${Number(q.priceUsd ?? 0).toFixed(Number(q.priceUsd ?? 0) >= 1 ? 2 : 4)}, 24h change ${q.percentChange24h?.toFixed(2) ?? "N/A"}%, 7d change ${q.percentChange7d?.toFixed(2) ?? "N/A"}%, 24h volume $${Math.round(Number(q.volume24hUsd ?? 0)).toLocaleString("en-US")}, rank #${q.rank ?? "N/A"}.`;
        }
      }
    } catch {
      // Keep conversation resilient if a coin lookup fails
    }
  }

  const topSectorsText = vera.sectors
    .slice(0, 4)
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
    .slice(0, 4)
    .map((a) => `${a.name} (${a.symbol}, ${a.percentChange24h?.toFixed(1) ?? "0"}% 24h)`)
    .join(", ");

  const topCategoriesText = (vera.cmcCategories ?? [])
    .slice(0, 4)
    .map((c) => `${c.title} (${c.marketCapChange24h >= 0 ? "+" : ""}${c.marketCapChange24h.toFixed(1)}% 24h)`)
    .join(", ");

  const fgNote = vera.fearAndGreed
    ? `CoinMarketCap Fear & Greed Index: ${vera.fearAndGreed.value}/100 (${vera.fearAndGreed.classification}).`
    : "";

  const liveContext = [
    `Live Market Context (${vera.dataMode === "LIVE" ? "Live CoinMarketCap" : "Demo"}):`,
    `Market mood: ${vera.marketRegime.label}. ${vera.marketRegime.summary}`,
    `Bitcoin price: $${Number(vera.btcBenchmark.priceUsd ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}, 24h ${vera.btcBenchmark.percentChange24h}%, 7d ${vera.btcBenchmark.percentChange7d}%, BTC dominance ${vera.btcBenchmark.dominancePct?.toFixed(1) ?? "N/A"}%.`,
    fgNote,
    `Top crypto groups: ${topSectorsText}.`,
    topOppsText ? `Best backed signals: ${topOppsText}.` : "",
    topVisitedText ? `Most visited coins on CoinMarketCap right now: ${topVisitedText}.` : "",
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
      const recentHistory = (params.history ?? []).slice(-6);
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
        input: `${liveContext}\n\n${transcriptBlock}User just said: ${params.message}\n\nReply warmly and briefly as VERA:`,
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
      } Ask me about any specific coin or group and I will break it down for you.`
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
