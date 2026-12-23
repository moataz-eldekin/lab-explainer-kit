import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { setOverride } from "@/lib/pipeline";
import { inRangeRefusal, letterRunning, lowerCriticalRefusal, readRunning } from "@/lib/status";
import type { ResultStatus } from "@/lib/types";

const STATUSES: ResultStatus[] = ["normal", "high", "low", "abnormal", "critical", "not_ready"];

/**
 * PUT /api/reports/[id]/results/[rid]: {status, reason} changes one result's status; {clear: true} undoes it.
 * A Critical from a lab flag or a limit is lowered only after a recorded call that covers it, or with a reason of 20
 * characters or more (kept in the audit log). One from words or a code alone is lowered with any reason.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/reports/[id]/results/[rid]">) {
  const { id, rid } = await ctx.params;
  const access = await requireReportAccess(id, true);
  if (access instanceof NextResponse) return access;
  const r = access.report.analysis?.results.find((x) => x.id === rid && x.role === "current");
  if (!r) return errorResponse({ title: "Not found", message: "That result does not exist." }, 404);
  // While the letter is drafted, statuses stay as they are: the letter is written from them.
  // While the report is read, statuses wait: the read would otherwise save over the change.
  if (readRunning(access.report)) return errorResponse({ title: "Wait", message: "The report is being read. Change statuses when the read is done." }, 409);
  if (letterRunning(access.report)) return errorResponse({ title: "Wait", message: "The letter is being drafted. Change statuses when it is done." }, 409);
  const body = await readJsonBody(request);
  if (body?.clear === true) return NextResponse.json({ report: await setOverride(id, rid, null) });
  const status = body?.status as ResultStatus;
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (!STATUSES.includes(status)) return errorResponse({ title: "Check the form", message: "Pick a status." });
  if (reason.length < 3) return errorResponse({ title: "Check the form", message: "Say why. The reason is kept with the result." });
  const refusal = inRangeRefusal(r, status) ?? lowerCriticalRefusal(access.report, r, status, reason);
  if (refusal) return errorResponse({ title: "Critical", message: refusal }, 409);
  return NextResponse.json({ report: await setOverride(id, rid, { status, reason, by: access.user.name }) });
}
