import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Download, FileStack } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonClass, ButtonLink } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { formatDay, REPORT_STATUS_LABELS, reportStatus } from "@/lib/format";
import { STATUS_WORDS } from "@/lib/labels";
import { called, criticals, current, effective, letterBlocked, linesToRead, STATUS_ORDER, undecided } from "@/lib/status";
import { listProviders, listReports } from "@/lib/store";
import type { LabResult, Report } from "@/lib/types";

export default async function HomePage() {
  await connection();
  const user = await requirePageUser();
  const isAdmin = user.role === "admin";
  const all = await listReports();
  // Providers see only their own; the admin sees everyone's (read only).
  const reports = isAdmin ? all : all.filter((c) => c.provider.id === user.id);
  const activeIds = new Set((await listProviders()).map((p) => p.id));

  return (
    <div className="flex flex-col">
      <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 pt-10 pb-12 md:flex-row md:items-end md:justify-between">
        <PageHeading before={isAdmin ? "All lab reports," : "Explain the"} highlight={isAdmin ? "read only" : "lab results"}>
          Upload a patient&apos;s lab report. The app reads every result, checks it against the printed range in plain code, shows the row on the page behind each answer, and drafts a plain-language
          letter. Critical results come first, and you approve every letter. Nothing is sent.
        </PageHeading>
        {isAdmin ? null : <ButtonLink href="/reports/new">New report</ButtonLink>}
      </section>

      <section className="bg-cream">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-10 px-6 py-12">
          {reports.length === 0 ? (
            <EmptyState isAdmin={isAdmin} />
          ) : (
            <>
              <Worklist reports={reports} />
              <ReportList reports={reports} activeIds={activeIds} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}

/** Every result that is not normal across reports: Critical first, then Needs a look, then the rest. */
function Worklist({ reports }: { reports: Report[] }) {
  const rows: Array<{ rep: Report; r: LabResult }> = [];
  for (const rep of reports) if (!rep.approved) for (const r of current(rep)) if (effective(r) !== "normal") rows.push({ rep, r });
  rows.sort((a, b) => STATUS_ORDER.indexOf(effective(a.r)) - STATUS_ORDER.indexOf(effective(b.r)) || a.rep.patient.name.localeCompare(b.rep.patient.name));
  const reportCount = new Set(rows.map((x) => x.rep.id)).size;
  return (
    <section aria-labelledby="open-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="open-title" className="text-[24px] font-medium tracking-[-0.02em]">
          Worklist
        </h2>
        <span className="flex items-center gap-4 text-[14px] text-graphite">
          {rows.length} result{rows.length === 1 ? "" : "s"}, {reportCount} report{reportCount === 1 ? "" : "s"}, not approved yet
          <a href="/api/worklist" className={buttonClass("secondary", "sm")}>
            <Download aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            CSV
          </a>
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-[16px] bg-paper px-5 py-4 text-[14px] text-graphite">Nothing waiting. Results that are not In range show here until their report is approved.</p>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-fog bg-paper">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-fog text-graphite">
              <tr>
                <th className="px-4 py-3 font-normal">Status</th>
                <th className="px-4 py-3 font-normal">Patient</th>
                <th className="px-4 py-3 font-normal">Test</th>
                <th className="px-4 py-3 font-normal">Result</th>
                <th className="px-4 py-3 font-normal">Printed range</th>
                <th className="px-4 py-3 font-normal">Next step</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ rep, r }) => {
                const st = effective(r);
                return (
                  <tr key={`${rep.id}-${r.id}`} className="border-b border-fog last:border-0">
                    <td className="px-4 py-3">
                      <Badge tone={st === "critical" ? "ink" : st === "look" ? "sky" : "outline"}>{STATUS_WORDS[st]}</Badge>
                    </td>
                    <td className="px-4 py-3">{rep.patient.name}</td>
                    <td className="px-4 py-3">
                      <Link href={`/reports/${rep.id}#${r.id}`} className="underline-offset-4 hover:underline">
                        {r.test}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{[r.value, r.unit].filter(Boolean).join(" ") || "None"}</td>
                    <td className="px-4 py-3 text-graphite">{r.range ?? "None printed"}</td>
                    <td className="px-4 py-3">{nextStep(rep, r)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function nextStep(rep: Report, r: LabResult): string {
  const st = effective(r);
  if (st === "critical" && !called(rep, r)) return "Call the patient first";
  if (r.status === "look" && !r.override) return "Decide the status";
  if (!rep.letter) return "Draft the letter";
  if (!rep.analysis?.unused || linesToRead(rep).length) return "Read the lines not used";
  return "Approve the letter";
}

function ReportList({ reports, activeIds }: { reports: Report[]; activeIds: Set<string> }) {
  const sorted = [...reports].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
  return (
    <section aria-labelledby="reports-title" className="flex flex-col gap-3">
      <h2 id="reports-title" className="text-[24px] font-medium tracking-[-0.02em]">
        Reports
      </h2>
      <ul className="flex flex-col gap-3" aria-label="Reports">
        {sorted.map((c) => {
          const status = reportStatus(c);
          const crit = criticals(c).length;
          const left = undecided(c).length;
          const excluded = c.pages.filter((p) => p.status === "other_patient").length;
          return (
            <li key={c.id}>
              <Link
                href={`/reports/${c.id}`}
                className="group grid grid-cols-1 gap-3 rounded-[16px] border border-fog bg-paper p-5 hover:border-silver md:grid-cols-[1.4fr_1fr_1.6fr_auto] md:items-center md:gap-6 md:px-6"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-[16px] font-medium">{c.patient.name}</span>
                  <span className="text-[14px] text-graphite">
                    {c.title}
                    {c.analysis?.collected ? ` · ${formatDay(c.analysis.collected)}` : ""} · {c.pages.length} page{c.pages.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="flex flex-col gap-1 text-[14px]">
                  <span>{c.provider.name}</span>
                  <span className="text-graphite">{activeIds.has(c.provider.id) ? c.provider.specialty : "Former provider"}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={status === "call" ? "ink" : "outline"}>{REPORT_STATUS_LABELS[status]}</Badge>
                  {crit ? <Badge tone="ink">{crit} critical</Badge> : null}
                  {left ? (
                    <Badge tone="sky">
                      {left} need{left === 1 ? "s" : ""} a look
                    </Badge>
                  ) : null}
                  {excluded ? (
                    <Badge tone="outline">
                      {excluded} page{excluded === 1 ? "" : "s"} left out
                    </Badge>
                  ) : null}
                  {c.demo ? <Badge>Demo</Badge> : null}
                </div>
                <ArrowRight aria-hidden className="hidden h-5 w-5 text-graphite transition group-hover:translate-x-0.5 md:block" strokeWidth={1.5} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Reports with a Critical result and no call first, then those with results to decide. */
function rank(c: Report): number {
  if (c.approved) return 3;
  if (letterBlocked(c)) return 0;
  if (undecided(c).length) return 1;
  return 2;
}

function EmptyState({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-[16px] bg-paper px-6 py-16 text-center">
      <FileStack aria-hidden className="h-8 w-8 text-graphite" strokeWidth={1.5} />
      <h2 className="text-[24px] font-medium tracking-[-0.02em]">No lab reports yet</h2>
      {isAdmin ? null : (
        <>
          <p className="max-w-md text-graphite">Start with one of the sample reports, or upload one of your own.</p>
          <ButtonLink href="/reports/new">Start one</ButtonLink>
        </>
      )}
    </div>
  );
}
