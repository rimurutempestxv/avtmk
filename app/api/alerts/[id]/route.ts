import { NextResponse } from "next/server";
import { deletePriceAlert } from "@/src/modules/alerts/service";
import {
  getSessionFromRequest,
  resolveGuestIdentity,
} from "@/src/modules/auth/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = getSessionFromRequest(request);
    const ownerId = session
      ? session.userId
      : `guest_${resolveGuestIdentity(request).cookieValue}`;
    const { id } = await context.params;
    const deleted = await deletePriceAlert({
      alertId: id,
      userId: ownerId,
    });
    if (!deleted) {
      throw new AppError({
        code: "ASSET_NOT_FOUND",
        statusCode: 404,
        message: "Alert was not found in your account.",
      });
    }
    return NextResponse.json({ success: true, data: { deleted: true, id } });
  } catch (err) {
    return toErrorResponse(err);
  }
}
