import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { toFhirBundle } from "@/lib/fhir";
import { errorResponse } from "@/lib/http";

/** GET /api/reports/[id]/fhir: the report as a FHIR R4 Bundle (DiagnosticReport and Observations). No Sully call. */
export async function GET(_request: Request, ctx: RouteContext<"/api/reports/[id]/fhir">) {
  const access = await requireReportAccess((await ctx.params).id);
  if (access instanceof NextResponse) return access;
  if (!access.report.analysis) return errorResponse({ title: "Nothing yet", message: "Read the report first." }, 409);
  return new NextResponse(JSON.stringify(toFhirBundle(access.report), null, 2), {
    headers: { "content-type": "application/fhir+json", "content-disposition": `attachment; filename="lab-report-${access.report.id.slice(0, 8)}.json"` },
  });
}
