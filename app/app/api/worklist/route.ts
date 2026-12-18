import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { worklistCsv } from "@/lib/csv";
import { listReports } from "@/lib/store";

/** GET /api/worklist: every result that is not normal across your patients, Critical and Needs a look first, as CSV. The admin gets everyone's. No Sully call. */
export async function GET() {
  const user = await requireApiUser();
  if (user instanceof NextResponse) return user;
  const reports = (await listReports()).filter((c) => user.role === "admin" || c.provider.id === user.id);
  return new NextResponse(worklistCsv(reports), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="lab-worklist.csv"', "cache-control": "no-store" },
  });
}
