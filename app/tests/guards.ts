/**
 * Final guards, from the last review before publishing. Each runs the real pipeline (demo mode, recorded reads, no live
 * call) in a scratch copy of the data folder and config, never the app's own data/:
 *   G1  one recorded call covers only the results that were Critical when it was recorded; a new Critical blocks again
 *   G2  approval checks its blockers inside the same store update, so a change made meanwhile is seen
 *   G3  a letter drafted while a status changed is thrown away; print refuses a letter with an uncalled Critical
 *   G4  a page left out as another patient's needs its own tick, and the letter no longer says the team read every result
 *   G5  a read that changes a status (here after a limit change) throws the old letter away
 *   G6  copy text says DRAFT, NOT APPROVED and FHIR observations are preliminary until approval
 *   G7  a Critical by a limit or a lab flag is lowered only after a call or with a full reason; one from words with any reason;
 *       every such change is in the audit log
 *   G8  a garbled name ("A1ex D0e") with the patient's date of birth keeps the page and flags it
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { LabResult, Report } from "../lib/types";

const APP = path.resolve(__dirname, "..");
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "k25-guards-")));
for (const d of ["test-data", "node_modules"]) fs.symlinkSync(path.join(APP, d), path.join(tmp, d));
fs.cpSync(path.join(APP, "config"), path.join(tmp, "config"), { recursive: true });
process.chdir(tmp);
delete process.env.SULLY_API_KEY;

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL  ${name}${detail ? `\n      ${detail}` : ""}`);
  }
}

async function main() {
  const { DATA_DIR } = await import("../lib/config");
  if (!DATA_DIR.startsWith(tmp)) throw new Error(`The data folder is not the scratch copy: ${DATA_DIR}`);
  const st = await import("../lib/store");
  const p = await import("../lib/pipeline");
  const s = await import("../lib/status");
  const { chunkPages } = await import("../lib/extract");
  const { letterDoc, letterText, DRAFT_LINE } = await import("../lib/letterdoc");
  const { toFhirBundle } = await import("../lib/fhir");
  const { publicInfo } = await import("../lib/catalog");

  type R = { test: string; value: string; range: string; unit: string };
  type Pg = { text: string; name?: string; rows: R[] };
  let n = 0;
  const mk = async (pages: Pg[]): Promise<Report> => {
    const id = `0f0e0d0c-0b0a-4908-8706-0504030201${String(10 + n++)}`;
    const now = new Date().toISOString();
    const list = pages.map((x, i) => ({ n: i + 1, text: x.text, role: "current" as const, source: "text" as const, status: "ok" as const }));
    const raw = {
      pages: pages.map((x, i) => ({ page: i + 1, patient_name: x.name ?? "Alex Doe", dob: x.name ? null : "1970-05-04", report_type: "Lab", collected: "2026-11-20", lab: "Test Lab" })),
      results: pages.flatMap((x, i) =>
        x.rows.map((r) => ({
          page: i + 1,
          specimen: "blood",
          range_unit: null,
          flag: null,
          collected: null,
          status: null,
          comment: null,
          ...r,
          quote: x.text.split("\n").find((l) => l.startsWith(r.test)),
        })),
      ),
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
  const head = (nm = "Alex Doe") => `TEST LAB\nPatient: ${nm}     DOB: 05/04/1970\nCollected: 11/20/2026\n\n`;
  const row = (t: string, v: string, r: string, u: string, tail = "") => ({ line: `${t.padEnd(20)}${v.padEnd(8)}${r.padEnd(12)}${u}${tail}`, r: { test: t, value: v, range: r, unit: u } });
  const page = (rs: Array<{ line: string; r: R }>, nm?: string, extra = ""): Pg => ({ text: head(nm) + rs.map((x) => x.line).join("\n") + extra, name: nm, rows: rs.map((x) => x.r) });
  const Na = row("Sodium", "140", "135-145", "mmol/L");
  const K = row("Potassium", "4.2", "3.5-5.1", "mmol/L");
  const Kc = row("Potassium", "6.8", "3.5-5.1", "mmol/L");
  const Glu = row("Glucose", "130", "70-99", "mg/dL");
  const K59 = row("Potassium", "5.9", "3.5-5.1", "mmol/L");
  const approved = (x: Report | { error: string }) => !("error" in x);
  const byTest = (r: Report, t: string) => r.analysis!.results.find((x) => x.test === t) as LabResult;
  const docOf = (r: Report) =>
    letterText(
      letterDoc({
        patient: r.patient.name,
        collected: r.analysis!.collected,
        results: s.current(r),
        lines: r.letter!.lines,
        clinic: { name: "C" },
        provider: r.provider,
        info: publicInfo(),
        call: r.call,
        approved: r.approved,
      }),
    );

  // ---- G0: a Critical blocks the letter and approval until a call is recorded ----
  let r = await mk([page([Na, Kc])]);
  check("G0 critical potassium is Critical", s.effective(byTest(r, "Potassium")) === "critical");
  check("G0 no letter while critical", !r.letter);
  await tick(r.id);
  check("G0 approval refused with no call", !approved(await p.approve(r.id, "Dr T")));
  await p.claim(r.id, "letterStep");
  r = (await p.runLetter(r.id))!;
  check("G0 runLetter refuses while critical", r.letterStep.status === "error" && !r.letter);

  // ---- G1: a call covers only the results Critical when it was recorded ----
  r = await mk([page([Na, Kc, Glu])]);
  await p.recordCall(r.id, "Dr T", "called about potassium");
  r = (await st.getReport(r.id))!;
  check("G1 the call lists the critical potassium", s.called(r, byTest(r, "Potassium")));
  await p.claim(r.id, "letterStep");
  r = (await p.runLetter(r.id))!;
  check("G1 letter drafted after the call", Boolean(r.letter));
  check("G1 the letter says we called about the covered result", /We called you about this/.test(docOf(r)));
  await tick(r.id);
  r = (await p.setOverride(r.id, byTest(r, "Glucose").id, { status: "critical", reason: "patient on SGLT2, ketotic", by: "Dr T" })).report;
  check("G1 a new Critical after the call blocks again", s.letterBlocked(r), s.approvalBlockers(r).join(" "));
  check("G1 the old letter is thrown away", !r.letter);
  check("G1 approval refused", !approved(await p.approve(r.id, "Dr T")));
  check(
    "G1 the blocker names the uncalled result",
    s.approvalBlockers(r).some((b) => b.includes(byTest(r, "Glucose").id)),
  );
  await p.recordCall(r.id, "Dr T", "called again about glucose");
  r = (await st.getReport(r.id))!;
  check("G1 a second call covers both", !s.letterBlocked(r) && s.called(r, byTest(r, "Glucose")) && s.called(r, byTest(r, "Potassium")));
  check("G1 the first call is kept", r.earlierCalls?.length === 1 && r.earlierCalls[0].note === "called about potassium");

  // ---- G2: approve checks inside the lock ----
  let raced = 0;
  for (let i = 0; i < 10; i++) {
    r = await mk([page([Na, K, Glu])]);
    await tick(r.id);
    await Promise.all([p.approve(r.id, "Dr T"), p.setOverride(r.id, r.analysis!.results[0].id, { status: "critical", reason: "re-read", by: "Dr T" })]);
    const f = (await st.getReport(r.id))!;
    if (f.approved && s.approvalBlockers(f).length) raced++;
  }
  check("G2 approval racing a change to Critical never leaves an approval with open blockers", raced === 0, `${raced} of 10`);

  // ---- G3: a draft whose facts changed is thrown away ----
  let stale = 0;
  let uncalledLetter = 0;
  for (let i = 0; i < 10; i++) {
    r = await mk([page([Na, K, Glu])]);
    const sod = r.analysis!.results[0];
    await p.claim(r.id, "letterStep");
    await Promise.all([p.runLetter(r.id), p.setOverride(r.id, sod.id, { status: "low", reason: "misread, 130", by: "Dr T" })]);
    const f = (await st.getReport(r.id))!;
    await tick(r.id);
    const a = await p.approve(r.id, "Dr T");
    const line = f.letter?.lines.find((l) => l.about === sod.group)?.text;
    // The change is refused while the letter is drafted (409, nothing written), or applied and the letter thrown away.
    const sodLow = s.effective(f.analysis!.results.find((x) => x.id === sod.id)!) === "low";
    if (approved(a) && line && sodLow && !/low/i.test(line)) stale++;
    r = await mk([page([Na, K, Glu])]);
    await p.claim(r.id, "letterStep");
    await Promise.all([p.runLetter(r.id), p.setOverride(r.id, r.analysis!.results[0].id, { status: "critical", reason: "x reason", by: "Dr T" })]);
    const g = (await st.getReport(r.id))!;
    if (g.letter && s.letterBlocked(g)) uncalledLetter++;
  }
  check("G3 never approved with a letter line from an old status", stale === 0, `${stale} of 10`);
  check("G3 never a letter while a Critical has no call", uncalledLetter === 0, `${uncalledLetter} of 10`);
  r = await mk([page([Na, K, Glu])]);
  check("G3 a fresh letter carries the facts it was drafted from", r.letter?.facts === s.factsKey(r));

  // ---- G4: a left-out page needs its own tick ----
  r = await mk([page([Na, K, Glu]), page([Kc], "Robin Roe")]);
  check("G4 the other patient's page is left out", r.pages[1].status === "other_patient");
  const left = r.analysis!.unused!.find((u) => u.page === 2);
  check("G4 the left-out page is listed in full", Boolean(left?.leftOut) && Boolean(left?.lines.some((l) => /Potassium/.test(l.text))));
  await p.markLinesRead(r.id, "Dr T", 1, true, s.linesKey(r.analysis!.unused!.find((u) => u.page === 1)!));
  r = (await st.getReport(r.id))!;
  check(
    "G4 approval waits for the left-out page's tick",
    s.approvalBlockers(r).some((b) => /left out \(2\)/.test(b)),
    s.approvalBlockers(r).join(" "),
  );
  await tick(r.id);
  check("G4 approved once every page is ticked", approved(await p.approve(r.id, "Dr T")));
  r = (await st.getReport(r.id))!;
  check("G4 the letter does not say the team read every result", !/read every result/.test(docOf(r)));

  // ---- G5: a read that changes a status throws the old letter away ----
  r = await mk([page([Na, K59, Glu])]);
  await tick(r.id);
  check("G5 approved before the limit change", approved(await p.approve(r.id, "Dr T")));
  const cf = path.join(tmp, "config", "critical.json");
  const old = fs.readFileSync(cf, "utf8");
  const cj = JSON.parse(old);
  cj.limits.find((l: { test: string }) => l.test === "potassium").above = 5.8;
  fs.writeFileSync(cf, JSON.stringify(cj));
  (globalThis as Record<string, unknown>).__critical = undefined;
  await p.claim(r.id, "read");
  r = (await p.runRead(r.id))!;
  check("G5 potassium 5.9 is Critical under the new limit", s.effective(byTest(r, "Potassium")) === "critical");
  check("G5 the approval is cleared", !r.approved);
  check("G5 the old letter is thrown away", !r.letter);
  fs.writeFileSync(cf, old);
  (globalThis as Record<string, unknown>).__critical = undefined;

  // ---- G6: drafts say so ----
  r = await mk([page([Na, K, Glu])]);
  check("G6 copy text starts with the draft line", docOf(r).startsWith(DRAFT_LINE));
  const b = toFhirBundle(r) as unknown as { entry: Array<{ resource: { resourceType: string; status: string } }> };
  const obs = b.entry.filter((e) => e.resource.resourceType === "Observation").map((e) => e.resource.status);
  check("G6 FHIR observations are preliminary before approval", obs.length > 0 && obs.every((x) => x === "preliminary"), obs.join(","));
  await tick(r.id);
  r = (await p.approve(r.id, "Dr T")) as Report;
  check("G6 copy text has no draft line after approval", !docOf(r).includes(DRAFT_LINE));
  const b2 = toFhirBundle(r) as unknown as typeof b;
  check(
    "G6 FHIR observations are final after approval",
    b2.entry.filter((e) => e.resource.resourceType === "Observation").every((e) => e.resource.status === "final"),
  );

  // ---- G7: lowering a Critical ----
  r = await mk([page([Na, Kc])]);
  let kr = byTest(r, "Potassium");
  check("G7 potassium 6.8 is Critical by a limit", kr.criticalBy === "limit", String(kr.criticalBy));
  check("G7 a short reason does not lower a limit Critical", Boolean(s.lowerCriticalRefusal(r, kr, "high", "lab error")));
  r = (await p.setOverride(r.id, kr.id, { status: "high", reason: "lab error", by: "Dr T" })).report;
  check("G7 the pipeline refuses it too", s.effective(byTest(r, "Potassium")) === "critical");
  check("G7 a full reason lowers it", !s.lowerCriticalRefusal(r, kr, "high", "hemolyzed sample, lab confirmed on the phone"));
  r = (await p.setOverride(r.id, kr.id, { status: "high", reason: "hemolyzed sample, lab confirmed on the phone", by: "Dr T" })).report;
  check("G7 lowered, and in the audit log", s.effective(byTest(r, "Potassium")) === "high" && r.audit?.some((x) => x.result === kr.id && x.to === "high" && x.from === "critical") === true);
  r = await mk([page([Na, Kc])]);
  kr = byTest(r, "Potassium");
  await p.recordCall(r.id, "Dr T", "called");
  r = (await st.getReport(r.id))!;
  check("G7 after a call a short reason lowers it", !s.lowerCriticalRefusal(r, kr, "high", "lab error"));
  r = await mk([page([Na, K], undefined, "\nPotassium result: CRITICAL, see note")]);
  kr = byTest(r, "Potassium");
  if (kr.status === "critical") {
    check("G7 a Critical from words alone is 'words'", kr.criticalBy === "words", String(kr.criticalBy));
    check("G7 a words Critical lowers with a short reason", !s.lowerCriticalRefusal(r, kr, "normal", "no, fine"));
  }

  // ---- G8: a garbled name with the patient's date of birth ----
  r = await mk([page([Na, K, Glu]), page([Kc], "A1ex D0e")]);
  check("G8 the garbled page is kept", r.pages[1].status === "ok", r.pages[1].note ?? "");
  check(
    "G8 and flagged",
    r.analysis!.flags.some((f) => f.kind === "maybe_other_patient" && f.pages.includes(2)),
  );
  check(
    "G8 its potassium 6.8 is Critical",
    r.analysis!.results.some((x) => x.page === 2 && x.test === "Potassium" && s.effective(x) === "critical"),
  );
  check("G8 approval is blocked", !approved(await p.approve(r.id, "Dr T")));
}

main()
  .catch((e) => {
    console.error(e);
    fail++;
  })
  .finally(() => {
    process.chdir("/");
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`guards: ${pass} of ${pass + fail} passed`);
    process.exit(fail ? 1 : 0);
  });
