import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { recordCall } from "@/lib/pipeline";
import { criticals } from "@/lib/status";

/** POST /api/reports/[id]/call: {note} records that a person called the patient about the Critical results. The app places no call. */
export async function POST(request: Request, ctx: RouteContext<"/api/reports/[id]/call">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  if (!criticals(access.report).length) return errorResponse({ title: "Nothing to record", message: "No result is critical." }, 409);
  const body = await readJsonBody(request);
  const note = typeof body?.note === "string" ? body.note : "";
  if (note.trim().length < 3) return errorResponse({ title: "Check the form", message: "Say who called whom, and what was agreed." });
  return NextResponse.json({ report: await recordCall(access.report.id, access.user.name, note) });
}
