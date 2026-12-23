import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { recordCall } from "@/lib/pipeline";
import { criticals, readRunning } from "@/lib/status";

/**
 * POST /api/reports/[id]/call: {note, shown} records that a person called the patient about the Critical results. "shown" is
 * the Critical results' keys the screen showed; when they are not the Critical results now, nothing is recorded (409). The
 * app places no call.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/reports/[id]/call">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  if (readRunning(access.report)) return errorResponse({ title: "Wait", message: "The report is being read. Record the call when the read is done." }, 409);
  if (!criticals(access.report).length) return errorResponse({ title: "Nothing to record", message: "No result is critical." }, 409);
  const body = await readJsonBody(request);
  const note = typeof body?.note === "string" ? body.note : "";
  const shown = Array.isArray(body?.shown) && body.shown.every((x: unknown) => typeof x === "string") ? (body.shown as string[]) : null;
  if (!shown) return errorResponse({ title: "Check the form", message: "Send the critical results the screen showed." });
  if (note.trim().length < 3) return errorResponse({ title: "Check the form", message: "Say who called whom, and what was agreed." });
  const out = await recordCall(access.report.id, access.user.name, note, shown);
  if (out.refused) return errorResponse({ title: "Look again", message: out.refused }, 409);
  return NextResponse.json({ report: out.report });
}
