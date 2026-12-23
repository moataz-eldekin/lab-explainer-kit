import { after, NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { errorResponse, readJsonBody } from "@/lib/http";
import { claim, editLine, runLetter, setPersonalNote } from "@/lib/pipeline";
import { letterBlocked } from "@/lib/status";
import { getReport } from "@/lib/store";

export const maxDuration = 300;

/** POST /api/reports/[id]/letter: M1 drafts (or redrafts) the letter lines. Refused while a Critical result has no recorded call. */
export async function POST(_request: Request, ctx: RouteContext<"/api/reports/[id]/letter">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const rep = access.report;
  if (rep.read.status !== "done") return errorResponse({ title: "Not read yet", message: "Read the report first." }, 409);
  if (letterBlocked(rep))
    return errorResponse(
      { title: "Call the patient first", message: "A critical result needs a recorded call that covers it. Call the patient, then record the call. Then the letter can be drafted." },
      409,
    );
  if (!(await claim(rep.id, "letterStep"))) return errorResponse({ title: "Already running", message: "The letter is already being written." }, 409);
  after(() => runLetter(rep.id));
  return NextResponse.json({ report: await getReport(rep.id) });
}

/** PUT /api/reports/[id]/letter: {group, text} rewrites one line; {personalNote} sets the clinician's own note. */
export async function PUT(request: Request, ctx: RouteContext<"/api/reports/[id]/letter">) {
  const access = await requireReportAccess((await ctx.params).id, true);
  if (access instanceof NextResponse) return access;
  const body = await readJsonBody(request);
  if (!body) return errorResponse({ title: "Check the form", message: "Send JSON." });
  if (typeof body.personalNote === "string") return NextResponse.json({ report: await setPersonalNote(access.report.id, body.personalNote) });
  if (typeof body.group !== "string" || typeof body.text !== "string" || !body.text.trim()) return errorResponse({ title: "Check the form", message: "Send the group and the new text." });
  if (!access.report.letter) return errorResponse({ title: "No letter", message: "Draft the letter first." }, 409);
  return NextResponse.json({ report: await editLine(access.report.id, body.group, body.text, access.user.name) });
}
