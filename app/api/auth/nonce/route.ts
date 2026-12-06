import { NextResponse } from "next/server";
import { z } from "zod";
import { createWalletNonce } from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const nonceSchema = z.object({
  walletAddress: z.string().min(20).max(128),
  chain: z.enum(["EVM", "SOLANA"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = nonceSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: "Provide a valid walletAddress and chain (EVM or SOLANA).",
      });
    }

    const challenge = await createWalletNonce(parsed.data);
    return NextResponse.json({ success: true, data: challenge });
  } catch (err) {
    return toErrorResponse(err);
  }
}
