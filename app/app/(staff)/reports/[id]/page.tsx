import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ReportView } from "@/components/report/ReportView";
import { canView, requirePageUser } from "@/lib/auth";
import { publicInfo } from "@/lib/catalog";
import { getClinic } from "@/lib/clinic";
import { isDemoMode } from "@/lib/config";
import { chunkPages } from "@/lib/extract";
import { getProvider, getReport } from "@/lib/store";

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  await connection();
  const user = await requirePageUser();
  const { id } = await params;
  const report = await getReport(id);
  // Another provider's report looks exactly like a missing one.
  if (!report || !canView(user, report)) notFound();
  const formerProvider = !(await getProvider(report.provider.id));
  return (
    <ReportView
      initialReport={report}
      readOnly={report.provider.id !== user.id}
      formerProvider={formerProvider}
      chunkCount={chunkPages(report.pages).length}
      demo={isDemoMode()}
      info={publicInfo()}
      clinic={getClinic()}
    />
  );
}
