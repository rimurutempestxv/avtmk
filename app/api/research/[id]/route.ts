import { NextResponse } from "next/server";
import { getPersistedResearchReport } from "@/src/modules/research/store";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const report = await getPersistedResearchReport(id);
    if (!report) {
      throw new AppError({
        code: "ASSET_NOT_FOUND",
        statusCode: 404,
        message: `Research report "${id}" was not found.`,
      });
    }
    return NextResponse.json({ success: true, data: report });
  } catch (err) {
    return toErrorResponse(err);
  }
}
