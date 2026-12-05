import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

interface ProbeResult {
  service: string;
  target: string;
  httpStatus: number | null;
  ok: boolean;
  latencyMs: number;
  creditCount?: number | null;
  summary: string;
}

async function probeCmcEndpoint(
  baseUrl: string,
  apiKey: string,
  pathWithQuery: string
): Promise<ProbeResult> {
  const url = `${baseUrl.replace(/\/$/, "")}${pathWithQuery}`;
  const start = Date.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "X-CMC_PRO_API_KEY": apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
    const latencyMs = Date.now() - start;
    const raw = (await res.json().catch(() => null)) as {
      status?: {
        error_code?: number;
        error_message?: string | null;
        credit_count?: number;
        timestamp?: string;
      };
      data?: unknown;
    } | null;

    const cmcErrCode = raw?.status?.error_code;
    const cmcErrMsg = raw?.status?.error_message;
    const creditCount = raw?.status?.credit_count ?? null;
    const dataKeys =
      raw?.data && typeof raw.data === "object"
        ? Array.isArray(raw.data)
          ? `array(len=${raw.data.length})`
          : `keys(${Object.keys(raw.data as Record<string, unknown>)
              .slice(0, 6)
              .join(",")})`
        : "none";

    return {
      service: "CoinMarketCap",
      target: pathWithQuery,
      httpStatus: res.status,
      ok: res.ok && cmcErrCode === 0,
      latencyMs,
      creditCount,
      summary:
        res.ok && cmcErrCode === 0
          ? `OK · data=${dataKeys} · ts=${raw?.status?.timestamp ?? "n/a"}`
          : `ERR(${cmcErrCode ?? res.status}): ${cmcErrMsg ?? res.statusText}`,
    };
  } catch (err) {
    return {
      service: "CoinMarketCap",
      target: pathWithQuery,
      httpStatus: null,
      ok: false,
      latencyMs: Date.now() - start,
      summary: `Network/timeout error: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }
}

async function probeGemini(apiKey: string, model: string): Promise<ProbeResult> {
  const start = Date.now();
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.interactions.create({
      model,
      input: "Resolve the asset ticker BTC using the search_assets tool.",
      tools: [
        {
          type: "function",
          name: "search_assets",
          description:
            "Resolve user-supplied crypto asset names or tickers to candidate CoinMarketCap IDs.",
          parameters: {
            type: "object",
            properties: {
              query: {
                type: "string",
                description: "Asset name or ticker symbol to resolve.",
              },
            },
            required: ["query"],
          },
        },
      ],
    });

    const latencyMs = Date.now() - start;
    const functionCalls = (response.steps ?? []).filter(
      (s) => s.type === "function_call"
    );

    return {
      service: "Gemini",
      target: `interactions.create (${model})`,
      httpStatus: 200,
      ok: functionCalls.length > 0 || Boolean(response.output_text),
      latencyMs,
      summary:
        functionCalls.length > 0
          ? `Tool call verified (${functionCalls
              .map((fc) => (fc.type === "function_call" ? fc.name : ""))
              .join(", ")})`
          : `Responded without tool call (status=${response.status})`,
    };
  } catch (err) {
    return {
      service: "Gemini",
      target: `interactions.create (${model})`,
      httpStatus: null,
      ok: false,
      latencyMs: Date.now() - start,
      summary: `Error: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }
}

async function probeTelegram(botToken: string): Promise<ProbeResult> {
  const start = Date.now();
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`, {
      signal: AbortSignal.timeout(10_000),
    });
    const latencyMs = Date.now() - start;
    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: { id?: number; username?: string };
      description?: string;
    } | null;

    return {
      service: "Telegram",
      target: "getMe",
      httpStatus: res.status,
      ok: Boolean(res.ok && payload?.ok),
      latencyMs,
      summary: payload?.ok
        ? `Authenticated bot @${payload.result?.username ?? "unknown"} (id=${payload.result?.id ?? "?"})`
        : `Failed: ${payload?.description ?? res.statusText}`,
    };
  } catch (err) {
    return {
      service: "Telegram",
      target: "getMe",
      httpStatus: null,
      ok: false,
      latencyMs: Date.now() - start,
      summary: `Network/timeout error: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }
}

async function main() {
  console.log("=== Verity Markets (AVT) — Phase 0 API Discovery Probe ===");
  console.log(`Timestamp: ${new Date().toISOString()}\n`);

  const results: ProbeResult[] = [];

  const cmcKey = process.env.CMC_API_KEY?.trim();
  const cmcBase =
    process.env.CMC_BASE_URL?.trim() || "https://pro-api.coinmarketcap.com";

  if (!cmcKey) {
    console.log("[SKIP] CMC_API_KEY is not set in .env");
  } else {
    const cmcTargets = [
      "/v1/cryptocurrency/map?symbol=BTC,ETH&limit=5",
      "/v2/cryptocurrency/quotes/latest?id=1,1027",
      "/v3/cryptocurrency/quotes/latest?id=1,1027",
      "/v2/cryptocurrency/quotes/historical?id=1&count=5&interval=daily",
      "/v3/cryptocurrency/quotes/historical?id=1&count=5&interval=daily",
      "/v1/global-metrics/quotes/latest",
      "/v1/cryptocurrency/listings/latest?limit=5",
      "/v2/cryptocurrency/ohlcv/historical?id=1&count=5",
      "/v5/cryptocurrency/ohlcv/historical?id=1&count=5",
    ];

    for (const target of cmcTargets) {
      results.push(await probeCmcEndpoint(cmcBase, cmcKey, target));
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  if (!geminiKey) {
    console.log("[SKIP] GEMINI_API_KEY is not set in .env");
  } else {
    results.push(await probeGemini(geminiKey, geminiModel));
  }

  const telegramToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!telegramToken) {
    console.log("[SKIP] TELEGRAM_BOT_TOKEN is not set in .env");
  } else {
    results.push(await probeTelegram(telegramToken));
  }

  if (results.length === 0) {
    console.log(
      "\nNo API keys configured yet. Copy .env.example to .env, add your keys, and re-run `npm run phase0:probe`."
    );
    return;
  }

  console.log("\n| Service | Target | HTTP | OK | Latency (ms) | Credits | Summary |");
  console.log("|---|---|---:|:---:|---:|---:|---|");
  for (const r of results) {
    console.log(
      `| ${r.service} | \`${r.target}\` | ${r.httpStatus ?? "-"} | ${r.ok ? "YES" : "NO"} | ${r.latencyMs} | ${r.creditCount ?? "-"} | ${r.summary} |`
    );
  }
}

main().catch((err) => {
  console.error("Phase 0 probe failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
