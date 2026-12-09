import { NextResponse } from "next/server";
import { z } from "zod";
import { createPriceAlert, listUserAlerts } from "@/src/modules/alerts/service";
import {
  GUEST_COOKIE_NAME,
  getSessionFromRequest,
  resolveGuestIdentity,
} from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

const createAlertSchema = z.object({
  cmcId: z.number().int().positive(),
  operator: z.enum(["ABOVE", "BELOW"]),
  thresholdUsd: z.union([z.string(), z.number()]).transform((v) => String(v)),
  cooldownSeconds: z.number().int().min(60).max(86400).optional(),
});

function resolveOwnerScope(request: Request) {
  const session = getSessionFromRequest(request);
  if (session) {
    return { ownerId: session.userId, guestCookie: null as string | null };
  }
  const guest = resolveGuestIdentity(request);
  return {
    ownerId: `guest_${guest.cookieValue}`,
    guestCookie: guest.isNewCookie ? guest.cookieValue : null,
  };
}

export async function GET(request: Request) {
  try {
    const { ownerId, guestCookie } = resolveOwnerScope(request);
    const alerts = await listUserAlerts(ownerId);
    const res = NextResponse.json({ success: true, data: { alerts } });
    if (guestCookie) {
      res.cookies.set(GUEST_COOKIE_NAME, guestCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
    }
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const { ownerId, guestCookie } = resolveOwnerScope(request);
    const body = await request.json().catch(() => null);
    const parsed = createAlertSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message:
          "Provide cmcId, operator (ABOVE/BELOW), and positive thresholdUsd.",
        details: { issues: parsed.error.issues },
      });
    }

    const alert = await createPriceAlert({
      ...parsed.data,
      userId: ownerId,
    });
    const res = NextResponse.json(
      { success: true, data: alert },
      { status: 201 }
    );
    if (guestCookie) {
      res.cookies.set(GUEST_COOKIE_NAME, guestCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      });
    }
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
