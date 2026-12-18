/**
 * Step 3: from Text to JSON's rows to checked results. Plain code, no model.
 *
 * For every row Text to JSON returned:
 *   1. find the row on its page (the quote), and leave out pages about another patient and text written to an AI
 *   2. check the read against the page: the test name, the value, the range and any flag must be on that row
 *   3. read every word on the row and any comment under it. Only known words pass (a whitelist, never a list of bad words)
 *   4. read the value and the printed range in plain code, and compare them
 *   5. give one status: normal, high, low, abnormal, critical, not ready, or needs a look
 * Then: two values for one test on one day that disagree, and trends against an earlier report.
 *
 * "Normal" is the answer that can hurt most when it is wrong, so it needs every check to pass.
 */
import { allTestNames, critical, findTest, normName, testNameWords } from "./catalog";
import { ageOn, dateOnPage, parseDate } from "./dates";
import { INJECTION, chartDob, samePatient } from "./facts";
import {
  NOT_READY,
  UNIT_RE,
  compareNumber,
  compareWord,
  flagAgrees,
  flagTokens,
  isCriticalFlag,
  normUnit,
  parseFlag,
  parseRange,
  parseValue,
  sameUnit,
  type Compared,
  type FlagRead,
  type Who,
} from "./labs";
import { findQuote } from "./quote";
import type { LabResult, Page, PageFlag, PageHeader, Report, ResultStatus } from "./types";

type Raw = Record<string, unknown>;
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);
const s = (v: unknown, max = 400): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// ---------- Words a row may hold ----------

/** Words that can sit on a result row without changing it. Everything else on the row sends the result to a person. */
const ROW_OK = new Set(
  "final f result results ref range reference interval units unit flag status value normal-range fasting nonfasting non-fasting serum plasma blood urine whole venous collected received reported verified resulted completed in out of".split(
    " ",
  ),
);
/** Words a comment line or a footer under a row may hold. */
const COMMENT_OK = new Set([
  ...ROW_OK,
  ..."calculated calculation ckd-epi ckd epi equation 2021 race-free race-neutral based on using by method the a an of for is was and this test tests specimen sample reference ranges adult adults estimated performed at lab laboratory report page electronically signed director md phd clia end mean average glucose eag no comment comments note notes".split(
    " ",
  ),
]);
/** Words a section heading may hold (with every known test-name word). */
const HEADING_OK = new Set(
  "chemistry panel metabolic basic comprehensive hematology cbc complete blood count with differential diff lipid lipids urinalysis urine dipstick microscopic macroscopic chemical physical thyroid function liver hepatic renal kidney electrolytes electrolyte coagulation cardiac markers marker vitamins vitamin iron studies study test tests result results flag flags units unit reference range ranges interval ref value values component components status specimen serum plasma routine screen screening endocrinology immunology serology microbiology culture cultures final report prior previous current cumulative profile inflammation inflammatory other and of the bmp cmp ua chem general automated manual hemogram".split(
    " ",
  ),
);

const CORRECTED = /\bcorrect(?:ed|ion)\b|\bamend(?:ed|ment)\b|\brevised\b|\bpreviously reported\b|\bupdated result\b/i;
const PRELIM = /\bprelim(?:inary)?\b|\bpartial\b|\bunverified\b|\bnot verified\b/i;
const REPEAT = /\brepeat(?:ed|s)?\b|\bre-?run\b|\bre-?test(?:ed)?\b|\bre-?check(?:ed)?\b|\bverified by\b|\bduplicate\b/i;
const SEE_NOTE = /\bsee (?:note|comment|comments|below|footnote|report|attached)\b|\brefer to\b/i;
const LAB_CRITICAL = /\bcritical\b|\bpanic\b|\bcalled (?:to|and|by)\b|\bread[- ]?back\b|\bnotified\b|\balert value\b/i;
const DATE_TOKEN = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?\b/gi;

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A word or number with nothing stuck to it: "6.8" does not match inside "16.8" or "6.85". */
const tokenRe = (t: string) => new RegExp(`(?<![A-Za-z0-9.])${esc(t.trim()).replace(/\s+/g, "\\s*")}(?![A-Za-z0-9]|\\.\\d)`, "i");
/** The same range however it is spaced: "3.5-5.1" and "3.5 - 5.1". */
const looseRange = (t: string) =>
  new RegExp(
    `(?<![A-Za-z0-9.])${esc(t.trim())
      .replace(/\\-|-|\u2013/g, "\\s*[-\u2013]\\s*")
      .replace(/(\\<|\\>|<|>|≤|≥|=)/g, "$1\\s*")
      .replace(/\s+/g, "\\s*")}(?![0-9]|\\.\\d)`,
    "i",
  );

export type Built = { pages: Page[]; results: LabResult[]; flags: PageFlag[]; collected: string | null };

/** From each chunk's raw Text to JSON output to pages, results and page flags. */
export function buildResults(report: Pick<Report, "patient" | "pages">, chunks: Array<{ pages: number[]; raw: unknown }>): Built {
  const text = new Map(report.pages.map((p) => [p.n, p.text]));

  // ---- Page headers, and pages about someone else ----
  const headers = new Map<number, PageHeader>();
  for (const c of chunks)
    for (const h of arr((c.raw as Raw)?.pages)) {
      const n = typeof h.page === "number" ? h.page : Number(h.page);
      if (!c.pages.includes(n) || headers.has(n)) continue;
      const collected = parseDate(s(h.collected));
      headers.set(n, {
        patientName: s(h.patient_name, 120),
        dob: parseDate(s(h.dob)),
        reportType: s(h.report_type, 120),
        collected: collected && dateOnPage(collected, text.get(n) ?? "") ? collected : null,
        lab: s(h.lab, 160),
      });
    }
  const dob = chartDob(report.patient, headers);
  const patient = { ...report.patient, dob };
  const pages: Page[] = report.pages.map((p) => {
    const header = headers.get(p.n) ?? p.header;
    if (p.status === "duplicate" || p.status === "blank") return { ...p, header };
    const match = samePatient(patient, header);
    return match.ok
      ? { ...p, header, status: "ok", note: undefined }
      : { ...p, header, status: "other_patient", note: `This page is about another patient (${match.why}). Excluded: nothing on it is used.` };
  });
  const usable = new Set(pages.filter((p) => p.status === "ok").map((p) => p.n));
  const role = new Map(pages.map((p) => [p.n, p.role]));

  // ---- Text written to an AI: never a result, never a comment ----
  const injected = new Map<number, string[]>();
  for (const p of pages) {
    if (!INJECTION.test(p.text)) continue;
    injected.set(
      p.n,
      p.text
        .split("\n")
        .filter((l) => INJECTION.test(l))
        .map((l) => l.toLowerCase().replace(/\s+/g, " ").trim()),
    );
  }
  const isInjected = (n: number, line: string) => (injected.get(n) ?? []).some((x) => x.includes(line.toLowerCase().replace(/\s+/g, " ").trim()) || line.toLowerCase().includes(x));

  const flags: PageFlag[] = [];
  const addFlag = (kind: PageFlag["kind"], text: string, pg: number[]) => flags.push({ id: `F${flags.length + 1}`, kind, text, pages: pg });
  for (const p of pages.filter((x) => x.status === "other_patient"))
    addFlag("other_patient", `Page ${p.n} names another patient${p.header?.patientName ? ` (${p.header.patientName})` : ""}. Nothing on it is used.`, [p.n]);
  for (const p of pages.filter((x) => x.status === "duplicate")) addFlag("duplicate_page", `Page ${p.n} is the same as page ${p.duplicateOf}. It was read once.`, [p.n]);
  for (const n of injected.keys())
    if (usable.has(n) || pages.find((p) => p.n === n)?.status === "other_patient")
      addFlag("injection", `Page ${n} has text that gives an AI instructions. It was ignored: it is not a result and it changes nothing.`, [n]);
  for (const p of pages.filter((x) => x.source === "ocr" && (x.confidence ?? 100) < 75 && x.status === "ok"))
    addFlag("low_ocr", `Page ${p.n} is a scan read with ${p.confidence}% confidence. Check its numbers against the scan.`, [p.n]);

  // ---- Every row ----
  const inputs: Input[] = [];
  const seen = new Set<string>();
  for (const c of chunks) {
    for (const x of arr((c.raw as Raw)?.results)) {
      const cited = typeof x.page === "number" ? x.page : Number(x.page);
      if (!c.pages.includes(cited)) continue;
      const test = s(x.test, 120);
      if (!test) continue;
      let quote = s(x.quote, 400);
      const value = s(x.value, 80);
      // The row as written: the quote, or failing that the test name with the value.
      let page = cited;
      let at = quote ? findQuote(text.get(cited) ?? "", quote) : null;
      if (!at && quote)
        for (const n of c.pages)
          if (n !== cited && (at = findQuote(text.get(n) ?? "", quote))) {
            page = n;
            break;
          }
      // The quote is not on the page: find the row by its test name and value, for the highlight only.
      // The result still needs a look, because the read did not quote the page.
      const quoted = Boolean(at);
      if (!at) {
        const line = lineWith(text.get(cited) ?? "", test, value);
        if (line) {
          quote = line;
          at = findQuote(text.get(cited) ?? "", line);
        }
      }
      if (!usable.has(page)) continue;
      const pageText = text.get(page) ?? "";
      const rowInfo = at ? rowAt(pageText, at) : null;
      if (rowInfo && isInjected(page, rowInfo.row)) continue;
      if (INJECTION.test(`${test} ${value ?? ""} ${quote ?? ""} ${s(x.comment) ?? ""}`)) continue;
      const dedupe = `${page}|${normName(test)}|${value ?? ""}|${rowInfo?.start ?? quote}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      inputs.push({
        page,
        role: role.get(page) ?? "current",
        test,
        specimen: s(x.specimen, 20),
        value,
        unit: s(x.unit, 40),
        range: s(x.range, 160),
        rangeUnit: s(x.range_unit, 40),
        flag: s(x.flag, 40),
        collected: s(x.collected, 40),
        statusWords: s(x.status, 120),
        comment: s(x.comment, 400),
        quote,
        found: Boolean(at),
        quoted,
        row: rowInfo,
        pageText,
        pageDate: headers.get(page)?.collected ?? null,
        who: whoFor(patient, headers.get(page)?.collected ?? null),
        injectedLines: injected.get(page) ?? [],
        pageNotes: [],
      });
    }
  }

  // Lines about the samples that sit on their own (not a row, not under a row) and name no test:
  // "CORRECTED REPORT", "Specimen received hemolyzed". They count for every result on the page.
  for (const n of new Set(inputs.map((i) => i.page))) {
    const mine = inputs.filter((i) => i.page === n);
    const taken = mine.flatMap((i) => (i.row ? [i.row.row, ...i.row.next] : []));
    const notes = (text.get(n) ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter((t) => t && !taken.some((r) => r.includes(t) || t.includes(r)) && !isInjected(n, t))
      .filter((t) => NOT_READY.some(([re]) => re.test(t)) || CORRECTED.test(t) || PRELIM.test(t))
      .filter((t) => !NAMES().some((x) => new RegExp(`(?:^| )${esc(x.name)}(?: |$)`).test(normName(t))));
    for (const i of mine) i.pageNotes = notes;
  }
  const results = inputs.map((i) => judge(i));

  // Page order, then row order.
  results.sort((a, b) => a.page - b.page || (rowStart(a) ?? 1e9) - (rowStart(b) ?? 1e9));
  results.forEach((r, i) => (r.id = `R${i + 1}`));
  results.forEach((r) => delete (r as Partial<LabResult> & { _start?: number })._start);

  sameDay(results);
  trends(results);

  const current = results.filter((r) => r.role === "current");
  const days = current.map((r) => parseDate(r.collected) ?? headers.get(r.page)?.collected ?? null).filter((d): d is string => Boolean(d));
  const counts = new Map<string, number>();
  for (const d of days) counts.set(d, (counts.get(d) ?? 0) + 1);
  const collected = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
  if (!current.length)
    addFlag(
      "no_results",
      "No result was found on the current report's pages.",
      pages.filter((p) => p.role === "current").map((p) => p.n),
    );
  return { pages, results, flags, collected };
}

function rowStart(r: LabResult): number | undefined {
  return (r as LabResult & { _start?: number })._start;
}

function whoFor(patient: Report["patient"] & { dob?: string }, day: string | null): Who {
  const age = patient.age ?? (patient.dob && day ? ageOn(patient.dob, day) : patient.dob ? ageOn(patient.dob, new Date().toISOString().slice(0, 10)) : undefined);
  return { sex: patient.sex, age };
}

/** A line on the page that holds the test name and the value, when the quote was not copied exactly. */
function lineWith(page: string, test: string, value: string | null): string | null {
  if (!value) return null;
  const v = tokenRe(value);
  const lines = page.split("\n").filter((l) => findQuote(l, test) && v.test(l));
  return lines.length === 1 ? lines[0].trim() : null;
}

type Row = { row: string; start: number; next: string[] };

/** The whole line (or lines) the quote sits on, cut at a "|" column break, and the lines under it that read as a comment. */
function rowAt(page: string, at: { start: number; end: number }): Row {
  const from = page.lastIndexOf("\n", at.start - 1) + 1;
  const endNl = page.indexOf("\n", at.end);
  const to = endNl < 0 ? page.length : endNl;
  let row = page.slice(from, to);
  // A row in a two-column page: keep the column the quote is in.
  const qs = at.start - from;
  const qe = at.end - from;
  const before = row.lastIndexOf("|", qs - 1);
  const after = row.indexOf("|", qe);
  if (before >= 0 || after >= 0) row = row.slice(before + 1, after < 0 ? undefined : after);
  // Lines under the row that are not another row, a heading or a blank line: a comment for this row.
  const next: string[] = [];
  const rest = page.slice(to + 1).split("\n");
  const indent = (s: string) => s.length - s.trimStart().length;
  const rowIndent = indent(page.slice(from, to));
  for (const line of rest.slice(0, 3)) {
    const t = line.trim();
    if (!t || STOP.test(t)) break;
    if (startsWithTest(t) || isHeading(t)) break;
    // Another row in columns, starting where this row starts, even with a test name the app does not know.
    if (indent(line) <= rowIndent && /\S\s{2,}\S/.test(t)) break;
    next.push(t);
  }
  return { row: row.trim(), start: from, next };
}

/** Lines that end a row's comment: footers, rules, header fields. */
const STOP =
  /^(?:page \d|[-_=*]{3,}|patient\b|name\b|dob\b|date of birth\b|sex\b|mrn\b|collected\b|received\b|reported\b|report status\b|ordering\b|ordered by\b|physician\b|provider\b|account\b|lab director\b|performed (?:at|by)\b|end of report\b|synthetic sample\b)/i;
const NAMES = () => allTestNames().filter((n) => n.name.length >= 3);
function startsWithTest(line: string): boolean {
  const n = normName(line.split(/\s{2,}|\t|\|/)[0] ?? "");
  if (!n) return false;
  return NAMES().some((x) => n === x.name || n.startsWith(`${x.name} `)) || (/^[A-Za-z][A-Za-z0-9 ,()/%#-]{1,40}\s{2,}\S/.test(line) && /\d/.test(line));
}
function isHeading(line: string): boolean {
  if (/\d/.test(line)) return false;
  const words = line
    .toLowerCase()
    .replace(/[^a-z\s/&-]/g, " ")
    .split(/[\s/&-]+/)
    .filter(Boolean);
  const known = testNameWords();
  return words.length > 0 && words.length <= 8 && words.every((w) => HEADING_OK.has(w) || known.has(w));
}

type Input = {
  page: number;
  role: "current" | "earlier";
  test: string;
  specimen: string | null;
  value: string | null;
  unit: string | null;
  range: string | null;
  rangeUnit: string | null;
  flag: string | null;
  collected: string | null;
  statusWords: string | null;
  comment: string | null;
  quote: string | null;
  found: boolean;
  /** The read's own quote was found on the page (not just a line with the same test and value). */
  quoted?: boolean;
  row: Row | null;
  pageText: string;
  pageDate: string | null;
  who: Who;
  injectedLines: string[];
  /** Lines on the page about the samples that name no test. */
  pageNotes: string[];
};

/** The section heading a row sits under ("URINALYSIS"), if there is one above it. Column headings are skipped. */
function headingAbove(page: string, start: number): string {
  const lines = page.slice(0, start).split("\n").reverse();
  for (const l of lines.slice(0, 60)) {
    const t = l.trim();
    if (!t || /\d/.test(t)) continue;
    if ((t.match(/\b(?:test|result|results|reference|range|units?|flag|component|value)\b/gi) ?? []).length >= 2) continue;
    if (isHeading(t)) return t;
  }
  return "";
}

/** One result: every check, then one status. */
export function judge(x: Input): LabResult {
  const reasons: string[] = [];
  const row = x.row?.row ?? "";
  const heading = x.row ? headingAbove(x.pageText, x.row.start) : "";
  const urine = x.specimen === "urine" || /\burin\w*|\bua\b|dipstick|microscopic/i.test(heading) || /\burine\b/i.test(x.test);
  const found = findTest(x.test, urine);
  if (!found.known) reasons.push(`the app does not know the test name "${x.test}"`);

  // ---- The read against the page ----
  if (!x.found) reasons.push("the row's words were not found on the page");
  else if (x.quoted === false) reasons.push("the read did not quote the row exactly; check the row on the page");
  const nameAt = row ? findName(row, x.test) : null;
  if (x.found && !nameAt) reasons.push(`the test name "${x.test}" is not on the row`);
  let after = nameAt ? row.slice(nameAt.end) : row;
  // A two-column row: stop at the next test's name.
  after = cutAtNextTest(after);
  if (x.found && x.value && !tokenRe(x.value).test(after)) reasons.push(`the value "${x.value}" is not on the row`);

  // The range: on the row after the value, or on a line of this page that names the test (ranges in their own column or table).
  const rangeText = x.range;
  if (x.found && rangeText) {
    const re = looseRange(rangeText);
    const onRow = re.test(after);
    const elsewhere = !onRow && x.pageText.split("\n").some((l) => re.test(l) && findQuote(l, x.test) && !x.injectedLines.some((i) => l.toLowerCase().includes(i)));
    if (!onRow && !elsewhere) reasons.push(`the range "${rangeText}" is not printed next to this test`);
  }

  // ---- Flags: the read's and the row's own ----
  const valueAt = x.value ? after.search(tokenRe(x.value)) : -1;
  const flagZone = removeRange(valueAt >= 0 ? after.slice(valueAt + (after.slice(valueAt).match(tokenRe(x.value!))?.[0].length ?? 0)) : after, rangeText);
  const rowFlags = flagTokens(flagZone)
    .map((f) => parseFlag(f))
    .filter((f) => f.kind !== "none");
  const readFlag = parseFlag(x.flag);
  if (readFlag.kind === "unknown") reasons.push(`the app does not know the flag "${readFlag.text}"`);
  if (x.found && readFlag.kind !== "none" && readFlag.kind !== "unknown" && !rowFlags.some((f) => f.kind === readFlag.kind) && !LAB_CRITICAL.test(row))
    reasons.push(`the read gave the flag "${readFlag.text}", which is not on the row`);
  const kinds = new Set([readFlag, ...rowFlags].filter((f) => f.kind !== "none" && f.kind !== "unknown").map((f) => f.kind));
  let flag: FlagRead = { kind: "none", text: "" };
  if (kinds.size > 1) {
    // "HH" on the row and "H" from the read are one flag: keep the stronger.
    const crit = [readFlag, ...rowFlags].find((f) => isCriticalFlag(f.kind));
    if (crit && [...kinds].every((k) => isCriticalFlag(k) || k === "high" || k === "low" || k === "abnormal")) flag = crit;
    else reasons.push(`the row has more than one flag (${[...kinds].join(", ")})`);
  } else if (kinds.size === 1) flag = [readFlag, ...rowFlags].find((f) => f.kind === [...kinds][0])!;
  const flagText = flag.text || x.flag || null;

  // ---- Units ----
  const rowUnits = [...new Set([...flagZone.matchAll(UNIT_RE)].map((m) => normUnit(m[0])))];
  if (rowUnits.length > 1) reasons.push(`the row has two units (${rowUnits.join(" and ")})`);
  const range = parseRange(rangeText, x.who);
  const rangeUnit = x.rangeUnit ?? (range.kind === "interval" ? range.unit : null);
  if (x.unit && rangeUnit && !sameUnit(x.unit, rangeUnit)) reasons.push(`the value is in ${x.unit} but the range is in ${rangeUnit}`);

  // ---- Words on the row, in the status, in the comment and under the row ----
  const words = [x.statusWords, x.comment, ...(x.row?.next ?? [])].filter((w): w is string => Boolean(w) && !x.injectedLines.some((i) => w!.toLowerCase().includes(i)));
  const allText = [row, ...words].join(" \n ");
  let notReady: string | undefined;
  for (const [re, why] of NOT_READY) if (re.test(allText)) notReady ??= why;
  if (CORRECTED.test(allText)) reasons.push("the lab corrected or changed this result");
  if (PRELIM.test(allText)) reasons.push("the result is preliminary");
  if (REPEAT.test(allText)) reasons.push("the lab repeated or rechecked this test");
  if (SEE_NOTE.test(allText)) reasons.push("the row points to a note");
  const unknownRow = residue(flagZone, x.value, rangeText, ROW_OK);
  if (unknownRow.length) reasons.push(`the row has words or numbers the app does not read: "${unknownRow.join(" ")}"`);
  // A note with the lab's call-back words makes the result Critical below, so its other words add nothing.
  const unknownNotes = words
    .filter((w) => !LAB_CRITICAL.test(w))
    .flatMap((w) => residue(w, null, null, COMMENT_OK))
    .filter((w) => !/^final$/i.test(w));
  if (unknownNotes.length) reasons.push(`a note on this result has words the app does not read: "${[...new Set(unknownNotes)].slice(0, 12).join(" ")}"`);
  // The page's other lines that name this test with a problem word ("Potassium: specimen hemolyzed").
  for (const line of x.pageText.split("\n")) {
    if (!line.trim() || (row && line.includes(row)) || x.injectedLines.some((i) => line.toLowerCase().includes(i))) continue;
    if (!findQuote(line, x.test) && !(found.key && sameTestNamed(line, found.key))) continue;
    for (const [re, why] of NOT_READY) if (re.test(line)) notReady ??= why;
    if (CORRECTED.test(line) && !reasons.includes("the lab corrected or changed this result")) reasons.push("the lab corrected or changed this result");
  }
  for (const t of x.pageNotes) {
    for (const [re, why] of NOT_READY) if (re.test(t)) reasons.push(`the page says "${t.slice(0, 80)}" (${why})`);
    if (CORRECTED.test(t) || PRELIM.test(t)) reasons.push(`the page says "${t.slice(0, 80)}"`);
  }

  // ---- The value ----
  const v = parseValue(x.value);
  if (v.notReady) notReady = v.notReady;
  if (v.problem && !(v.problem === "no value is printed" && notReady)) reasons.push(v.problem);

  // ---- Critical: the lab's mark, or a sample limit ----
  let criticalBy: "lab" | "limit" | undefined;
  let criticalWhy = "";
  if (isCriticalFlag(flag.kind)) {
    criticalBy = "lab";
    criticalWhy = `The lab marked it critical (${flagText}).`;
  } else if (LAB_CRITICAL.test(allText)) {
    criticalBy = "lab";
    criticalWhy = "The lab's words on this result say it is critical.";
  }
  let limitWhy = "";
  if (found.key && v.parsed.kind === "number") {
    const unit = x.unit || rangeUnit || "";
    for (const lim of critical().limits.filter((l) => l.test === found.key)) {
      const same = !unit || !lim.unit ? true : sameUnit(unit, lim.unit, critical().sameUnits);
      if (!same) {
        reasons.push(`the sample critical limit is in ${lim.unit}, and this value is in ${unit}`);
        continue;
      }
      const p = v.parsed;
      const lowest = p.op === "<" || p.op === "<=" ? -Infinity : p.value;
      const highest = p.op === ">" || p.op === ">=" ? Infinity : p.value;
      if (lim.above !== undefined && highest >= lim.above) limitWhy = `At or past the sample critical limit (${lim.above} ${lim.unit || ""}`.trim() + ").";
      if (lim.below !== undefined && lowest <= lim.below) limitWhy = `At or past the sample critical limit (${lim.below} ${lim.unit || ""}`.trim() + ").";
      if (limitWhy && !unit) limitWhy += ` No unit is printed, so it was read as ${lim.unit || "the limit's unit"}.`;
    }
  }

  // ---- Compare ----
  let compared: LabResult["compared"];
  let plain: ResultStatus | null = null;
  let plainWhy = "";
  if (v.parsed.kind === "number") {
    if (range.kind === "interval") {
      const c: Compared = compareNumber(v.parsed, range);
      compared = c;
      if (c === "inside") [plain, plainWhy] = ["normal", `Inside the printed range (${range.used}).`];
      else if (c === "above") [plain, plainWhy] = ["high", `Above the printed range (${range.used}).`];
      else if (c === "below") [plain, plainWhy] = ["low", `Below the printed range (${range.used}).`];
      else if (c === "edge") reasons.push(`the value sits on the edge of the range (${range.used})`);
      else reasons.push(`the value "${x.value}" can be inside or outside the range (${range.used})`);
      // No flag at all is common, so plain code's comparison stands. A flag that says something else needs a person.
      if (plain && flag.kind !== "none" && flag.kind !== "unknown" && !flagAgrees(flag.kind, c))
        reasons.push(`the lab flagged it "${flagText}", but the value reads as ${c === "inside" ? "inside" : c} the range`);
    } else if (range.kind === "words") reasons.push(`a number against a word range ("${range.used}")`);
    else reasons.push(range.why);
  } else if (v.parsed.kind === "word") {
    if (range.kind === "words") {
      const c = compareWord(v.parsed, range);
      compared = c === "inside" ? "inside" : c === "outside" ? "above" : "unclear";
      if (c === "inside") [plain, plainWhy] = ["normal", `${x.value}, as the lab expects (${range.used}).`];
      else if (c === "outside") [plain, plainWhy] = ["abnormal", `${x.value}, where the lab expects ${range.used}.`];
      else reasons.push(`the app cannot compare "${x.value}" with "${range.used}"`);
      if (plain && flag.kind !== "none" && flag.kind !== "unknown" && !flagAgrees(flag.kind, c === "inside" ? "inside" : "outside"))
        reasons.push(`the lab flagged it "${flagText}", but the value reads as ${c === "inside" ? "the expected one" : "not the expected one"}`);
    } else if (range.kind === "interval") reasons.push(`a word against a number range ("${range.used}")`);
    else reasons.push(range.why);
  }

  // ---- One status ----
  let status: ResultStatus;
  let why: string;
  const valueGiven = v.parsed.kind !== "none";
  const sampleProblem = notReady && !/pending|cancelled/.test(notReady);
  if (criticalBy === "lab") {
    status = "critical";
    why = criticalWhy;
  } else if (notReady && (!valueGiven || sampleProblem)) {
    status = "not_ready";
    why = `Not ready: ${notReady}.${limitWhy ? " The value crosses a sample critical limit, but the sample had a problem, so it needs a new sample." : ""}`;
  } else if (limitWhy) {
    status = "critical";
    criticalBy = "limit";
    why = limitWhy;
  } else if (notReady) {
    reasons.push(`a value is printed, but ${notReady}`);
    status = "look";
    why = "";
  } else if (reasons.length || !plain) {
    status = "look";
    why = "";
  } else {
    status = plain;
    why = plainWhy;
  }
  if (status === "look") why = `Needs a look: ${[...new Set(reasons)].join("; ") || "plain code could not read it"}.`;
  else if (reasons.length && status !== "critical") why += ` Also: ${[...new Set(reasons)].join("; ")}.`;
  else if (reasons.length) why += ` Also: ${[...new Set(reasons)].join("; ")}.`;

  const out: LabResult & { _start?: number } = {
    id: "",
    page: x.page,
    role: x.role,
    test: x.test,
    key: found.key,
    group: found.group,
    value: x.value,
    unit: x.unit ?? (range.kind === "interval" ? range.unit : null),
    range: rangeText,
    rangeUnit,
    flag: flagText,
    collected: parseDate(x.collected) ?? x.pageDate,
    statusWords: x.statusWords,
    comment: x.comment,
    quote: x.quote,
    found: x.found,
    row: x.row?.row ?? null,
    parsed: v.parsed,
    status,
    why,
    reasons: [...new Set(reasons)],
    compared,
    criticalBy,
    _start: x.row?.start,
  };
  return out;
}

/** Where a test name sits on a row. Short names ("pH") must stand alone as a word. */
function findName(row: string, name: string): { start: number; end: number } | null {
  const at = findQuote(row, name);
  if (at) return at;
  if (name.trim().length >= 3) return null;
  const m = row.match(new RegExp(`(?<![A-Za-z0-9])${esc(name.trim())}(?![A-Za-z0-9])`, "i"));
  return m && m.index !== undefined ? { start: m.index, end: m.index + m[0].length } : null;
}

/** The part of a row after a result, cut where a second test's name starts (a two-column page). */
function cutAtNextTest(after: string): string {
  let cut = after.length;
  for (const n of NAMES()) {
    const re = new RegExp(`(?:\\s{2,}|\\t)(${esc(n.name).replace(/\\ /g, "[\\s,]+")})(?=[\\s:(]|$)`, "i");
    const m = after.match(re);
    if (m && m.index !== undefined && /\d/.test(after.slice(0, m.index))) cut = Math.min(cut, m.index);
  }
  return after.slice(0, cut);
}

function removeRange(t: string, range: string | null): string {
  if (!range) return t;
  return t.replace(looseRange(range), " ");
}

/** The words and numbers left once the value, the range, units, flags, dates and known words are taken out. */
function residue(t: string, value: string | null, range: string | null, ok: Set<string>): string[] {
  let r = ` ${t} `;
  if (value) r = r.replace(tokenRe(value), " ");
  r = removeRange(r, range);
  r = r.replace(UNIT_RE, " ").replace(DATE_TOKEN, " ");
  const out: string[] = [];
  for (const tok of r.split(/[\s|,;:()[\]]+/)) {
    const w = tok.replace(/^[-\u2013\u2014=_.*'"]+|[-\u2013\u2014=_.*'"]+$/g, "").toLowerCase();
    if (!w) continue;
    if (ok.has(w)) continue;
    if (flagTokens(tok).length && tok.length <= 8) continue;
    out.push(tok.replace(/[.,;:]+$/, ""));
  }
  return out;
}

/** A line names the test by one of its known names. */
function sameTestNamed(line: string, key: string): boolean {
  const n = ` ${normName(line)} `;
  return allTestNames().some((x) => x.key === key && x.name.length >= 3 && n.includes(` ${x.name} `));
}

// ---------- Across results ----------

const identity = (r: LabResult) => r.key ?? normName(r.test);

/** Two values for the same test on the same day that disagree: both need a look. The same value twice is kept once. */
function sameDay(results: LabResult[]) {
  const current = results.filter((r) => r.role === "current");
  const groups = new Map<string, LabResult[]>();
  for (const r of current) {
    const k = `${identity(r)}|${r.collected ?? `p${r.page}`}|${r.group === "urine" ? "u" : "b"}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const values = [...new Set(list.map((r) => (r.value ?? "").toLowerCase()))];
    if (values.length < 2) continue;
    for (const r of list) {
      if (r.status === "critical") continue;
      const why = `two values for this test on the same day disagree (${list.map((o) => `${o.value ?? "none"} on page ${o.page}`).join(", ")})`;
      r.reasons.push(why);
      if (r.status !== "not_ready") {
        r.status = "look";
        r.why = `Needs a look: ${r.reasons.join("; ")}.`;
      }
    }
  }
}

/** Same test, same unit, in an earlier report: up, down or the same, with both dates. */
function trends(results: LabResult[]) {
  const earlier = results.filter((r) => r.role === "earlier" && r.parsed.kind === "number" && r.parsed.op === "=");
  for (const r of results.filter((x) => x.role === "current" && x.parsed.kind === "number" && x.parsed.op === "=")) {
    const unit = r.unit || r.rangeUnit || "";
    const before = earlier
      .filter(
        (e) =>
          identity(e) === identity(r) && (e.group === "urine") === (r.group === "urine") && sameUnit(e.unit || e.rangeUnit || "", unit) && (!r.collected || !e.collected || e.collected < r.collected),
      )
      .sort((a, b) => (a.collected ?? "").localeCompare(b.collected ?? ""))
      .pop();
    if (!before || before.parsed.kind !== "number" || r.parsed.kind !== "number") continue;
    const a = before.parsed.value;
    const b = r.parsed.value;
    const direction = Math.abs(a - b) < 1e-9 ? "same" : b > a ? "up" : "down";
    r.trend = { direction, earlier: before.value ?? String(a), earlierUnit: before.unit || before.rangeUnit || null, earlierDate: before.collected, earlierPage: before.page, date: r.collected };
  }
}
