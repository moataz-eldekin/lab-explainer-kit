import { after, NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { claim, runRead } from "@/lib/pipeline";
import { getReport } from "@/lib/store";

export const maxDuration = 300;

/**
 * POST /api/reports/[id]/read: read the report. Text to JSON reads the pages (once per chunk, cached),
 * plain code checks every result, M1 writes the care team lines and, unless a result is Critical,
 * the letter lines. Returns at once; the page polls GET /api/reports/[id].
 * Owner only. A second request while one is running gets 409.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/reports/[id]/read">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  if (!(await claim(access.report.id, "read"))) return errorResponse({ title: "Already running", message: "This report is already being read." }, 409);
  after(() => runRead(access.report.id));
  return NextResponse.json({ report: await getReport(access.report.id) });
}
