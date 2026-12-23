import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { setOverride } from "@/lib/pipeline";
import type { ResultStatus } from "@/lib/types";

const STATUSES: ResultStatus[] = ["normal", "high", "low", "abnormal", "critical", "not_ready"];

/**
 * PUT /api/reports/[id]/results/[rid]: {status, reason} changes one result's status; {clear: true} undoes it.
 * A Critical from a lab flag or a limit is lowered only after a recorded call that covers it, or with a reason of 20
 * characters or more (kept in the audit log). One from words or a code alone is lowered with any reason. Every rule is
 * checked under the store's lock (lib/pipeline.ts setOverride): a refusal is a 409 and changes nothing.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/reports/[id]/results/[rid]">) {
  const { id, rid } = await ctx.params;
  const access = await requireReportAccess(id, true);
  if (access instanceof NextResponse) return access;
  const body = await readJsonBody(request);
  let change: { status: ResultStatus; reason: string; by: string } | null = null;
  if (body?.clear !== true) {
    const status = body?.status as ResultStatus;
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";
    if (!STATUSES.includes(status)) return errorResponse({ title: "Check the form", message: "Pick a status." });
    if (reason.length < 3) return errorResponse({ title: "Check the form", message: "Say why. The reason is kept with the result." });
    change = { status, reason, by: access.user.name };
  }
  const out = await setOverride(id, rid, change);
  if (out.refused) return errorResponse({ title: "Not changed", message: out.refused }, out.refused === "That result does not exist." ? 404 : 409);
  return NextResponse.json({ report: out.report });
}
