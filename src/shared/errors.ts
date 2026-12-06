import { NextResponse } from "next/server";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "ASSET_NOT_FOUND"
  | "ASSET_AMBIGUOUS"
  | "CMC_RATE_LIMIT"
  | "CMC_UNAVAILABLE"
  | "GEMINI_UNAVAILABLE"
  | "RESEARCH_LIMIT_EXCEEDED"
  | "GUEST_LIMIT_REACHED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_IMPLEMENTED"
  | "INTERNAL_ERROR";

export interface ErrorEnvelope {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    retryable: boolean;
    details?: Record<string, unknown>;
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;

  constructor(params: {
    code: ErrorCode;
    message: string;
    statusCode?: number;
    retryable?: boolean;
    details?: Record<string, unknown>;
  }) {
    super(params.message);
    this.name = "AppError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? defaultStatusForCode(params.code);
    this.retryable = params.retryable ?? false;
    this.details = params.details;
  }
}

function defaultStatusForCode(code: ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
    case "ASSET_AMBIGUOUS":
      return 400;
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
    case "GUEST_LIMIT_REACHED":
      return 403;
    case "ASSET_NOT_FOUND":
      return 404;
    case "CMC_RATE_LIMIT":
    case "RESEARCH_LIMIT_EXCEEDED":
      return 429;
    case "NOT_IMPLEMENTED":
      return 501;
    case "CMC_UNAVAILABLE":
    case "GEMINI_UNAVAILABLE":
      return 503;
    case "INTERNAL_ERROR":
    default:
      return 500;
  }
}

export function toErrorResponse(err: unknown): NextResponse<ErrorEnvelope> {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          retryable: err.retryable,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
  }

  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
        retryable: false,
      },
    },
    { status: 500 }
  );
}
