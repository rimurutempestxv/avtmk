import { NextResponse } from "next/server";
import {
  getSessionFromRequest,
  readGuestReportIds,
} from "@/src/modules/auth/service";
import { getScopedResearchReport } from "@/src/modules/research/store";
import { AppError, toErrorResponse } from "@/src/shared/errors";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = getSessionFromRequest(request);
    const report = await getScopedResearchReport({
      researchId: id,
      userId: session?.userId ?? null,
      allowedReportIds: session ? undefined : readGuestReportIds(request),
    });
    if (!report) {
      throw new AppError({
        code: "ASSET_NOT_FOUND",
        statusCode: 404,
        message: "Research report was not found in your account.",
      });
    }
    return NextResponse.json({
      success: true,
      data: {
        researchId: report.researchId,
        dataMode: report.dataMode,
        findings: report.findings,
        calculations: report.calculations,
        evidence: report.evidence,
        limitations: report.limitations,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
