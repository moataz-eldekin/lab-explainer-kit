import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { approve } from "@/lib/pipeline";

/** POST /api/reports/[id]/approve: approve the statuses and the letter. Nothing is sent: print, copy or export it. */
export async function POST(_request: Request, ctx: RouteContext<"/api/reports/[id]/approve">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const out = await approve(access.report.id, access.user.name);
  if ("error" in out) return errorResponse({ title: "Not yet", message: out.error }, 409);
  return NextResponse.json({ report: out });
}
