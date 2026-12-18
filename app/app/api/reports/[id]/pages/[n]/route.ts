import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/auth";
import { getPageImage } from "@/lib/store";

/** GET /api/reports/[id]/pages/[n]: the image of a scanned page (PNG). */
export async function GET(_request: Request, ctx: RouteContext<"/api/reports/[id]/pages/[n]">) {
  const { id, n } = await ctx.params;
  const access = await requireReportAccess(id);
  if (access instanceof NextResponse) return access;
  const png = await getPageImage(access.report.id, Number(n));
  if (!png) return NextResponse.json({ error: { title: "Not found", message: "This page has no image." } }, { status: 404 });
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
