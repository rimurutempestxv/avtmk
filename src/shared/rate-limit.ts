import { AppError } from "@/src/shared/errors";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function enforceRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): void {
  const now = Date.now();
  const existing = buckets.get(params.key);

  if (!existing || now > existing.resetAt) {
    buckets.set(params.key, { count: 1, resetAt: now + params.windowMs });
    return;
  }

  if (existing.count >= params.maxRequests) {
    throw new AppError({
      code: "RESEARCH_LIMIT_EXCEEDED",
      message: "Too many requests. Please wait a moment before retrying.",
      retryable: true,
    });
  }

  existing.count += 1;
}

export function clientIpFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") ?? "local";
}
