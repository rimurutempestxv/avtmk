import { NextResponse } from "next/server";
import {
  FREE_GUEST_QUERY_LIMIT,
  getGuestQueryCount,
  getSessionFromRequest,
  getUserProfileStats,
  resolveGuestIdentity,
  shortenAddress,
} from "@/src/modules/auth/service";
import { toErrorResponse } from "@/src/shared/errors";

export async function GET(request: Request) {
  try {
    const session = getSessionFromRequest(request);
    if (session) {
      const stats = await getUserProfileStats(session.userId);
      return NextResponse.json({
        success: true,
        data: {
          authenticated: true,
          user: {
            id: session.userId,
            walletAddress: session.walletAddress,
            shortAddress: shortenAddress(session.walletAddress),
            walletChain: session.walletChain,
            queryCount: stats.queryCount,
            watchlistCount: stats.watchlistCount,
            alertCount: stats.alertCount,
            createdAt: stats.createdAt,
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
