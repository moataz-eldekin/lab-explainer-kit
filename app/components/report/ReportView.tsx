"use client";

import { Check, ChevronLeft, ChevronRight, Download, ExternalLink, Image as ImageIcon, LoaderCircle, PenLine, Phone, Play, RotateCcw, Trash2, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Select, Textarea } from "@/components/ui/Field";
import type { TestNames } from "@/lib/catalog";
import { api, asAppError, postJson } from "@/lib/client";
import { LocalTime } from "@/components/LocalDay";
import { formatDay, REPORT_STATUS_LABELS, reportStatus } from "@/lib/format";
import { FLAG_LABELS, STATUS_HELP, STATUS_WORDS, TREND_WORDS } from "@/lib/labels";
import { letterDoc, letterText } from "@/lib/letterdoc";
import { findQuote } from "@/lib/quote";
import { approvalBlockers, called, criticalKeys, criticals, inRangeRefusal, current, effective, letterBlocked, linesKey, STATUS_ORDER, STRONG_REASON, undecided } from "@/lib/status";
import type { AppError, CheckResult, LabResult, Page, Report, ResultStatus, UnusedPage } from "@/lib/types";
import { ApiCallsPanel } from "@/components/report/ApiCallsPanel";

type ReportResponse = { report: Report };
const TEXT_TO_JSON_PRICE = 0.05;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const tone = (s: ResultStatus) => (s === "critical" ? "ink" : s === "look" ? "sky" : s === "normal" ? "outline" : "fog");
const json = (body: unknown): RequestInit => ({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function ReportView({
  initialReport,
  readOnly,
  formerProvider,
  chunkCount,
  demo,
  info,
  clinic,
}: {
  initialReport: Report;
  readOnly: boolean;
  formerProvider: boolean;
  chunkCount: number;
  demo: boolean;
  info: TestNames;
  clinic: { name: string; phone?: string };
}) {
  const router = useRouter();
  const [rep, setRep] = useState(initialReport);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(rep.pages.find((p) => p.role === "current")?.n ?? 1);
  const [tab, setTab] = useState<"letter" | "team" | "pages">("letter");

  const running = rep.read.status === "running" || rep.letterStep.status === "running";
  const a = rep.analysis;
  const done = rep.read.status === "done" && Boolean(a);
  const status = reportStatus(rep);
  const results = current(rep);
  const byId = useMemo(() => new Map((a?.results ?? []).map((x) => [x.id, x])), [a]);
  const crit = criticals(rep);
  const blocked = letterBlocked(rep);
  const left = undecided(rep).length;
  const blockers = approvalBlockers(rep);
  const n = (s: ResultStatus) => results.filter((r) => effective(r) === s).length;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      try {
        setRep((await api<ReportResponse>(`/api/reports/${rep.id}`)).report);
      } catch {
        // keep the last known state
      }
    }, 2000);
    return () => clearInterval(t);
  }, [running, rep.id]);

  // A link like /reports/<id>#R3 from the worklist scrolls to that result and shows its page.
  useEffect(() => {
    if (!done || typeof window === "undefined" || !window.location.hash) return;
    const id = window.location.hash.slice(1);
    document.getElementById(id)?.scrollIntoView({ block: "center" });
    const r = byId.get(id);
    if (!r) return;
    const t = setTimeout(() => {
      setSelected(id);
      setPage(r.page);
    }, 0);
    return () => clearTimeout(t);
  }, [done, byId]);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(asAppError(err));
      // A refusal ("changed since this page was loaded", "wait") means the report moved on: show it as it is now, next to
      // the message, so nobody has to reload.
      try {
        setRep((await api<ReportResponse>(`/api/reports/${rep.id}`)).report);
      } catch {
        // keep the last known state
      }
      throw err;
    } finally {
      setBusy(false);
    }
  }
  const quiet = (p: Promise<void>) => void p.catch(() => undefined);
  const pick = (id: string) => {
    setSelected(id);
    const x = byId.get(id);
    if (x) setPage(x.page);
  };
  const openPage = (p: number) => {
    setSelected(null);
    setPage(p);
  };
  const run = () => quiet(act(async () => setRep((await postJson<ReportResponse>(`/api/reports/${rep.id}/read`, {})).report)));
  const draft = () => quiet(act(async () => setRep((await postJson<ReportResponse>(`/api/reports/${rep.id}/letter`, {})).report)));
  const remove = () =>
    quiet(
      act(async () => {
        if (!window.confirm("Delete this report, its statuses and its letter? This cannot be undone.")) return;
        await api(`/api/reports/${rep.id}`, { method: "DELETE" });
        router.push("/");
        router.refresh();
      }),
    );
  // The call covers the Critical results this screen shows; the server refuses when they changed meanwhile.
  const recordCall = (note: string) => act(async () => setRep((await postJson<ReportResponse>(`/api/reports/${rep.id}/call`, { note, shown: criticalKeys(rep) })).report));
  const override = (rid: string, body: { status: ResultStatus; reason: string } | { clear: true }) =>
    act(async () => setRep((await api<ReportResponse>(`/api/reports/${rep.id}/results/${rid}`, json(body))).report));
  const editLine = (group: string, text: string) => act(async () => setRep((await api<ReportResponse>(`/api/reports/${rep.id}/letter`, json({ group, text }))).report));
  const saveNote = (personalNote: string) => act(async () => setRep((await api<ReportResponse>(`/api/reports/${rep.id}/letter`, json({ personalNote }))).report));
  const approve = () => quiet(act(async () => setRep((await postJson<ReportResponse>(`/api/reports/${rep.id}/approve`, {})).report)));
  const tickLines = (p: UnusedPage, read: boolean) => quiet(act(async () => setRep((await postJson<ReportResponse>(`/api/reports/${rep.id}/lines`, { page: p.page, read, key: linesKey(p) })).report)));

  const firstName = rep.patient.name.split(" ")[0];
  const calls = rep.calls.filter((c) => !c.demo);
  const okCalls = calls.filter((c) => c.ok);
  const tokens = calls.reduce((t, c) => t + (c.usage ? c.usage.promptTokens + c.usage.completionTokens : 0), 0);
  const spent =
    okCalls.filter((c) => c.path.includes("text-to-json")).length * TEXT_TO_JSON_PRICE +
    okCalls.reduce((t, c) => t + (c.usage ? (c.usage.promptTokens * 1.5 + c.usage.completionTokens * 4.6) / 1_000_000 : 0), 0);
  const order = Object.keys(info.groups);
  const groups = [...new Set(results.map((r) => r.group))].sort((x, y) => order.indexOf(x) - order.indexOf(y));
  const earlierPages = rep.pages.filter((p) => p.role === "earlier").length;
  const tabs: Array<[typeof tab, string]> = [
    ["letter", "Letter to the patient"],
    ["team", `Care team lines · ${a?.team.length ?? 0}`],
    ["pages", `Pages · ${rep.pages.length}`],
  ];

  return (
    <div className="flex flex-col">
      <section className="mx-auto flex w-full max-w-[1320px] flex-col gap-5 px-6 pt-10 pb-10">
        <p className="text-[14px] text-graphite">{rep.sourceName.includes(rep.title) ? rep.sourceName : `${rep.title} · ${rep.sourceName}`}</p>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h1 className="font-serif text-[40px] leading-[1.1] tracking-[-0.03em] md:text-[48px]">
            {firstName}&apos;s <span className="text-sky">lab results</span>
          </h1>
          <div className="flex flex-wrap gap-2">
            {done && rep.letter ? (
              <Link href={`/print/${rep.id}`} target="_blank" className={buttonClass("secondary", "sm")}>
                <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                Print the letter
              </Link>
            ) : null}
            {done ? (
              <a href={`/api/reports/${rep.id}/fhir`} className={buttonClass("secondary", "sm")}>
                <Download aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                FHIR JSON
              </a>
            ) : null}
            {readOnly ? null : (
              <Button variant="secondary" size="sm" onClick={remove} disabled={busy || running}>
                <Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                Delete
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status === "call" ? "ink" : status === "approved" ? "sky" : "outline"}>{REPORT_STATUS_LABELS[status]}</Badge>
          {a?.collected ? <Badge tone="outline">Collected {formatDay(a.collected)}</Badge> : null}
          <Badge tone="outline">{count(rep.pages.length, "page")}</Badge>
          {earlierPages ? <Badge tone="outline">{earlierPages} from an earlier report</Badge> : null}
          {rep.pages.some((x) => x.source === "ocr") ? <Badge tone="outline">{rep.pages.filter((x) => x.source === "ocr").length} read by OCR</Badge> : null}
          {rep.patient.dob ? <Badge tone="outline">Born {formatDay(rep.patient.dob)}</Badge> : null}
          {rep.patient.age !== undefined ? <Badge tone="outline">Age {rep.patient.age}</Badge> : null}
          {rep.patient.sex ? <Badge tone="outline">{rep.patient.sex === "female" ? "Female" : "Male"}</Badge> : null}
          <Badge tone="outline">Provider: {rep.provider.name}</Badge>
          {formerProvider ? <Badge>Former provider</Badge> : null}
          {readOnly ? <Badge tone="outline">Read only</Badge> : null}
          {rep.demo ? <DemoBadge /> : null}
        </div>
      </section>

      <section className="bg-cream">
        <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-6 py-10">
          {!readOnly && !done && rep.read.status !== "running" ? (
            <div className="flex flex-col gap-4 rounded-[16px] border border-ink bg-paper p-6 md:flex-row md:items-center md:justify-between">
              <div className="flex max-w-3xl flex-col gap-1">
                <h2 className="text-[20px] font-medium">Read the report</h2>
                <p className="text-[14px] text-graphite">
                  Text to JSON pulls every result row from the pages, with the words of the row. Plain code checks each row against its page and gives it a status: In range, high, low, abnormal,
                  critical, not ready, or needs a look. M1 writes a line per result for you, and a plain-language letter for the patient once every critical result has a recorded call.
                </p>
              </div>
              <div className="flex flex-col gap-1 md:items-end">
                <Button onClick={run} disabled={busy}>
                  {rep.read.status === "error" ? <RotateCcw aria-hidden className="h-4 w-4" strokeWidth={1.5} /> : <Play aria-hidden className="h-4 w-4" strokeWidth={1.5} />}
                  {rep.read.status === "error" ? "Try again" : "Read the report"}
                </Button>
                <span className="text-[12px] text-graphite">
                  {rep.demo
                    ? "Demo mode: nothing is sent."
                    : `About $${(chunkCount * TEXT_TO_JSON_PRICE + 0.01).toFixed(2)}: ${count(chunkCount, "Text to JSON request")} for ${count(rep.pages.length, "page")}, and M1's lines (about a cent).`}
                </span>
              </div>
            </div>
          ) : null}

          {running ? (
            <div role="status" className="flex items-center gap-3 rounded-[16px] border border-fog bg-paper p-6">
              <LoaderCircle aria-hidden className="h-5 w-5 animate-spin" strokeWidth={1.5} />
              <div className="flex flex-col">
                <span className="font-medium">{(rep.read.status === "running" ? rep.read.progress : rep.letterStep.progress) ?? "Working"}...</span>
                <span className="text-[14px] text-graphite">Text to JSON reads the pages in parts, plain code checks every result, then M1 writes the lines.</span>
              </div>
            </div>
          ) : null}
          {rep.read.status === "error" && rep.read.error ? <ErrorNotice error={rep.read.error} /> : null}
          {rep.letterStep.status === "error" && rep.letterStep.error ? <ErrorNotice error={rep.letterStep.error} /> : null}
          {error ? <ErrorNotice error={error} /> : null}

          {/* Hidden, not removed, while a read runs: a call note, a reason or a letter edit being typed is still there after it. */}
          {a ? (
            <div hidden={!done} className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr] xl:grid-cols-[1fr_1fr]">
              <div className="flex min-w-0 flex-col gap-6">
                {crit.length ? <CallBox report={rep} results={crit} readOnly={readOnly} busy={busy} onRecord={recordCall} onPick={pick} /> : null}

                <div className="flex flex-col gap-4 rounded-[16px] border border-ink bg-paper p-6 md:p-8">
                  <dl className="grid grid-cols-3 gap-4 sm:grid-cols-7">
                    {STATUS_ORDER.map((s) => (
                      <div key={s} className="flex flex-col-reverse gap-0.5" title={STATUS_HELP[s]}>
                        <dt className="text-[13px] text-graphite">{STATUS_WORDS[s]}</dt>
                        <dd className="font-serif text-[32px] leading-none">{n(s)}</dd>
                      </div>
                    ))}
                  </dl>
                  {a.flags.length ? (
                    <div className="flex flex-col gap-2 border-t border-fog pt-4">
                      {a.flags.map((f) => (
                        <p key={f.id} className="flex items-start gap-2 text-[14px]">
                          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
                          <span>
                            <span className="font-medium">{FLAG_LABELS[f.kind]}:</span> {f.text}{" "}
                            {f.pages.map((p) => (
                              <button key={p} type="button" onClick={() => openPage(p)} className="underline">
                                p. {p}
                              </button>
                            ))}
                          </span>
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-col gap-5 rounded-[16px] border border-fog bg-paper p-6 md:p-8">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[20px] font-medium">Every result</h2>
                    <span className="text-[13px] text-graphite">Click a page number to see the row it came from.</span>
                  </div>
                  {groups.map((g) => (
                    <div key={g} className="flex flex-col gap-2">
                      <h3 className="text-[13px] font-medium tracking-[0.04em] text-graphite uppercase">{info.groups[g] ?? info.groups.other}</h3>
                      {results
                        .filter((r) => r.group === g)
                        .map((r) => (
                          <ResultRow
                            key={`${r.id}-${r.override?.at ?? ""}`}
                            r={r}
                            active={selected === r.id}
                            onPick={() => pick(r.id)}
                            readOnly={readOnly}
                            busy={busy}
                            drafting={rep.letterStep.status === "running"}
                            isCalled={called(rep, r)}
                            onOverride={(b) => override(r.id, b)}
                          />
                        ))}
                    </div>
                  ))}
                  {!results.length ? <p className="text-[14px] text-graphite">No result was found on the current report&apos;s pages.</p> : null}
                </div>

                <div className="flex flex-col gap-5 rounded-[16px] border border-fog bg-paper p-6 md:p-8">
                  <div role="tablist" aria-label="View" className="flex w-fit flex-wrap gap-1 rounded-[24px] border border-fog p-1">
                    {tabs.map(([t, label]) => (
                      <button
                        key={t}
                        type="button"
                        role="tab"
                        aria-selected={tab === t}
                        onClick={() => setTab(t)}
                        className={`rounded-full px-4 py-1.5 text-[14px] ${tab === t ? "bg-ink font-medium text-paper" : "hover:bg-cream"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {tab === "letter" ? (
                    <LetterPanel report={rep} info={info} clinic={clinic} blocked={blocked} readOnly={readOnly} busy={busy || running} onDraft={draft} onEdit={editLine} onNote={saveNote} />
                  ) : tab === "team" ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-[14px] text-graphite">
                        One line per result for the chart or a handoff. M1 wrote them from plain code&apos;s facts only; plain code checked every number. A line marked &quot;plain code&quot; failed a
                        check, or a person changed the status.
                      </p>
                      <ul className="flex flex-col gap-2">
                        {a.team.map((l) => {
                          const r = byId.get(l.about);
                          return (
                            <li key={l.about} className="flex items-start gap-2 text-[14px]">
                              <button type="button" onClick={() => pick(l.about)} className="mt-0.5 shrink-0 rounded-[30px] border border-fog px-2 py-0.5 font-mono text-[11px] hover:border-ink">
                                {l.about}
                              </button>
                              <span className="flex-1">{l.text}</span>
                              {r ? <Badge tone={tone(effective(r))}>{STATUS_WORDS[effective(r)]}</Badge> : null}
                              {l.fallback ? <Badge tone="outline">plain code</Badge> : null}
                            </li>
                          );
                        })}
                      </ul>
                      <div>
                        <CopyButton text={a.team.map((l) => l.text).join("\n")} label="Copy the lines" />
                      </div>
                      <Checks checks={a.teamChecks} />
                    </div>
                  ) : (
                    <PageList pages={rep.pages} onPage={openPage} />
                  )}
                </div>

                <UnusedLines report={rep} readOnly={readOnly} busy={busy || running} onPage={openPage} onTick={tickLines} />

                <div className="flex flex-col gap-3 rounded-[16px] border border-ink bg-paper p-6 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-[18px] font-medium">{rep.approved ? `Approved by ${rep.approved.by}` : "Approve the statuses and the letter"}</h2>
                    {rep.approved ? (
                      <p className="text-[14px] text-graphite">
                        <LocalTime iso={rep.approved.at} />. Nothing was sent: print the letter, copy it, or export FHIR. Any change clears the approval.
                      </p>
                    ) : blockers.length ? (
                      <ul className="list-disc pl-5 text-[14px] text-graphite">
                        {blockers.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[14px] text-graphite">Every result has a status a person can stand behind, and the letter is drafted. Approving sends nothing.</p>
                    )}
                  </div>
                  {readOnly || rep.approved ? null : (
                    <Button onClick={approve} disabled={busy || running || blockers.length > 0}>
                      <PenLine aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                      Approve
                    </Button>
                  )}
                </div>
                {left ? <p className="-mt-3 text-[13px] text-graphite">Tip: results that need a look have a &quot;Decide&quot; button. Pick the status you stand behind and say why.</p> : null}
              </div>

              <PagePane report={rep} page={page} setPage={openPage} result={selected ? byId.get(selected) : undefined} onClear={() => setSelected(null)} />
            </div>
          ) : null}

          <ApiCallsPanel calls={rep.calls} />
          {calls.length ? (
            <p className="text-[14px] text-graphite">
              {count(calls.filter((c) => c.path.includes("text-to-json")).length, "Text to JSON request")} · {count(calls.filter((c) => c.path.includes("chat")).length, "M1 call")}
              {tokens ? ` · ${tokens.toLocaleString()} M1 tokens` : ""} · about ${spent.toFixed(3)} at list prices
            </p>
          ) : null}
          {demo && !rep.sample ? <p className="text-[14px] text-graphite">Demo mode only replays the sample reports. Add your Sully keys to read your own.</p> : null}
        </div>
      </section>
    </div>
  );
}

// ---------- Call the patient first ----------

function CallBox({
  report,
  results,
  readOnly,
  busy,
  onRecord,
  onPick,
}: {
  report: Report;
  results: LabResult[];
  readOnly: boolean;
  busy: boolean;
  onRecord: (note: string) => Promise<void>;
  onPick: (id: string) => void;
}) {
  const [note, setNote] = useState("");
  // Each Critical result needs a call that covers it: one that turns Critical after a call needs a new call.
  const open = results.filter((r) => !called(report, r));
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-[16px] bg-ink p-6 text-paper md:p-8">
      <h2 className="flex items-center gap-2 text-[22px] font-medium">
        <Phone aria-hidden className="h-5 w-5" strokeWidth={1.5} />
        {open.length ? "Call the patient first" : "Critical result: call recorded"}
      </h2>
      <ul className="flex flex-col gap-1 text-[15px]">
        {results.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r.id)} className="underline underline-offset-4">
              {r.test} {[r.value, r.unit].filter(Boolean).join(" ")}
            </button>{" "}
            <span className="opacity-80">
              (printed range {r.range ?? "none"}
              {r.flag ? `, lab flag ${r.flag}` : ""}). {r.why}
            </span>{" "}
            <span className="text-[13px] font-medium">{called(report, r) ? "Call recorded." : "No call recorded for this result."}</span>
          </li>
        ))}
      </ul>
      {[...(report.earlierCalls ?? []), ...(report.call ? [report.call] : [])].map((c) => (
        <p key={c.at} className="text-[14px] opacity-90">
          {c.by}, <LocalTime iso={c.at} />: {c.note}
        </p>
      ))}
      {open.length ? (
        <>
          <p className="text-[14px] opacity-90">
            No letter is drafted while a critical result has no recorded call. Call the patient, then record the call here. The app places no call and sends nothing.
          </p>
          {readOnly ? null : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onRecord(note).catch(() => undefined);
              }}
              className="flex flex-col gap-2"
            >
              <label htmlFor="call-note" className="text-[14px] font-medium">
                Who called, who answered, what was agreed
              </label>
              <Textarea id="call-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="text-ink" />
              <div>
                <Button type="submit" variant="secondary" disabled={busy || note.trim().length < 3}>
                  <Phone aria-hidden className="h-4 w-4" strokeWidth={1.5} />
                  Record the call
                </Button>
              </div>
            </form>
          )}
        </>
      ) : null}
    </div>
  );
}

// ---------- One result ----------

const CHOICES: ResultStatus[] = ["normal", "high", "low", "abnormal", "not_ready", "critical"];

function ResultRow({
  r,
  active,
  onPick,
  readOnly,
  busy,
  drafting,
  isCalled,
  onOverride,
}: {
  r: LabResult;
  active: boolean;
  onPick: () => void;
  readOnly: boolean;
  busy: boolean;
  /** The letter is being drafted from these statuses: they cannot change meanwhile. */
  drafting: boolean;
  /** A recorded call covers this result. */
  isCalled: boolean;
  onOverride: (b: { status: ResultStatus; reason: string } | { clear: true }) => Promise<void>;
}) {
  const st = effective(r);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<ResultStatus | "">(r.override?.status ?? "");
  const [reason, setReason] = useState(r.override?.reason ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (b: { status: ResultStatus; reason: string } | { clear: true }) => {
    setProblem(null);
    try {
      await onOverride(b);
      setOpen(false);
    } catch (err) {
      setProblem(asAppError(err).message);
    }
  };
  const needs = r.status === "look" && !r.override;
  const lowering = r.status === "critical" && choice !== "" && choice !== "critical";
  const minReason = lowering && r.criticalBy !== "words" && !isCalled ? STRONG_REASON : 3;
  return (
    <article
      id={r.id}
      aria-label={r.test}
      className={`flex scroll-mt-6 flex-col gap-2 rounded-[12px] border p-3 ${active ? "border-ink bg-cream/60" : needs || st === "critical" ? "border-ink" : "border-fog"}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="min-w-[9rem] text-[15px] font-medium">{r.test}</span>
        <span className="font-mono text-[14px]">{[r.value, r.unit].filter(Boolean).join(" ") || "no value"}</span>
        <span className="text-[13px] text-graphite">range {r.range ?? "none printed"}</span>
        {r.flag ? <span className="text-[13px] text-graphite">flag {r.flag}</span> : null}
        {r.trend ? (
          <span className="text-[13px] text-graphite">
            {TREND_WORDS[r.trend.direction]} from {r.trend.earlier}
            {r.trend.earlierDate ? ` on ${formatDay(r.trend.earlierDate)}` : ""}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5">
          {r.override ? <Badge tone="outline">changed</Badge> : null}
          <Badge tone={tone(st)}>{STATUS_WORDS[st]}</Badge>
          <button
            type="button"
            onClick={onPick}
            title="Show the row on the page"
            className={`rounded-[30px] border px-2 py-0.5 font-mono text-[11px] ${active ? "border-ink bg-sky/50" : "border-fog bg-paper hover:border-ink"}`}
          >
            p. {r.page}
          </button>
        </span>
      </div>
      <p className="text-[13px] text-graphite">{r.why}</p>
      {r.override ? (
        <p className="text-[13px]">
          {r.override.by} changed it from {STATUS_WORDS[r.status]} to {STATUS_WORDS[r.override.status]}: {r.override.reason}
        </p>
      ) : null}
      {readOnly ? null : open ? (
        <div className="flex flex-col gap-2 rounded-[8px] bg-cream p-3">
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Status" value={choice} onChange={(e) => setChoice(e.target.value as ResultStatus)} className="w-auto py-1.5 text-[14px]">
              <option value="">Pick a status</option>
              {CHOICES.map((c) => (
                // In range is not offered for a value outside the printed range.
                <option key={c} value={c} disabled={Boolean(inRangeRefusal(r, c))}>
                  {STATUS_WORDS[c]}
                  {inRangeRefusal(r, c) ? " (outside the printed range)" : ""}
                </option>
              ))}
            </Select>
            <input
              aria-label="Reason"
              placeholder="Why (kept with the result)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-w-0 flex-1 rounded-[4px] border border-fog px-3 py-1.5 text-[14px] focus:border-ink focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || drafting || !choice || reason.trim().length < minReason} onClick={() => save({ status: choice as ResultStatus, reason })}>
              <Check aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Save
            </Button>
            {r.override ? (
              <Button size="sm" variant="secondary" disabled={busy || drafting} onClick={() => save({ clear: true })}>
                Undo the change
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          {r.status === "critical" ? (
            <p className="text-[12px] text-graphite">
              {r.criticalBy === "words"
                ? "Critical only from words or a code on the page. You can change it with a reason; the change is kept in the audit log."
                : isCalled
                  ? "The recorded call covers this result. You can change it with a reason; the change is kept in the audit log."
                  : `Critical by ${r.criticalBy === "limit" ? "a limit" : "the lab's flag"}. It needs a recorded call that covers it (record it above), or a full reason (at least ${STRONG_REASON} characters). The change is kept in the audit log.`}
            </p>
          ) : null}
          {drafting ? <p className="text-[12px] text-graphite">The letter is being drafted from these statuses. Wait until it is done.</p> : null}
          {problem ? <p className="text-[13px]">{problem}</p> : null}
        </div>
      ) : (
        <div>
          <Button size="sm" variant={needs ? "primary" : "ghost"} onClick={() => setOpen(true)} disabled={busy || drafting} className={needs ? "" : "-ml-2 text-graphite"}>
            {needs ? "Decide" : "Change status"}
          </Button>
        </div>
      )}
    </article>
  );
}

// ---------- The letter ----------

function LetterPanel({
  report,
  info,
  clinic,
  blocked,
  readOnly,
  busy,
  onDraft,
  onEdit,
  onNote,
}: {
  report: Report;
  info: TestNames;
  clinic: { name: string; phone?: string };
  blocked: boolean;
  readOnly: boolean;
  busy: boolean;
  onDraft: () => void;
  onEdit: (group: string, text: string) => Promise<void>;
  onNote: (note: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [note, setNote] = useState(report.personalNote ?? "");
  const letter = report.letter;
  if (blocked)
    return (
      <div className="flex flex-col gap-2 rounded-[12px] bg-cream p-4 text-[15px]">
        <p className="font-medium">No letter yet: a result is critical.</p>
        <p className="text-graphite">Each critical result needs a recorded call that covers it. Call the patient, then record the call above. Then the letter can be drafted.</p>
      </div>
    );
  if (!letter)
    return (
      <div className="flex flex-col items-start gap-3 rounded-[12px] bg-cream p-4 text-[15px]">
        <p>{report.letterStep.status === "running" ? "Writing the letter..." : "The letter is not drafted yet."}</p>
        {readOnly ? null : (
          <Button onClick={onDraft} disabled={busy}>
            <Play aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            Draft the letter
          </Button>
        )}
        <span className="text-[12px] text-graphite">{report.demo ? "Demo mode: nothing is sent." : "One M1 call, about $0.01."}</span>
      </div>
    );
  const doc = letterDoc({
    patient: report.patient.name,
    collected: report.analysis?.collected ?? null,
    results: current(report),
    lines: letter.lines,
    personalNote: report.personalNote,
    clinic,
    provider: report.provider,
    info,
    call: report.call,
    approved: report.approved,
  });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[14px] text-graphite">
        A draft to print or copy. This app sends nothing. M1 wrote one line per group from plain code&apos;s facts; plain code checked every line and replaced any that failed. The table, the test
        notes and the closing are fixed text. You can rewrite any line.
      </p>
      <div className="flex flex-col gap-4 rounded-[12px] bg-cream p-5 text-[15px] leading-relaxed">
        <p>{doc.greeting}</p>
        <p>{doc.intro}</p>
        {doc.sections.map((s) => {
          const line = letter.lines.find((l) => l.about === s.group);
          return (
            <div key={s.group} className="flex flex-col gap-1">
              <h4 className="flex flex-wrap items-center gap-2 font-medium">
                {s.title}
                {line?.edited ? <Badge tone="outline">edited by {line.edited.by}</Badge> : line?.fallback ? <Badge tone="outline">plain code</Badge> : null}
              </h4>
              {editing === s.group ? (
                <div className="flex flex-col gap-2">
                  <Textarea aria-label={`Line for ${s.title}`} rows={3} value={draftText} onChange={(e) => setDraftText(e.target.value)} />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={busy || !draftText.trim()}
                      onClick={() =>
                        void onEdit(s.group, draftText).then(
                          () => setEditing(null),
                          () => undefined,
                        )
                      }
                    >
                      Save
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <p>
                  {s.text}{" "}
                  {readOnly ? null : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(s.group);
                        setDraftText(s.text);
                      }}
                      className="text-[13px] text-graphite underline"
                    >
                      Edit
                    </button>
                  )}
                </p>
              )}
            </div>
          );
        })}
        {/* On a phone each result is a small card, so "What it means" is never cut off. */}
        <ul className="flex flex-col gap-2 text-[14px] sm:hidden">
          {doc.table.map((t) => (
            <li key={t.id} className="flex flex-col gap-0.5 border-t border-fog pt-2">
              <span className="font-medium">{t.test}</span>
              <span>
                <span className="text-graphite">Your result: </span>
                {t.result}
              </span>
              <span>
                <span className="text-graphite">Range on your report: </span>
                {t.range}
              </span>
              <span>
                <span className="text-graphite">What it means: </span>
                {t.means}
              </span>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-[14px]">
            <thead className="text-graphite">
              <tr>
                <th className="py-1 pr-3 font-normal">Test</th>
                <th className="py-1 pr-3 font-normal">Your result</th>
                <th className="py-1 pr-3 font-normal">Range on your report</th>
                <th className="py-1 font-normal">What it means</th>
              </tr>
            </thead>
            <tbody>
              {doc.table.map((t) => (
                <tr key={t.id} className="border-t border-fog">
                  <td className="py-1 pr-3">{t.test}</td>
                  <td className="py-1 pr-3">{t.result}</td>
                  <td className="py-1 pr-3">{t.range}</td>
                  <td className="py-1">{t.means}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {doc.personalNote ? <p className="whitespace-pre-wrap">{doc.personalNote}</p> : null}
        <div className="flex flex-col gap-1">
          <h4 className="font-medium">What these tests measure</h4>
          <ul className="flex flex-col gap-1 text-[14px]">
            {doc.measures.map((m) => (
              <li key={m.name}>
                <span className="font-medium">{m.name}:</span> {m.text}{" "}
                <a href={m.link} target="_blank" rel="noreferrer" className="underline">
                  MedlinePlus
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p>{doc.closing}</p>
        <p className="whitespace-pre-line">{doc.signOff.join("\n")}</p>
        <p className="text-[12px] text-graphite">{doc.source}</p>
      </div>
      {readOnly ? null : (
        <div className="flex flex-col gap-2">
          <label htmlFor="personal-note" className="text-[14px] font-medium">
            Your own note to the patient (optional)
          </label>
          <Textarea id="personal-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={busy || note === (report.personalNote ?? "")} onClick={() => void onNote(note).catch(() => undefined)}>
              Save the note
            </Button>
            <CopyButton text={letterText(doc)} label="Copy the letter" />
            <Link href={`/print/${report.id}`} target="_blank" className={buttonClass("secondary", "sm")}>
              <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Print
            </Link>
            <Button size="sm" variant="secondary" disabled={busy} onClick={onDraft}>
              <RotateCcw aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Draft again
            </Button>
          </div>
        </div>
      )}
      <p className="text-[13px] text-graphite">Reading level: grade {letter.grade} (Flesch-Kincaid, worked out in plain code; test names count as one short word).</p>
      <Checks checks={letter.checks} />
      {letter.dropped.length ? (
        <details className="text-[12px] text-graphite">
          <summary className="cursor-pointer">Lines M1 wrote that the checks replaced: {letter.dropped.length}</summary>
          {letter.dropped.map((d, i) => (
            <p key={i} className="mt-1">
              &quot;{d.text}&quot; {d.why}
            </p>
          ))}
        </details>
      ) : null}
    </div>
  );
}

function Checks({ checks }: { checks: CheckResult[] }) {
  if (!checks.length) return null;
  return (
    <ul className="grid gap-1 text-[13px] md:grid-cols-2">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-1.5">
          {c.pass ? <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} /> : <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />}
          <span>
            <span className="font-medium">{c.label}:</span> {c.detail}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------- Lines the app did not use ----------

function UnusedLines({ report, readOnly, busy, onPage, onTick }: { report: Report; readOnly: boolean; busy: boolean; onPage: (n: number) => void; onTick: (p: UnusedPage, read: boolean) => void }) {
  const unused = report.analysis?.unused;
  // Pages left out whole that are not listed below (duplicates and blank pages): a page left out as another patient's is
  // listed with all its lines and needs its own tick.
  const left = report.pages.filter((p) => p.status !== "ok" && !report.analysis?.unused?.some((u) => u.page === p.n));
  if (!unused) return null;
  const total = unused.reduce((t, p) => t + p.lines.length, 0);
  return (
    <div id="unused-lines" className="flex flex-col gap-4 rounded-[16px] border border-ink bg-paper p-6 md:p-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-[20px] font-medium">Lines the app did not use</h2>
        <p className="text-[14px] text-graphite">
          Every line on the pages that is not a result row, word for word: headers, footers, notes, comments, and anything the rules skipped. No text rule catches everything, so read each page&apos;s
          lines and tick it before you approve. A page the app left out whole is shown in full: look at it and tick it too. {count(total, "line")} on{" "}
          {count(unused.filter((p) => p.lines.length).length, "page")}.
        </p>
      </div>
      {unused.map((p) => {
        const tick = report.linesRead?.[String(p.page)];
        const ok = Boolean(tick && tick.key === linesKey(p));
        return (
          <section key={p.page} aria-label={`Page ${p.page}: lines the app did not use`} className="flex flex-col gap-2 border-t border-fog pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => onPage(p.page)} className="w-fit rounded-[30px] border border-fog px-2 py-0.5 font-mono text-[11px] hover:border-ink">
                  p. {p.page}
                </button>
                {p.leftOut ? <span className="text-[13px]">Left out: {p.leftOut}</span> : null}
              </span>
              {p.lines.length ? (
                <label className={`flex items-center gap-2 text-[14px] ${readOnly ? "text-graphite" : ""}`}>
                  <input type="checkbox" checked={ok} disabled={readOnly || busy} onChange={(e) => onTick(p, e.target.checked)} className="h-4 w-4 accent-ink" />
                  {p.leftOut ? "I looked at this page" : "I read these lines"}
                  {ok && tick ? (
                    <span className="text-[12px] text-graphite">
                      ({tick.by}, <LocalTime iso={tick.at} />)
                    </span>
                  ) : null}
                </label>
              ) : (
                <span className="text-[13px] text-graphite">Every line on this page is a result row.</span>
              )}
            </div>
            {p.lines.length ? (
              <ol className="flex flex-col rounded-[8px] border border-fog bg-cream/40 py-2 font-mono text-[12px] leading-[1.6]">
                {p.lines.map((l) => (
                  <li key={l.n} className="flex gap-3 px-3">
                    <span aria-hidden className="w-8 shrink-0 text-right text-graphite select-none">
                      {l.n}
                    </span>
                    <span className="break-words whitespace-pre-wrap">{l.text}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>
        );
      })}
      {left.length ? (
        <p className="border-t border-fog pt-4 text-[13px] text-graphite">
          Left out whole, so nothing on them is used:{" "}
          {left.map((p, i) => (
            <Fragment key={p.n}>
              {i ? ", " : ""}
              <button type="button" onClick={() => onPage(p.n)} className="underline">
                p. {p.n}
              </button>
            </Fragment>
          ))}
          . Their reason is in the page list.
        </p>
      ) : null}
    </div>
  );
}

function PageList({ pages, onPage }: { pages: Page[]; onPage: (n: number) => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {pages.map((p) => (
        <li key={p.n} className="flex flex-wrap items-center gap-2 text-[14px]">
          <button type="button" onClick={() => onPage(p.n)} className="rounded-[30px] border border-fog px-2 py-0.5 font-mono text-[11px] hover:border-ink">
            p. {p.n}
          </button>
          <span>{p.header?.reportType ?? "Page"}</span>
          {p.header?.collected ? <span className="text-graphite">{formatDay(p.header.collected)}</span> : null}
          {p.role === "earlier" ? <Badge tone="outline">Earlier report</Badge> : null}
          {p.source === "ocr" ? <Badge tone="outline">OCR {p.confidence ?? "?"}%</Badge> : null}
          {p.status !== "ok" ? <Badge tone="sky">{p.status === "other_patient" ? "Left out: another patient" : p.status === "duplicate" ? `Repeat of page ${p.duplicateOf}` : "Blank"}</Badge> : null}
        </li>
      ))}
    </ul>
  );
}

// ---------- The page ----------

function PagePane({ report, page, setPage, result, onClear }: { report: Report; page: number; setPage: (n: number) => void; result?: LabResult; onClear: () => void }) {
  const p: Page | undefined = report.pages.find((x) => x.n === page) ?? report.pages[0];
  const [showImage, setShowImage] = useState(false);
  const markRef = useRef<HTMLElement>(null);
  const at = p && result && result.page === p.n ? (findQuote(p.text, result.row ?? result.quote) ?? findQuote(p.text, result.quote)) : null;
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [result?.id, page]);
  if (!p) return null;
  const total = report.pages.length;
  let body: ReactNode = p.text || "(no text)";
  if (at)
    body = (
      <Fragment>
        {p.text.slice(0, at.start)}
        <mark ref={markRef} className="rounded-[4px] bg-sky/60 px-0.5 text-ink">
          {p.text.slice(at.start, at.end)}
        </mark>
        {p.text.slice(at.end)}
      </Fragment>
    );
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-[16px] border border-fog bg-paper p-6 md:p-8 lg:sticky lg:top-6 lg:max-h-[calc(100vh-48px)] lg:overflow-hidden">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full min-w-0 items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPage(Math.max(1, p.n - 1))} disabled={p.n <= 1} aria-label="Previous page">
            <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          </Button>
          <Select aria-label="Page" value={p.n} onChange={(e) => setPage(Number(e.target.value))} className="min-w-0 flex-1 py-1.5 text-[14px]">
            {report.pages.map((x) => (
              <option key={x.n} value={x.n}>
                Page {x.n} of {total}
                {x.header?.reportType ? ` · ${x.header.reportType}` : ""}
                {x.role === "earlier" ? " (earlier)" : ""}
                {x.status !== "ok" ? ` (${x.status === "other_patient" ? "left out" : x.status})` : ""}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" onClick={() => setPage(Math.min(total, p.n + 1))} disabled={p.n >= total} aria-label="Next page">
            <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
        {p.image ? (
          <Button size="sm" variant="secondary" onClick={() => setShowImage(!showImage)}>
            <ImageIcon aria-hidden className="h-4 w-4" strokeWidth={1.5} />
            {showImage ? "Show text" : "Show scan"}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {p.header?.collected ? <Badge tone="outline">Collected {formatDay(p.header.collected)}</Badge> : null}
        {p.role === "earlier" ? <Badge tone="outline">Earlier report</Badge> : null}
        <Badge tone="outline">{p.source === "ocr" ? `Read by OCR · ${p.confidence ?? "?"}% confidence` : "Text"}</Badge>
        {p.status !== "ok" ? <Badge tone="sky">{p.status === "other_patient" ? "Left out: another patient" : p.status === "duplicate" ? `Repeat of page ${p.duplicateOf}` : "Blank"}</Badge> : null}
      </div>
      {p.note ? <p className="rounded-[16px] border border-ink p-3 text-[14px]">{p.note}</p> : null}
      {result ? (
        <div className="flex items-start gap-2 rounded-[16px] bg-cream p-3 text-[14px]">
          <span className="flex-1">
            <span className="font-mono font-semibold">{result.id}</span> {result.test} {[result.value, result.unit].filter(Boolean).join(" ")}.{" "}
            {result.page !== p.n ? `On page ${result.page}.` : at ? "Highlighted below." : result.quote ? `Not found word for word on this page: "${result.quote}"` : "No quote."}
          </span>
          <button type="button" onClick={onClear} aria-label="Clear highlight" className="rounded-full p-1 hover:bg-paper">
            <X aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      ) : (
        <p className="text-[14px] text-graphite">Click a page number next to a result to see its row.</p>
      )}
      {showImage && p.image ? (
        <a href={`/api/reports/${report.id}/pages/${p.n}`} target="_blank" rel="noreferrer" title="Open the scan full size" className="block min-h-0 overflow-y-auto rounded-[4px] border border-fog">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/reports/${report.id}/pages/${p.n}`} alt={`Scan of page ${p.n}`} className="block w-full" />
        </a>
      ) : (
        <pre className={`min-h-0 overflow-x-auto overflow-y-auto font-mono text-[12px] leading-relaxed whitespace-pre ${p.status === "other_patient" ? "opacity-50" : ""}`}>{body}</pre>
      )}
    </div>
  );
}
