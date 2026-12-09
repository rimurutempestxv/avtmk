import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  verifyWalletLogin,
} from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const verifySchema = z.object({
  walletAddress: z.string().min(20).max(128),
  chain: z.enum(["EVM", "SOLANA"]),
  nonce: z.string().min(8).max(128),
  signature: z.string().min(32).max(512),
  signedMessage: z.string().min(10).max(4096).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Missing walletAddress, chain, nonce, or signature.",
      });
    }

    const { token, user } = await verifyWalletLogin(parsed.data);

    const response = NextResponse.json({
      success: true,
      data: { authenticated: true, user },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err) {
    return toErrorResponse(err);
  }
}
