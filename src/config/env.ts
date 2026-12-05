import { z } from "zod";

const booleanString = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),

  DATABASE_URL: z.string().optional(),

  CMC_API_KEY: z.string().optional(),
  CMC_BASE_URL: z
    .string()
    .url()
    .default("https://pro-api.coinmarketcap.com"),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-4-hydrogen"),

  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  TELEGRAM_WEBHOOK_URL: z.string().optional(),

  AUTH_SECRET: z.string().optional(),
  AUTH_URL: z.string().url().default("http://localhost:3000"),

  MAX_RESEARCH_ASSETS: z.coerce.number().int().min(1).max(10).default(5),
  MAX_RESEARCH_PERIOD_DAYS: z.coerce.number().int().min(1).max(365).default(365),
  MAX_GEMINI_TOOL_CALLS: z.coerce.number().int().min(1).max(20).default(8),
  MAX_CMC_CALLS_PER_RESEARCH: z.coerce.number().int().min(1).max(30).default(10),
  MAX_RESEARCH_BUDGET_USD: z.coerce.number().positive().default(0.1),

  CACHE_TTL_QUOTES: z.coerce.number().int().positive().default(60),
  CACHE_TTL_HISTORICAL: z.coerce.number().int().positive().default(900),

  ENABLE_TELEGRAM: booleanString.default("true"),
  ENABLE_ALERTS: booleanString.default("true"),
  ENABLE_DEMO_MODE: booleanString.default("false"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  cachedEnv = null;
}

export type SecretRequirement = "DATABASE_URL" | "CMC_API_KEY" | "GEMINI_API_KEY" | "TELEGRAM_BOT_TOKEN" | "TELEGRAM_WEBHOOK_SECRET" | "AUTH_SECRET";

export function assertSecrets(required: SecretRequirement[]): void {
  const env = getServerEnv();
  const missing = required.filter((key) => {
    const value = env[key];
    return !value || value.trim().length === 0;
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing required server environment secret(s): ${missing.join(", ")}`
    );
  }
}
