import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { deleteReport } from "@/lib/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  const access = await requireReportAccess((await ctx.params).id);
  if (access instanceof NextResponse) return access;
  return NextResponse.json({ report: access.report });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  await deleteReport(access.report.id);
  return new NextResponse(null, { status: 204 });
}
