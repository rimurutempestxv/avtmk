import { NextResponse } from "next/server";
import { deletePriceAlert } from "@/src/modules/alerts/service";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deletePriceAlert({ alertId: id });
    if (!deleted) {
      throw new AppError({
        code: "ASSET_NOT_FOUND",
        statusCode: 404,
        message: `Alert "${id}" was not found.`,
      });
    }
    return NextResponse.json({ success: true, data: { deleted: true, id } });
  } catch (err) {
    return toErrorResponse(err);
  }
}
