import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { setOverride } from "@/lib/pipeline";
import type { ResultStatus } from "@/lib/types";

const STATUSES: ResultStatus[] = ["normal", "high", "low", "abnormal", "critical", "not_ready"];

/**
 * PUT /api/reports/[id]/results/[rid]: {status, reason} changes one result's status; {clear: true} undoes it.
 * A critical result cannot be changed to something else: call the patient first, then record the call.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/reports/[id]/results/[rid]">) {
  const { id, rid } = await ctx.params;
  const access = await requireReportAccess(id, true);
  if (access instanceof NextResponse) return access;
  const r = access.report.analysis?.results.find((x) => x.id === rid && x.role === "current");
  if (!r) return errorResponse({ title: "Not found", message: "That result does not exist." }, 404);
  const body = await readJsonBody(request);
  if (body?.clear === true) return NextResponse.json({ report: await setOverride(id, rid, null) });
  const status = body?.status as ResultStatus;
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (!STATUSES.includes(status)) return errorResponse({ title: "Check the form", message: "Pick a status." });
  if (reason.length < 3) return errorResponse({ title: "Check the form", message: "Say why. The reason is kept with the result." });
  if (r.status === "critical" && status !== "critical") return errorResponse({ title: "Critical", message: "A critical result stays critical. Call the patient and record the call." }, 409);
  return NextResponse.json({ report: await setOverride(id, rid, { status, reason, by: access.user.name }) });
}
