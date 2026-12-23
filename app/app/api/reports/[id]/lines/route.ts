import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { markLinesRead } from "@/lib/pipeline";

/**
 * POST /api/reports/[id]/lines: {page, read, key} ticks (or unticks) "I read these lines" for the lines on one page that
 * the app did not use. `key` is the key of the lines the person saw (from the report); a tick on lines that have since
 * changed is refused. The server records who ticked and when; approval needs a tick on every page with such lines.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/reports/[id]/lines">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const body = await readJsonBody(request);
  const page = typeof body?.page === "number" && Number.isInteger(body.page) ? body.page : null;
  if (page === null || typeof body?.read !== "boolean") return errorResponse({ title: "Check the form", message: "Say which page, and whether you read its lines." });
  const key = typeof body?.key === "string" ? body.key : "";
  const out = await markLinesRead(access.report.id, access.user.name, page, body.read, key);
  if ("error" in out) return errorResponse({ title: "Not yet", message: out.error }, 409);
  return NextResponse.json({ report: out });
}
