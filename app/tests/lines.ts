/**
 * "Lines the app did not use": every page line that is not a result row is listed, word for word, and a person must tick
 * each page as read before the letter can be approved. The tick is enforced on the server, records who and when, and any
 * new read clears it. Runs offline in demo mode, in a scratch copy of the data folder (never the app's own data/).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { lazyRead, run, type Pg } from "./harness";
import type { Report } from "../lib/types";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass++;
  else {
    fail++;
    console.log(`FAIL  ${name}${detail ? `\n      ${detail}` : ""}`);
  }
}

// ---------- Which lines are listed ----------
const page = [
  "ACME LABS   123 Main St",
  "Patient: Alex Doe   DOB: 05/04/1970",
  "",
  "Sodium              140       135-145     mmol/L",
  "Potassium           4.2       3.5-5.1     mmol/L",
  "Comment: sample sat 6 hours before spin",
  "Page 1 of 1",
];
const pg = (lines: string[], extra: Partial<Pg> = {}): Pg => ({ lines, rows: lines.filter((l) => /^(Sodium|Potassium)\b/.test(l)).map(lazyRead), ...extra });
const built = run([pg(page)]);
const listed = built.unused.find((p) => p.page === 1)?.lines.map((l) => l.text) ?? [];
check("a header line is listed", listed.includes("ACME LABS   123 Main St"), JSON.stringify(listed));
check("the patient line is listed", listed.includes("Patient: Alex Doe   DOB: 05/04/1970"));
check("a comment line is listed word for word", listed.includes("Comment: sample sat 6 hours before spin"));
check("page furniture is listed too", listed.includes("Page 1 of 1"));
check("result rows are not listed", !listed.some((l) => /^(Sodium|Potassium)\b/.test(l)));
check("blank lines are not listed", !listed.some((l) => !l.trim()));
// The harness puts 4 header lines above the given ones, so the last line is line 11 of the page.
check("line numbers are the page's own, from 1", built.unused[0]?.lines[0]?.n === 1 && built.unused[0]?.lines.at(-1)?.n === 11, JSON.stringify(built.unused[0]?.lines.map((l) => l.n)));
const other = run([
  pg(page),
  {
    lines: ["Patient: Jane Roe   DOB: 02/03/1981", "Sodium              139       135-145     mmol/L"],
    rows: [{ test: "Sodium", value: "139", range: "135-145", unit: "mmol/L" }],
    name: "Jane Roe",
    dob: "1981-02-03",
  },
]);
// Since the final round a page left out as another patient's is listed in full, marked as left out, and needs its own tick.
const leftOut = other.unused.find((p) => p.page === 2);
check(
  "a left-out page is listed in full and marked as left out",
  other.pages.find((p) => p.n === 2)?.status !== "ok" && Boolean(leftOut?.leftOut) && leftOut!.lines.some((l) => l.text.startsWith("Sodium")),
);

// ---------- The server: tick, who and when, approval, a new read clears it ----------
async function server() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lab-lines-"));
  const app = process.cwd();
  for (const d of ["config", "test-data", "node_modules"]) fs.symlinkSync(path.join(app, d), path.join(tmp, d));
  const keep = { cwd: process.cwd(), key: process.env.SULLY_API_KEY };
  process.chdir(tmp);
  delete process.env.SULLY_API_KEY;
  try {
    const { DATA_DIR } = await import("../lib/config");
    // Never touch the app's own data folder.
    if (!DATA_DIR.startsWith(fs.realpathSync(tmp)) && !DATA_DIR.startsWith(tmp)) throw new Error(`the data folder is not the scratch copy (${DATA_DIR})`);
    const { saveReport, getReport } = await import("../lib/store");
    const { loadSample } = await import("../lib/samples");
    const { claim, runRead, markLinesRead, approve, setOverride } = await import("../lib/pipeline");
    const { approvalBlockers, linesKey, linesToRead, undecided } = await import("../lib/status");
    const loaded = (await loadSample("03-unit-mismatch"))!;
    const now = new Date().toISOString();
    const report: Report = {
      id: "0f0e0d0c-0b0a-4908-8706-050403020100",
      createdAt: now,
      updatedAt: now,
      demo: true,
      provider: { id: "p1", name: "Dr. Test", credentials: "MD", specialty: "Family medicine" },
      patient: loaded.sample.patient,
      title: loaded.sample.title,
      pages: loaded.pages,
      sample: loaded.sample.slug,
      sourceName: "test",
      read: { status: "idle" },
      letterStep: { status: "idle" },
      calls: [],
    };
    await saveReport(report, loaded.images);
    await claim(report.id, "read");
    let r = (await runRead(report.id))!;
    const unused = r.analysis?.unused ?? [];
    check("a read stores the lines the app did not use", unused.length > 0 && unused.some((p) => p.lines.length > 0));
    check(
      "demo mode made no live call",
      r.calls.every((c) => c.demo),
    );
    const pages = linesToRead(r);
    check("every page with such lines must be ticked", pages.length === unused.filter((p) => p.lines.length).length);
    check(
      "approval names the pages to read",
      approvalBlockers(r).some((b) => b.startsWith("Read the lines the app did not use")),
    );
    for (const x of undecided(r)) r = (await setOverride(report.id, x.id, { status: x.status === "look" ? "high" : x.status, reason: "checked the page", by: "Dr. Test" })).report;
    const p1 = unused.find((p) => p.lines.length)!;
    const stale = await markLinesRead(report.id, "Dr. Test", p1.page, true, "00000000");
    check("a tick on lines the person did not see is refused", "error" in stale);
    const blocked = await approve(report.id, "Dr. Test");
    check("the server refuses approval before the ticks", "error" in blocked && /lines the app did not use/.test(blocked.error), JSON.stringify(blocked).slice(0, 200));
    for (const p of unused.filter((x) => x.lines.length)) {
      const out = await markLinesRead(report.id, "Dr. Test", p.page, true, linesKey(p));
      check(`page ${p.page} tick is recorded`, !("error" in out));
    }
    r = (await getReport(report.id))!;
    const tick = r.linesRead?.[String(p1.page)];
    check("the tick records who and when", tick?.by === "Dr. Test" && Boolean(tick?.at && !Number.isNaN(Date.parse(tick.at))));
    check("no page is left to read", linesToRead(r).length === 0);
    check("the lines blocker is gone", !approvalBlockers(r).some((b) => b.startsWith("Read the lines")), approvalBlockers(r).join(" | "));
    const untick = await markLinesRead(report.id, "Dr. Test", p1.page, false, linesKey(p1));
    check("unticking a page puts it back on the list", !("error" in untick) && linesToRead(untick).includes(p1.page));
    await markLinesRead(report.id, "Dr. Test", p1.page, true, linesKey(p1));
    await claim(report.id, "read");
    r = (await runRead(report.id))!;
    check("a new read clears every tick", !r.linesRead && linesToRead(r).length > 0);
    check("a new read clears the approval", !r.approved);
    const old = { ...r, analysis: { ...r.analysis!, unused: undefined } };
    check(
      "a read from before the list must be read again",
      approvalBlockers(old).some((b) => b.startsWith("Read the report again")),
    );
  } finally {
    process.chdir(keep.cwd);
    if (keep.key !== undefined) process.env.SULLY_API_KEY = keep.key;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

server()
  .catch((err) => {
    fail++;
    console.log(`FAIL  server test threw: ${err instanceof Error ? err.stack : String(err)}`);
  })
  .finally(() => {
    console.log(`lines: ${pass} of ${pass + fail} passed`);
    process.exit(fail ? 1 : 0);
  });
