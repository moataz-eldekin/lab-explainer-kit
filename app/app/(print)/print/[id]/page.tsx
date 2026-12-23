import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintBar } from "@/components/report/PrintBar";
import { LocalDay } from "@/components/LocalDay";
import { canView, requirePageUser } from "@/lib/auth";
import { publicInfo } from "@/lib/catalog";
import { getClinic } from "@/lib/clinic";
import { letterDoc, letterText } from "@/lib/letterdoc";
import { current, factsKey, letterBlocked } from "@/lib/status";
import { getReport } from "@/lib/store";

/** Print-ready (Print, or Save as PDF): the letter to the patient, on the clinic's letterhead. */
export default async function LetterPage({ params }: PageProps<"/print/[id]">) {
  await connection();
  const user = await requirePageUser();
  const { id } = await params;
  const rep = await getReport(id);
  if (!rep || !canView(user, rep) || !rep.analysis || !rep.letter) notFound();
  // No letter while a Critical result has no recorded call that covers it, or while it was drafted from other statuses.
  if (letterBlocked(rep) || (rep.letter.facts && rep.letter.facts !== factsKey(rep)))
    return (
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-3 px-6 py-10 text-[16px]">
        <p className="rounded-[8px] border border-ink px-3 py-2">
          {letterBlocked(rep)
            ? "This letter cannot be printed: a result is critical and no recorded call covers it. Call the patient and record the call first."
            : "This letter cannot be printed: a status changed since it was drafted. Draft the letter again."}
        </p>
      </div>
    );
  const clinic = getClinic();
  const doc = letterDoc({
    patient: rep.patient.name,
    collected: rep.analysis.collected,
    results: current(rep),
    lines: rep.letter.lines,
    personalNote: rep.personalNote,
    clinic,
    provider: rep.provider,
    info: publicInfo(),
    call: rep.call,
    approved: rep.approved,
  });

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-6 py-10 font-sans text-[16px] leading-[1.6] print:max-w-none print:gap-4 print:px-0 print:py-0">
      <PrintBar text={letterText(doc)} backHref={`/reports/${rep.id}`} />
      {rep.approved ? null : <p className="rounded-[8px] border border-ink px-3 py-2 text-[13px]">{doc.draft}</p>}
      <header className="flex flex-col gap-0.5 border-b border-ink pb-3 text-[13px] text-graphite">
        <span className="text-[16px] font-medium text-ink">{clinic.name}</span>
        <span>{[clinic.address, clinic.phone ? `Phone ${clinic.phone}` : null, clinic.fax ? `Fax ${clinic.fax}` : null].filter(Boolean).join(" · ")}</span>
        <span>
          <LocalDay iso={rep.approved?.at ?? new Date().toISOString()} />
        </span>
      </header>
      <p>{doc.greeting}</p>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.group} className="flex break-inside-avoid flex-col gap-0.5">
          <h2 className="text-[17px] font-medium">{s.title}</h2>
          <p>{s.text}</p>
        </section>
      ))}
      <section className="flex break-inside-avoid flex-col gap-1">
        <h2 className="text-[17px] font-medium">Your results</h2>
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-ink">
            <tr>
              <th className="py-1 pr-3 font-medium">Test</th>
              <th className="py-1 pr-3 font-medium">Your result</th>
              <th className="py-1 pr-3 font-medium">Range on your report</th>
              <th className="py-1 font-medium">What it means</th>
            </tr>
          </thead>
          <tbody>
            {doc.table.map((t) => (
              <tr key={t.id} className="border-b border-fog">
                <td className="py-1 pr-3">{t.test}</td>
                <td className="py-1 pr-3">{t.result}</td>
                <td className="py-1 pr-3">{t.range}</td>
                <td className="py-1">{t.means}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {doc.personalNote ? <p className="whitespace-pre-wrap">{doc.personalNote}</p> : null}
      <section className="flex break-inside-avoid flex-col gap-1">
        <h2 className="text-[17px] font-medium">What these tests measure</h2>
        <ul className="flex flex-col gap-1 text-[14px]">
          {doc.measures.map((m) => (
            <li key={m.name}>
              <span className="font-medium">{m.name}:</span> {m.text} <span className="text-graphite">{m.link}</span>
            </li>
          ))}
        </ul>
      </section>
      <p>{doc.closing}</p>
      <p className="whitespace-pre-line">{doc.signOff.join("\n")}</p>
      <footer className="border-t border-fog pt-2 text-[11px] text-graphite">{doc.source}</footer>
    </div>
  );
}
