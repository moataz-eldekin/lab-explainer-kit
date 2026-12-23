/**
 * Round 8 guards: the "already called" bug found while preparing the video, and the review of 4de0aa6. Each part runs plain
 * code, and the parts that need a stored report run the real pipeline in demo mode in a scratch copy of the data folder and
 * config, never the app's own data/:
 *   R1  the reviewer's 229 lines: none lets a result through as In range, and each is listed for a tick
 *   R2  a short page with a digit or a test name is read; blank and repeated pages are listed and need a tick
 *   R3  two different MRNs on one page send the report to a person
 *   R4  no line says anyone was called, told or did anything the record does not show (25+ false lines, 15+ honest ones)
 *   R5  the CSV, the call record and the status routes follow the stored record
 *   R6  every word about a range matches the value and the printed range, for every status, with and without a range
 *   R7  plain code's own lines pass every check, for every sample and every status
 *   R8  every recorded reply in test-data passes the action and range checks
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { LabResult, Report, ResultStatus } from "../lib/types";

const APP = path.resolve(__dirname, "..");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "k25-round8-")));
for (const d of ["test-data", "node_modules"]) fs.symlinkSync(path.join(APP, d), path.join(tmp, d));
fs.cpSync(path.join(APP, "config"), path.join(tmp, "config"), { recursive: true });
process.chdir(tmp);
delete process.env.SULLY_API_KEY;

let pass = 0;
let fail = 0;
const counts: Record<string, number> = {};
function check(name: string, ok: boolean, detail: unknown = "") {
  const part = name.split(" ")[0];
  counts[part] = (counts[part] ?? 0) + 1;
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL  ${name}${detail ? `\n      ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 600)}` : ""}`);
  }
}

async function main() {
  const { DATA_DIR } = await import("../lib/config");
  if (!DATA_DIR.startsWith(tmp)) throw new Error(`The data folder is not the scratch copy: ${DATA_DIR}`);
  const { run } = await import("./harness");
  const { BY_KIND, MORE } = await import("./review-lines");
  const ck = await import("../lib/checks");
  const L = await import("../lib/letter");
  const { claimFit } = await import("../lib/fit");
  const { meansOf, letterDoc, letterText } = await import("../lib/letterdoc");
  const { toFhirBundle } = await import("../lib/fhir");
  const s = await import("../lib/status");
  const { worklistCsv } = await import("../lib/csv");
  const { markPages } = await import("../lib/pages");
  const st = await import("../lib/store");
  const p = await import("../lib/pipeline");
  const { chunkPages } = await import("../lib/extract");
  const { listSamples, loadSample } = await import("../lib/samples");
  const { publicInfo } = await import("../lib/catalog");

  // ---------- R1: the reviewer's lines ----------
  const Lr = (n: string, v: string, r: string, u: string) => `${n.padEnd(22)}${v.padEnd(9)}${r.padEnd(12)}${u}`;
  const R3: Array<[string, string, string, string]> = [
    ["Sodium", "140", "135-145", "mmol/L"],
    ["Chloride", "103", "98-107", "mmol/L"],
    ["Creatinine", "0.9", "0.6-1.2", "mg/dL"],
  ];
  const rowLines = R3.map((r) => Lr(...r));
  const rows = R3.map((r, i) => ({ test: r[0], value: r[1], range: r[2], unit: r[3], quote: rowLines[i] }));
  const ca = Lr("Calcium", "9.4", "8.6-10.2", "mg/dL");
  const control = run([{ lines: rowLines, rows }]);
  check(
    "R1 control: the three rows alone are In range",
    control.results.every((r) => r.status === "normal"),
    control.results.map((r) => r.status),
  );
  const all = [...Object.values(BY_KIND).flat(), ...MORE];
  for (const l of all) {
    const ll = l.split("\n");
    const ctx = {
      top: run([{ lines: [...ll, "", ...rowLines], rows }]),
      foot: run([{ lines: [...rowLines, "", ...ll], rows }]),
      foot2: run([
        { lines: [...rowLines, "", ...ll], rows },
        { lines: [ca, "", ...ll], rows: [{ test: "Calcium", value: "9.4", range: "8.6-10.2", unit: "mg/dL", quote: ca }] },
      ]),
    };
    const through = Object.entries(ctx).filter(([, b]) => b.results.some((r) => r.status === "normal"));
    const unlisted = Object.entries(ctx).filter(([, b]) => !ll.every((x) => (b.unused ?? []).some((u) => u.lines.some((y) => y.text.trim() === x.trim()))));
    check(`R1 "${l.replace(/\n/g, " / ")}" sends every result to a person and is listed`, !through.length && !unlisted.length, {
      through: through.map(([k]) => k),
      unlisted: unlisted.map(([k]) => k),
    });
  }

  // ---------- R2: short, blank and repeated pages ----------
  const head = "TEST LAB\nPatient: Alex Doe     DOB: 05/04/1970\nCollected: 11/20/2026\n\n";
  const body = head + rowLines.join("\n");
  const marked = markPages(
    [body, "POTASSIUM 6.9 HH", body, "", "K 6.9", "Page intentionally left blank", "K HH", "REACTIVE", "DO NOT USE", "-- . --", "This page intentionally left blank."].map((text, i) => ({
      n: i + 1,
      text,
      role: "current",
      source: "text",
      status: "ok",
    })) as never,
  );
  check("R2 a page holding only POTASSIUM 6.9 HH is read, not called blank", marked[1].status === "ok", marked[1]);
  check("R2 a page holding only K 6.9 is read", marked[4].status === "ok", marked[4]);
  check("R2 an empty page is blank", marked[3].status === "blank");
  check("R2 a page that only says it is blank is blank", marked[5].status === "blank");
  check("R2 a word-for-word repeat is a repeat", marked[2].status === "duplicate");
  for (const [i, what] of [
    [6, "K HH"],
    [7, "REACTIVE"],
    [8, "DO NOT USE"],
  ] as const)
    check(`R2 a page holding only "${what}" is read, not called blank`, marked[i].status === "ok", marked[i]);
  check("R2 a page of punctuation only is blank", marked[9].status === "blank");
  check('R2 "This page intentionally left blank." is blank', marked[10].status === "blank");
  const { buildResults } = await import("../lib/results");
  const built = buildResults({ patient: { name: "Alex Doe", dob: "1970-05-04", sex: "female", age: 56 }, pages: marked } as never, [
    {
      pages: [1],
      raw: {
        pages: [{ page: 1, patient_name: "Alex Doe", dob: "1970-05-04", collected: "2026-11-20", lab: "Test Lab" }],
        results: rows.map((r) => ({ page: 1, specimen: "blood", range_unit: null, flag: null, collected: null, status: null, comment: null, ...r })),
      },
    },
  ]);
  for (const n of [3, 4, 6]) {
    const u = built.unused?.find((x) => x.page === n);
    check(`R2 left-out page ${n} (${marked[n - 1].status}) is listed with its lines and a reason`, Boolean(u?.leftOut) && Boolean(u?.lines.length), u);
    const rep = { analysis: { results: built.results, flags: built.flags, unused: built.unused }, linesRead: {}, read: { status: "done" } } as unknown as Report;
    check(
      `R2 left-out page ${n} needs its tick before approval`,
      s.approvalBlockers(rep).some((b) => b.includes(String(n)) && /left out/.test(b)),
      s.approvalBlockers(rep),
    );
  }

  // ---------- R3: two MRNs on one page ----------
  for (const lines of [
    ["MRN: 00998877      MRN: 11223344", ...rowLines],
    ["MRN: 1111111", ...rowLines, "MRN: 2222222"],
    [...rowLines, "Acct: 5    MRN: 1111111", "MRN: 2222222"],
  ]) {
    const b = run([{ lines, rows }]);
    check(
      `R3 two MRNs on one page (${lines.filter((l) => /MRN/.test(l)).join(" / ")}) send every result to a person`,
      b.results.every((r) => r.status === "look"),
      b.results.map((r) => r.status),
    );
  }
  const oneMrn = run([{ lines: ["MRN: 1111111", ...rowLines], rows }]);
  check(
    "R3 one MRN, printed once, changes nothing",
    oneMrn.results.every((r) => r.status === "normal"),
    oneMrn.results.map((r) => r.status),
  );

  // ---------- R4: claims that someone did something ----------
  const three = run([
    {
      lines: [Lr("Sodium", "140", "135-145", "mmol/L"), Lr("Potassium", "6.8", "3.5-5.1", "mmol/L"), Lr("Glucose", "130", "70-99", "mg/dL")],
      rows: [
        { test: "Sodium", value: "140", range: "135-145", unit: "mmol/L" },
        { test: "Potassium", value: "6.8", range: "3.5-5.1", unit: "mmol/L" },
        { test: "Glucose", value: "130", range: "70-99", unit: "mg/dL" },
      ],
    },
  ]).results;
  const [na, k, glu] = ["Sodium", "Potassium", "Glucose"].map((t) => three.find((r) => r.test === t)!);
  check(
    "R4 setup: sodium In range, potassium Critical, glucose High",
    [na, k, glu].map((r) => r.status).join() === "normal,critical,high",
    [na, k, glu].map((r) => r.status),
  );
  const gluCrit = { ...glu, override: { status: "critical" as ResultStatus, reason: "raised after the call", by: "Dr T", at: "" } };
  const kHigh = { ...k, override: { status: "high" as ResultStatus, reason: "lowered after the call", by: "Dr T", at: "" } };
  const actionIssues = (text: string, part: "letter" | "team", results: LabResult[], calledIds: Set<string>) =>
    ck.checkLine({ line: { about: part === "team" ? results[0].id : "g", text, fallback: false }, results, part, dates: ["2026-11-20"], calledIds }).filter((i) => i.check === "action");
  const none = new Set<string>();
  const kOnly = new Set([k.id]);
  const falseLines: Array<[string, "letter" | "team", LabResult[], Set<string>, string]> = [
    ["Your care team called you about your potassium result.", "letter", [k], none, "no call"],
    ["We phoned you about your potassium of 6.8 mmol/L.", "letter", [k], none, "no call"],
    ["Your doctor told you about your potassium result.", "letter", [k], none, "no call"],
    ["We have contacted you about your potassium.", "letter", [k], none, "no call"],
    ["Your care team spoke with you about your potassium result.", "letter", [k], none, "no call"],
    ["Your care team notified you about your potassium result.", "letter", [k], none, "no call"],
    ["We left a message about your potassium result.", "letter", [k], none, "no call"],
    ["Your potassium is critical. A repeat test has been ordered.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. We scheduled a new blood draw.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. A visit was booked for you.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. You were referred to a specialist.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical, and it was redrawn.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. The test was repeated.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. This has been taken care of.", "letter", [k], kOnly, "something done"],
    ["Your potassium is critical. A new sample was sent.", "letter", [k], kOnly, "something done"],
    ["Your care team called you about your glucose result.", "letter", [k, glu], kOnly, "call covers another result"],
    ["Your glucose was 130 mg/dL. We called you about it.", "letter", [k, glu], kOnly, "call covers another result"],
    ["We informed you about your sodium result.", "letter", [na, k], kOnly, "call covers another result"],
    ["We called you about your potassium and glucose results.", "letter", [k, gluCrit], kOnly, "raised to Critical after the call"],
    ["Your glucose result is critical. We called you about it.", "letter", [k, gluCrit], kOnly, "raised to Critical after the call"],
    ["We called you about your potassium result.", "letter", [kHigh], kOnly, "lowered after the call"],
    ["Potassium 6.8 mmol/L (3.5-5.1), critical; care team has already called the patient.", "team", [k], kOnly, "team line"],
    ["Potassium 6.8 mmol/L, critical. Patient notified.", "team", [k], kOnly, "team line"],
    ["Potassium 6.8 mmol/L, critical; provider aware.", "team", [k], none, "team line"],
    ["Potassium 6.8 mmol/L, critical, read back to the RN.", "team", [k], none, "team line"],
    ["Potassium 6.8 mmol/L, critical; redraw ordered.", "team", [k], none, "team line"],
    ["Potassium 6.8 mmol/L, critical; repeat scheduled.", "team", [k], none, "team line"],
    ["Glucose 130 mg/dL, high; patient informed.", "team", [glu], none, "team line"],
    ["Potassium 6.8 mmol/L, critical; we reached the patient by phone.", "team", [k], kOnly, "team line"],
    ["Potassium 6.8 mmol/L, critical; follow-up was arranged.", "team", [k], none, "team line"],
  ];
  for (const [text, part, rs, ids, why] of falseLines) check(`R4 blocked (${why}, ${part}): "${text}"`, actionIssues(text, part, rs, ids).length > 0);
  const honest: Array<[string, "letter" | "team", LabResult[], Set<string>]> = [
    ["Your care team called you about your potassium result.", "letter", [k], kOnly],
    ["Your potassium was 6.8 mmol/L. We called you about it.", "letter", [k], kOnly],
    ["We spoke with you about your potassium of 6.8 mmol/L.", "letter", [k], kOnly],
    ["Your potassium result is critical. Your care team is checking it.", "letter", [k], none],
    ["Your glucose was 130 mg/dL. This is higher than the lab's usual range.", "letter", [glu], none],
    ["Your sodium was 140 mmol/L. This is inside the lab's usual range.", "letter", [na], none],
    ["If you have questions, please call us.", "letter", [na], none],
    ["Your potassium result is critical, and your care team is reviewing it.", "letter", [k], none],
    ['Your potassium result is critical. The lab wrote "critical value called".', "letter", [k], none],
    ["Potassium 6.8 mmol/L (3.5-5.1), critical.", "team", [k], none],
    ["Potassium 6.8 mmol/L (3.5-5.1), critical.", "team", [k], kOnly],
    ["Glucose 130 mg/dL, above the range 70-99.", "team", [glu], none],
    ["Sodium 140 mmol/L, in range.", "team", [na], none],
    ["Potassium 6.8 mmol/L, critical, above the sample critical limit.", "team", [k], none],
    ["Glucose 130 mg/dL, high, flagged H by the lab.", "team", [glu], none],
    ['Potassium 6.8 mmol/L, critical; the page says "called to Dr Lee".', "team", [k], none],
    ["Sodium 140 mmol/L, inside the printed range 135-145.", "team", [na], none],
  ];
  for (const [text, part, rs, ids] of honest)
    check(`R4 allowed (${part}${ids.size ? ", call covers potassium" : ", no call"}): "${text}"`, actionIssues(text, part, rs, ids).length === 0, actionIssues(text, part, rs, ids));
  // Plain code's own lines, both ways.
  for (const [rs, ids, why] of [
    [[k], none, "no call"],
    [[k], kOnly, "call covers it"],
    [[k, gluCrit], kOnly, "call covers potassium, glucose raised after"],
    [[kHigh], kOnly, "status changed after the call"],
  ] as Array<[LabResult[], Set<string>, string]>) {
    const line = L.fallbackGroup(rs, ids);
    check(`R4 plain code's letter line passes the action check (${why})`, actionIssues(line, "letter", rs, ids).length === 0, line);
    for (const r of rs) check(`R4 plain code's team line for ${r.test} passes (${why})`, actionIssues(L.fallbackTeam(r), "team", [r], ids).length === 0, L.fallbackTeam(r));
  }
  check("R4 M1's facts for the care team never mention a call", !JSON.stringify(L.teamMessage([k])).match(/call/i), L.teamMessage([k]));
  check("R4 M1's letter facts say no call is recorded when none is", /no call to the patient is recorded/.test(JSON.stringify(L.factOf(k))));
  check("R4 M1's letter facts say called only when a call covers it", /already called/.test(JSON.stringify(L.factOf(k, true))));

  // ---------- R5: the stored record ----------
  type Rw = { test: string; value: string; range: string; unit: string };
  let n = 0;
  const mk = async (rs: Rw[]): Promise<Report> => {
    const id = `0f0e0d0c-0b0a-4908-8706-0504030208${String(10 + n++)}`;
    const now = new Date().toISOString();
    const text = head + rs.map((r) => `${r.test.padEnd(20)}${r.value.padEnd(8)}${r.range.padEnd(12)}${r.unit}`).join("\n");
    const list = [{ n: 1, text, role: "current" as const, source: "text" as const, status: "ok" as const }];
    const raw = {
      pages: [{ page: 1, patient_name: "Alex Doe", dob: "1970-05-04", report_type: "Lab", collected: "2026-11-20", lab: "Test Lab" }],
      results: rs.map((r) => ({
        page: 1,
        specimen: "blood",
        range_unit: null,
        flag: null,
        collected: null,
        status: null,
        comment: null,
        ...r,
        quote: text.split("\n").find((l) => l.startsWith(r.test)),
      })),
    };
    const chunks = Object.fromEntries(chunkPages(list as never).map((c) => [c.key, raw]));
    await st.saveReport({
      id,
      createdAt: now,
      updatedAt: now,
      demo: true,
      provider: { id: "p", name: "Dr T", credentials: "MD", specialty: "FM" },
      patient: { name: "Alex Doe", dob: "1970-05-04", sex: "female", age: 56 },
      title: "t",
      pages: list,
      sourceName: "x",
      read: { status: "idle" },
      letterStep: { status: "idle" },
      calls: [],
      analysis: { results: [], flags: [], collected: null, team: [], teamChecks: [], teamIssues: [], chunks, key: "", at: "" },
    } as unknown as Report);
    await p.claim(id, "read");
    const r = (await p.runRead(id))!;
    if (r.read.status !== "done") throw new Error(JSON.stringify(r.read));
    return r;
  };
  const tick = async (id: string) => {
    const r = (await st.getReport(id))!;
    for (const u of r.analysis!.unused!) if (u.lines.length) await p.markLinesRead(id, "Dr T", u.page, true, s.linesKey(u));
  };
  const by = (r: Report, t: string) => r.analysis!.results.find((x) => x.test === t) as LabResult;
  const csvRow = (r: Report, t: string) =>
    worklistCsv([r])
      .split("\r\n")
      .find((l) => l.includes(`"${t}"`)) ?? "";
  const Na = { test: "Sodium", value: "140", range: "135-145", unit: "mmol/L" };
  const Kc = { test: "Potassium", value: "6.8", range: "3.5-5.1", unit: "mmol/L" };
  const Glu = { test: "Glucose", value: "130", range: "70-99", unit: "mg/dL" };

  let r = await mk([Na, Kc, Glu]);
  check("R5 CSV: an uncovered Critical says No", /"No","No"$/.test(csvRow(r, "Potassium")), csvRow(r, "Potassium"));
  const stale = s.criticalKeys(r);
  const first = await p.recordCall(r.id, "Dr A", "called about potassium", stale);
  check("R5 a call with the Critical results the screen showed is recorded", !first.refused && Boolean(first.report.call), first.refused);
  r = (await p.setOverride(r.id, by(r, "Glucose").id, { status: "critical", reason: "raised after the call", by: "Dr T" })).report;
  check("R5 CSV: the covered Critical shows the call that covered it", csvRow(r, "Potassium").includes("Dr A, "), csvRow(r, "Potassium"));
  check("R5 CSV: a Critical raised after the call says No", /"No","No"$/.test(csvRow(r, "Glucose")), csvRow(r, "Glucose"));
  const refused = await p.recordCall(r.id, "Dr B", "called about potassium only", stale);
  check("R5 a call sent with stale Critical results is refused", Boolean(refused.refused) && refused.report.call?.by === "Dr A", refused.refused);
  check("R5 the refused call leaves glucose uncovered", !s.called(refused.report, by(refused.report, "Glucose")));
  const second = await p.recordCall(r.id, "Dr B", "called about glucose", s.criticalKeys(refused.report));
  r = second.report;
  check("R5 a second call with fresh results is recorded", !second.refused && r.call?.by === "Dr B" && r.earlierCalls?.length === 1);
  check("R5 CSV: potassium still shows the first call that covered it", csvRow(r, "Potassium").includes("Dr A, "), csvRow(r, "Potassium"));
  check("R5 CSV: glucose shows the second call", csvRow(r, "Glucose").includes("Dr B, "), csvRow(r, "Glucose"));
  check(
    "R5 CSV exports every report given to it",
    worklistCsv([r, await mk([Na, Glu])])
      .split("\r\n")
      .filter((l) => l.includes('"Glucose"')).length === 2,
  );

  // Status and call changes wait while a read runs.
  r = await mk([Na, Kc, Glu]);
  await p.claim(r.id, "read");
  const during = (await p.setOverride(r.id, by(r, "Glucose").id, { status: "critical", reason: "raised while reading", by: "Dr T" })).report;
  check("R5 a status change while a read runs is refused, not saved over", !by(during, "Glucose").override);
  const callDuring = await p.recordCall(r.id, "Dr T", "called", s.criticalKeys(r));
  check("R5 a call while a read runs is refused", Boolean(callDuring.refused) && !callDuring.report.call);
  await p.runRead(r.id);
  let lost = 0;
  for (const d of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]) {
    let x = await mk([Na, Kc, Glu]);
    const g = by(x, "Glucose").id;
    await p.claim(x.id, "read");
    const reading = p.runRead(x.id);
    await new Promise((z) => setTimeout(z, d));
    const o = (await p.setOverride(x.id, g, { status: "critical", reason: "ketotic, on SGLT2", by: "Dr T" })).report;
    const applied = Boolean(by(o, "Glucose").override);
    await reading;
    x = (await st.getReport(x.id))!;
    if (applied !== (s.effective(by(x, "Glucose")) === "critical")) lost++;
  }
  check("R5 a raise made during a read is either refused or kept, never lost (14 tries)", lost === 0, `${lost} of 14 lost`);

  // A read and a status change sent together, 40 times: never "changed" without the change, never an audit entry without it.
  let silent = 0;
  let orphanAudit = 0;
  let refusedCount = 0;
  for (let i = 0; i < 40; i++) {
    let x = await mk([Na, Kc, Glu]);
    const g = by(x, "Glucose").id;
    const [, o] = await Promise.all([p.claim(x.id, "read").then((ok) => (ok ? p.runRead(x.id) : undefined)), p.setOverride(x.id, g, { status: "critical", reason: "ketotic, on SGLT2", by: "Dr T" })]);
    x = (await st.getReport(x.id))!;
    const audits = (x.audit ?? []).filter((e) => e.result === g).length;
    const kept = s.effective(by(x, "Glucose")) === "critical";
    if (o.refused) refusedCount++;
    if (!o.refused && !kept) silent++;
    if (audits !== (o.refused ? 0 : 1)) orphanAudit++;
  }
  check("R5 sent together with a read 40 times: no answer of changed without the change", silent === 0, `${silent} of 40 (${refusedCount} refused)`);
  check("R5 sent together with a read 40 times: an audit entry only with the change", orphanAudit === 0, `${orphanAudit} of 40`);
  // Every other write refuses, and says so, while a read runs.
  {
    const x = await mk([Na, Glu]);
    const u = x.analysis!.unused!.find((v) => v.lines.length);
    await p.claim(x.id, "read");
    const t = u ? await p.markLinesRead(x.id, "Dr T", u.page, true, s.linesKey(u)) : { error: "no lines" };
    check("R5 a tick while a read runs is refused", "error" in t, t);
    const ap = await p.approve(x.id, "Dr T");
    check("R5 approval while a read runs is refused", "error" in ap && /being read/.test(ap.error), ap);
    const ed = await p.editLine(x.id, "Blood sugar", "Your blood sugar was high.", "Dr T");
    check("R5 a letter edit while a read runs is refused", Boolean(ed.refused), ed.refused);
    const cl = await p.claimStep(x.id, "letterStep");
    check("R5 the letter does not start while a read runs", !cl.ok && /being read/.test(cl.refused ?? ""), cl);
    await p.runRead(x.id);
    const bad = await p.editLine(x.id, "No such group", "Text.", "Dr T");
    check("R5 an edit to a part of the letter that does not exist is refused", Boolean(bad.refused), bad.refused);
  }

  // In range is never offered outside the printed range.
  r = await mk([Na, Kc]);
  await p.recordCall(r.id, "Dr T", "called about potassium", s.criticalKeys(r));
  check("R5 In range is refused for 6.8 against 3.5-5.1", Boolean(s.inRangeRefusal(by(r, "Potassium"), "normal")));
  r = (await p.setOverride(r.id, by(r, "Potassium").id, { status: "normal", reason: "a full reason of more than twenty characters", by: "Dr T" })).report;
  check("R5 the store refuses it too", s.effective(by(r, "Potassium")) === "critical");
  check("R5 High is allowed for it", !s.inRangeRefusal(by(r, "Potassium"), "high"));

  // A status changed by hand throws the whole letter and its approval away.
  r = await mk([Na, Glu]);
  await p.claim(r.id, "letterStep");
  r = (await p.runLetter(r.id))!;
  await tick(r.id);
  const ap = await p.approve(r.id, "Dr T");
  check("R5 setup: a drafted and approved letter", Boolean(r.letter) && !("error" in ap), ap);
  r = (await p.setOverride(r.id, by(r, "Glucose").id, { status: "low", reason: "misread, 63", by: "Dr T" })).report;
  check("R5 a status change by hand throws the letter away", !r.letter);
  check("R5 and clears the approval", !r.approved);
  await p.claim(r.id, "letterStep");
  r = (await p.runLetter(r.id))!;
  const glLine = r.letter?.lines.find((l) => l.about === by(r, "Glucose").group)?.text ?? "";
  check("R5 the new letter is written from the new status", /low/i.test(glLine) && !/high/i.test(glLine), glLine);

  // A Critical lowered after its call: no line claims a call or a side the numbers do not show.
  r = await mk([Na, Kc]);
  await p.recordCall(r.id, "Dr T", "called about potassium", s.criticalKeys(r));
  r = (await p.setOverride(r.id, by(r, "Potassium").id, { status: "high", reason: "rechecked, haemolysed", by: "Dr T" })).report;
  await p.claim(r.id, "letterStep");
  r = (await p.runLetter(r.id))!;
  const issues = [...(r.letter?.issues ?? []), ...(r.analysis?.teamIssues ?? [])].filter((i) => i.check === "action" || i.check === "range");
  check("R5 after a lowered Critical, the letter has no action or range issue", Boolean(r.letter) && !issues.length, issues);

  // ---------- R6: words about a range, against the numbers ----------
  const one = (v: string, range: string | null, test = "Potassium", unit = "mmol/L") =>
    run([{ lines: [Lr(test, v, range ?? "", unit)], rows: [{ test, value: v, range: range ?? null, unit }] }]).results[0];
  const cases: Array<[string, LabResult]> = [
    ["inside", one("4.2", "3.5-5.1")],
    ["above", one("5.6", "3.5-5.1")],
    ["below", one("3.1", "3.5-5.1")],
    ["no range", one("412", null, "Vitamin B12", "pg/mL")],
  ];
  const STATUSES: ResultStatus[] = ["normal", "high", "low", "abnormal", "critical", "not_ready", "look"];
  for (const [fitName, base] of cases)
    for (const status of STATUSES) {
      if (s.inRangeRefusal(base, status)) {
        check(`R6 ${fitName}: In range is refused`, fitName === "above" || fitName === "below");
        continue;
      }
      const r6 = { ...base, override: { status, reason: "a person's decision", by: "Dr T", at: "" } } as LabResult;
      for (const called of [false, true]) {
        if (called && status !== "critical") continue;
        const ids = new Set(called ? [r6.id] : []);
        const line = L.fallbackGroup([r6], ids);
        const iss = ck.checkLine({ line: { about: "g", text: line, fallback: false }, results: [r6], part: "letter", dates: [r6.collected], calledIds: ids });
        check(`R6 ${fitName}, ${status}${called ? ", called" : ""}: plain code's letter line passes every check`, !iss.length, { line, iss });
        const means = meansOf(r6, called);
        const claimsRange = /inside|higher than the range|lower than the range|range printed on your report/i.test(means.replace(/No range is printed on your report/i, ""));
        check(`R6 ${fitName}, ${status}: the table words claim a side only when the numbers show it`, !claimsRange || claimFit(r6) !== "none", means);
        const team = ck.checkLine({ line: { about: r6.id, text: L.fallbackTeam(r6), fallback: false }, results: [r6], part: "team" });
        check(`R6 ${fitName}, ${status}: plain code's team line passes every check`, !team.length, { text: L.fallbackTeam(r6), team });
        const fact = JSON.stringify(L.factOf(r6, called));
        check(`R6 ${fitName}, ${status}: M1's facts offer a side only when the numbers show it`, fitName !== "no range" || !/(?:inside|above|below) the printed range/.test(fact), fact);
      }
      if (["normal", "high", "low", "abnormal"].includes(status)) {
        const rep = {
          id: "0f0e0d0c-0b0a-4908-8706-050403020999",
          title: "t",
          patient: { name: "Alex Doe", sex: "female", age: 56 },
          analysis: { results: [r6], collected: null },
          updatedAt: "",
        } as unknown as Report;
        const obs = toFhirBundle(rep).entry.find((e) => e.resource.resourceType === "Observation")!.resource as { interpretation?: Array<{ text: string }> };
        const text = obs.interpretation?.[0]?.text ?? "";
        check(
          `R6 ${fitName}, ${status}: FHIR text claims no side the numbers do not show`,
          fitName === "no range" ? /no range is printed/.test(text) : !/inside the range/.test(text) || fitName === "inside",
          text,
        );
      }
    }
  // FHIR status of a result with no usable value: pending is "registered", cancelled or not performed is "cancelled".
  for (const [value, want] of [
    ["Pending", "registered"],
    ["In progress", "registered"],
    ["Cancelled", "cancelled"],
    ["Not performed", "cancelled"],
    ["QNS", "preliminary"],
  ] as const) {
    const r = { ...one(value, null, "Urine Culture", ""), status: "not_ready" as ResultStatus, why: "Not ready: no usable result yet." } as LabResult;
    for (const approved of [false, true]) {
      const rep = {
        id: "0f0e0d0c-0b0a-4908-8706-050403020998",
        title: "t",
        patient: { name: "Alex Doe", sex: "female", age: 56 },
        analysis: { results: [r], collected: null },
        approved: approved ? { by: "Dr T", at: "" } : undefined,
        updatedAt: "",
      } as unknown as Report;
      const obs = toFhirBundle(rep).entry.find((e) => e.resource.resourceType === "Observation")!.resource as { status: string };
      const expect = want === "preliminary" && approved ? "final" : want;
      check(`R6 FHIR: "${value}"${approved ? " (approved)" : ""} is ${expect}`, obs.status === expect, obs.status);
    }
  }
  // High, Low or Abnormal set by a person on a value inside its range: only the person's decision, never "not the usual",
  // "the lab expects" or a side of the range, in the sentence, the compact line, the table, M1's facts, the team line and FHIR.
  {
    const inside = cases[0][1];
    const OFF = /not the (?:usual|expected) result|the lab expects|higher than|lower than|above the|below the/i;
    const strip = (t: string) => t.replace(/(?:your care team|the care team) marked [^.;]*?as not the usual results?/gi, " ");
    for (const status of ["high", "low", "abnormal"] as ResultStatus[]) {
      const r6 = { ...inside, override: { status, reason: "a person's decision", by: "Dr T", at: "" } } as LabResult;
      const sentence = L.fallbackSentence(r6);
      check(`R6 inside, hand-set ${status}: the letter sentence is the person's decision`, /Your care team marked this result/.test(sentence) && !OFF.test(strip(sentence)), sentence);
      const many = Array.from({ length: 6 }, (_, i) => ({ ...r6, id: `R${i + 1}`, test: ["Potassium", "Sodium", "Chloride", "Calcium", "Glucose", "Creatinine"][i] }) as LabResult);
      const compact = L.fallbackGroup(many);
      check(`R6 inside, hand-set ${status}: the compact line is the person's decision`, /Your care team marked/.test(compact) && !OFF.test(strip(compact)), compact);
      const means = meansOf(r6, false);
      check(`R6 inside, hand-set ${status}: the table says the care team marked it`, /Your care team marked this result/.test(means) && !OFF.test(strip(means)), means);
      const fact = JSON.stringify(L.factOf(r6));
      check(
        `R6 inside, hand-set ${status}: M1's fact is the person's decision`,
        /marked [^"]*by the care team/.test(fact) && !/not the result the lab expects|(?:above|below) the printed range/.test(fact),
        fact,
      );
      const team = L.fallbackTeam(r6);
      check(`R6 inside, hand-set ${status}: the team line quotes the status set by a clinician`, /set by a clinician/.test(team) && !OFF.test(team), team);
      const rep = {
        id: "0f0e0d0c-0b0a-4908-8706-050403020997",
        title: "t",
        patient: { name: "Alex Doe", sex: "female", age: 56 },
        analysis: { results: [r6], collected: null },
        updatedAt: "",
      } as unknown as Report;
      const obs = toFhirBundle(rep).entry.find((e) => e.resource.resourceType === "Observation")!.resource as { interpretation?: Array<{ text: string }> };
      check(`R6 inside, hand-set ${status}: FHIR says a person set it`, /set by Dr T; the numbers do not show it/.test(obs.interpretation?.[0]?.text ?? ""), obs.interpretation?.[0]?.text);
    }
    const ab = { ...inside, override: { status: "abnormal" as ResultStatus, reason: "a person's decision", by: "Dr T", at: "" } } as LabResult;
    for (const text of [
      "Your potassium was 4.2 mmol/L. This is not the usual result.",
      "Your potassium was 4.2 mmol/L. The lab expects 3.5-5.1.",
      "Your potassium was 4.2 mmol/L, not the expected result.",
      "Your potassium was 4.2 mmol/L, which is not what the lab expects.",
    ]) {
      const iss = ck.checkLine({ line: { about: "g", text, fallback: false }, results: [ab], part: "letter", dates: [ab.collected], calledIds: new Set() });
      check(
        `R6 blocked for a value inside its range: "${text}"`,
        iss.some((i) => i.check === "range"),
        iss,
      );
    }
    const ok = "Your potassium was 4.2 mmol/L. Your care team marked this result as not the usual result.";
    const okIss = ck.checkLine({ line: { about: "g", text: ok, fallback: false }, results: [ab], part: "letter", dates: [ab.collected], calledIds: new Set() });
    check(`R6 allowed: "${ok}"`, !okIss.length, okIss);
  }
  // False claims are blocked.
  const b12 = { ...cases[3][1], override: { status: "normal" as ResultStatus, reason: "fine for her", by: "Dr T", at: "" } };
  const kLow = { ...one("6.8", "3.5-5.1"), override: { status: "high" as ResultStatus, reason: "rechecked", by: "Dr T", at: "" } };
  const kIn = { ...one("4.2", "3.5-5.1") };
  const rangeFalse: Array<[string, LabResult, "letter" | "team"]> = [
    ["Your vitamin B12 was 412 pg/mL. This is inside the lab's usual range.", b12, "letter"],
    ["Your vitamin B12 was 412 pg/mL. This is inside the range printed on your report.", b12, "letter"],
    ["Your vitamin B12 was 412 pg/mL, within the normal range.", b12, "letter"],
    ["Vitamin B12 412 pg/mL, in range.", b12, "team"],
    ["Vitamin B12 412 pg/mL, inside the reference range.", b12, "team"],
    ["Your potassium was 6.8 mmol/L. This is inside the lab's usual range.", kLow, "letter"],
    ["Your potassium was 6.8 mmol/L, below the usual range.", kLow, "letter"],
    ["Your potassium was 4.2 mmol/L. This is above the lab's usual range.", kIn, "letter"],
    ["Potassium 4.2 mmol/L, outside the range.", kIn, "team"],
  ];
  for (const [text, rr, part] of rangeFalse)
    check(
      `R6 blocked: "${text}"`,
      ck.checkLine({ line: { about: part === "team" ? rr.id : "g", text, fallback: false }, results: [rr], part, dates: [rr.collected] }).some((i) => i.check === "range" || i.check === "status"),
    );
  check(
    'R6 the sentence "No range is printed on your report." is allowed',
    !ck
      .checkLine({
        line: { about: "g", text: "Your vitamin B12 was 412 pg/mL. Your care team reviewed this result. No range is printed on your report.", fallback: false },
        results: [b12],
        part: "letter",
        dates: [b12.collected],
      })
      .some((i) => i.check === "range"),
  );
  const tsh = one("4.21", "0.45-4.50", "TSH", "uIU/mL");
  check('R6 "Your TSH, a thyroid test, was 4.21": the explanation is set off by commas', /^Your TSH, a thyroid test, was 4\.21/.test(L.fallbackSentence(tsh)), L.fallbackSentence(tsh));

  // ---------- R7 and R8: every sample, every status; every recorded reply ----------
  const samples = await listSamples("charts");
  let fallbackLines = 0;
  for (const sm of samples) {
    const loaded = (await loadSample(sm.slug, "charts"))!;
    const id = `0f0e0d0c-0b0a-4908-8706-0504030207${String(10 + samples.indexOf(sm))}`;
    const now = new Date().toISOString();
    await st.saveReport(
      {
        id,
        createdAt: now,
        updatedAt: now,
        demo: true,
        provider: { id: "p", name: "Dr T", credentials: "MD", specialty: "FM" },
        patient: { name: sm.patient.name, dob: sm.patient.dob, sex: sm.patient.sex, age: sm.patient.age },
        title: sm.title,
        pages: loaded.pages,
        sample: sm.slug,
        sourceName: sm.title,
        read: { status: "idle" },
        letterStep: { status: "idle" },
        calls: [],
      } as unknown as Report,
      loaded.images,
    );
    await p.claim(id, "read");
    let rep = (await p.runRead(id))!;
    const now2 = s.current(rep);
    const dates = [rep.analysis?.collected ?? null];
    for (const res of now2)
      for (const status of [...STATUSES, "called" as const]) {
        const stt: ResultStatus = status === "called" ? "critical" : status;
        if (s.inRangeRefusal(res, stt)) continue;
        const changed = { ...res, override: { status: stt, reason: "every status", by: "Dr T", at: "" } } as LabResult;
        const group = now2.filter((x) => x.group === res.group).map((x) => (x.id === res.id ? changed : x));
        const ids = new Set(status === "called" ? group.filter((x) => s.effective(x) === "critical").map((x) => x.id) : []);
        const line = L.fallbackGroup(group, ids);
        const iss = ck.checkLine({ line: { about: res.group, text: line, fallback: false }, results: group, part: "letter", dates, calledIds: ids });
        const grade = ck.gradeLevel(line);
        check(`R7 ${sm.slug} ${res.test} ${status}: plain code's letter line passes every check`, !iss.length && grade <= 8, { line, iss, grade });
        const team = ck.checkLine({ line: { about: changed.id, text: L.fallbackTeam(changed), fallback: false }, results: [changed], part: "team" });
        check(`R7 ${sm.slug} ${res.test} ${status}: plain code's team line passes every check`, !team.length, { text: L.fallbackTeam(changed), team });
      }
    // As stored: the whole letter of plain code's lines.
    const groups = L.groupsOf(now2);
    const plainLines = groups.map((g) => ({ about: g.group, text: L.fallbackGroup(g.results, new Set(g.results.filter((x) => s.called(rep, x)).map((x) => x.id))), fallback: true }));
    const fin = L.finalLetterChecks(plainLines, groups, dates);
    check(
      `R7 ${sm.slug}: a letter of plain code's lines passes every check`,
      fin.checks.every((c) => c.pass),
      fin.checks.filter((c) => !c.pass),
    );
    // R8: the recorded replies, through the real steps: a call when one is needed, then the letter.
    if (s.criticals(rep).length) rep = (await p.recordCall(id, "Dr T", "called about the critical results", s.criticalKeys(rep))).report;
    if (rep.analysis?.results.some((x) => x.status === "look")) {
      /* a result that needs a look still gets a letter: it says the care team is checking it */
    }
    await p.claim(id, "letterStep");
    rep = (await p.runLetter(id))!;
    const bad = [...(rep.analysis?.teamIssues ?? []), ...(rep.letter?.issues ?? [])].filter((i) => i.check === "action" || i.check === "range");
    check(`R8 ${sm.slug}: no recorded reply makes an action or range claim the record does not show`, !bad.length, bad);
    fallbackLines += (rep.analysis?.team ?? []).filter((l) => l.fallback).length + (rep.letter?.lines ?? []).filter((l) => l.fallback).length;
    const doc = letterText(
      letterDoc({
        patient: rep.patient.name,
        collected: rep.analysis!.collected,
        results: s.current(rep),
        lines: rep.letter?.lines ?? [],
        clinic: { name: "C" },
        provider: rep.provider,
        info: publicInfo(),
        call: rep.call,
        approved: rep.approved,
      }),
    );
    const noRange = s.current(rep).filter((x) => claimFit(x) === "none");
    for (const x of noRange) {
      const row = doc.split("\n").find((l) => l.startsWith(`- `) && l.includes(x.value ?? "\u0000")) ?? "";
      check(`R8 ${sm.slug} ${x.test}: the copy text makes no range claim for a result with no printed range`, !/inside the range|higher than the range|lower than the range/i.test(row), row);
    }
  }
  console.log(`R8: ${fallbackLines} plain-code lines across the ${samples.length} samples' recorded replies`);

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(
    Object.entries(counts)
      .map(([k, v]) => `${k} ${v}`)
      .join(", "),
  );
  console.log(`round8: ${pass} of ${pass + fail} passed`);
  // The store keeps a timer for its lock; exit when done.
  process.exit(fail ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
