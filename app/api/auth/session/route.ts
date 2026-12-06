import { NextResponse } from "next/server";
import {
  FREE_GUEST_QUERY_LIMIT,
  getGuestQueryCount,
  getSessionFromRequest,
  getUserQueryCount,
  resolveGuestIdentity,
} from "@/src/modules/auth/service";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (session) {
      const queryCount = await getUserQueryCount(session.userId);
      return NextResponse.json({
        success: true,
        data: {
          authenticated: true,
          user: {
            id: session.userId,
            walletAddress: session.walletAddress,
            walletChain: session.walletChain,
            queryCount,
          },
          guest: {
            used: 0,
            limit: FREE_GUEST_QUERY_LIMIT,
            remaining: FREE_GUEST_QUERY_LIMIT,
          },
        },
      });
    }

    const { guestKey } = resolveGuestIdentity(request);
    const used = await getGuestQueryCount(guestKey);

    return NextResponse.json({
      success: true,
      data: {
        authenticated: false,
        user: null,
        guest: {
          used,
          limit: FREE_GUEST_QUERY_LIMIT,
          remaining: Math.max(0, FREE_GUEST_QUERY_LIMIT - used),
        },
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
