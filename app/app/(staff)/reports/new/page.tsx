import { connection } from "next/server";
import { NewReportForm } from "@/components/report/NewReportForm";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listSamples } from "@/lib/samples";

export default async function NewReportPage() {
  await connection();
  await requirePageUser("provider");
  const samples = await listSamples();
  return (
    <div className="flex flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="New" highlight="lab report">
          Upload one patient&apos;s lab report as a PDF, scans, photos or text, with any earlier reports for trends, or start from a sample. Pages are read on this server first. Nothing goes to Sully
          until you press Read the report.
        </PageHeading>
      </section>
      <section className="bg-cream">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
          <NewReportForm samples={samples} />
        </div>
      </section>
    </div>
  );
}
