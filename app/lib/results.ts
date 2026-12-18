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
import { findQuote, normalizeForMatch } from "./quote";
import type { LabResult, Page, PageFlag, PageHeader, Parsed, Report, ResultStatus } from "./types";

type Raw = Record<string, unknown>;
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);
const s = (v: unknown, max = 400): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// ---------- Words a row may hold ----------

/** Words that can sit on a result row without changing it. Everything else on the row sends the result to a person. */
const ROW_OK = new Set("final f ref range reference interval units unit normal-range serum plasma blood whole venous feu ddu".split(" "));
/** Words a comment line or a footer under a row may hold. */
const COMMENT_OK = new Set([
  ...ROW_OK,
  ..."the a an of for and or by at in on to is are was were be with from this that these test tests specimen specimens sample samples urine ranges intervals calculated calculation equation ckd-epi ckd epi 2021 race-free race-neutral based using performed lab laboratory report page comment comments note notes mean average eag".split(
    " ",
  ),
]);
/**
 * Words that are never neutral in a note, even when they are part of a test name ("Glucose, Fasting", "Estimated GFR").
 * A note with any of them sends the results it could refer to to a person.
 */
const NEVER = new Set(
  "flag flags critical crit panic called notified read back readback abnormal high low out result results status interim addendum reissued supersedes superseded updated delta contamination contaminated lipemic lipemia icteric icterus diluted dilution estimated iv heparin clumps clumped fasting non-fasting nonfasting review reviewed random infusion draw drawn unspun".split(
    " ",
  ),
);
/** Words a section heading may hold (with every known test-name word). */
const HEADING_OK = new Set(
  "diabetes monitoring wellness annual special endocrine endocrinology hormone hormones tumor toxicology drug drugs therapeutic anemia summary requested ordered prenatal allergy cardiovascular cardiology heart metabolism bone mineral gas gases arterial infectious disease diseases hepatitis immunoassay chemistry panel metabolic basic comprehensive hematology cbc complete blood count with differential diff lipid lipids urinalysis urine dipstick microscopic macroscopic chemical physical thyroid function liver hepatic renal kidney electrolytes electrolyte coagulation cardiac markers marker vitamins vitamin iron studies study test tests result results flag flags units unit reference range ranges interval ref value values component components status specimen serum plasma routine screen screening endocrinology immunology serology microbiology culture cultures final report prior previous current cumulative profile inflammation inflammatory other and of the bmp cmp ua chem general automated manual hemogram".split(
    " ",
  ),
);

const CORRECTED = /\bcorrect(?:ed|ion)\b|\bamend(?:ed|ment)\b|\brevised\b|\bpreviously reported\b|\bupdated result\b/i;
const PRELIM = /\bprelim(?:inary)?\b|\bpartial\b|\bunverified\b|\bnot verified\b/i;
const REPEAT = /\brepeat(?:ed|s)?\b|\bre-?run\b|\bre-?test(?:ed)?\b|\bre-?check(?:ed)?\b|\bverified by\b|\bduplicate\b/i;
const SEE_NOTE = /\bsee (?:note|comment|comments|below|footnote|report|attached)\b|\brefer to\b/i;
const LAB_CRITICAL = /\bcritical\b|\bpanic\b|\bcalled (?:to|and|by)\b|\bread[- ]?back\b|\bnotified\b|\balert value\b|\bphoned\b|\btelephoned\b|\bby phone\b/i;
/** A critical-range column ("Critical: <2.8 or >6.0") says where the lab's limits are. It does not mark this result critical. */
const CRIT_COLUMN = /\bcrit(?:ical)?(?:\s+(?:range|limits?|values?))?\s*[:=]\s*(?:[<>≤≥]=?\s*)?\d[\d.,]*(?:\s*(?:-|to|or|and|,|\/)\s*(?:[<>≤≥]=?\s*)?\d[\d.,]*)*/gi;
/** A flag legend ("Flags: H=High, L=Low, HH/LL=Critical") explains the flags. It marks nothing. */
function isLegend(t: string): boolean {
  const label = t.match(/^\s*(?:flags?|flag legend|legend|key|abbreviations?)\s*[:=]\s*/i);
  const parts = t
    .slice(label ? label[0].length : 0)
    .split(/[,;]|\s{2,}/)
    .map((x) => x.trim())
    .filter(Boolean);
  // Every part must define a flag as a flag meaning, and nothing else: "Comment: K=falsely high" is a note, not a legend.
  const def = /^[A-Z!*<>↑↓]{1,3}(?:\/[A-Z!*<>↑↓]{1,3})*\s*=\s*(?:(?:critical(?:ly)?|very|panic)\s+)?(?:high|low|abnormal|normal|critical|panic|alert)(?:\s+(?:high|low|value|result))?\.?$/i;
  return parts.length >= (label ? 1 : 2) && parts.every((x) => def.test(x));
}
/** Does this text say a result is critical: the lab's words, or a critical flag standing on its own? */
export function saysCritical(t: string): boolean {
  if (!t.trim() || isLegend(t)) return false;
  const u = t.replace(CRIT_COLUMN, " ");
  return LAB_CRITICAL.test(u) || flagTokens(u).some((f) => isCriticalFlag(parseFlag(f).kind));
}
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
  const otherOn = new Map<number, string>();
  const pages: Page[] = report.pages.map((p) => {
    const header = headers.get(p.n) ?? p.header;
    if (p.status === "duplicate" || p.status === "blank") return { ...p, header };
    const match = samePatient(patient, header);
    // A name or date of birth for someone else anywhere on the page, not just in its header, leaves the page out.
    const other = match.ok ? otherPatientOnPage(p.text, patient) : null;
    if (other) {
      otherOn.set(p.n, other);
      return { ...p, header, status: "other_patient", note: `This page names another patient (${other}). Excluded: nothing on it is used.` };
    }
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

  const flags: PageFlag[] = [];
  const addFlag = (kind: PageFlag["kind"], text: string, pg: number[]) => flags.push({ id: `F${flags.length + 1}`, kind, text, pages: pg });
  for (const p of pages.filter((x) => x.status === "other_patient"))
    addFlag("other_patient", `Page ${p.n} names another patient${otherOn.has(p.n) ? ` (${otherOn.get(p.n)})` : p.header?.patientName ? ` (${p.header.patientName})` : ""}. Nothing on it is used.`, [
      p.n,
    ]);
  for (const p of pages.filter((x) => x.status === "duplicate")) addFlag("duplicate_page", `Page ${p.n} is the same as page ${p.duplicateOf}. It was read once.`, [p.n]);
  for (const n of injected.keys())
    if (usable.has(n) || pages.find((p) => p.n === n)?.status === "other_patient")
      addFlag("injection", `Page ${n} has text that gives an AI instructions. It was not followed, and the results it could be about need a look.`, [n]);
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
      // A "result" the read made out of text aimed at an AI, with no known test name, is not a result. The line itself is
      // still read below as a note on the page, so the results it could be about need a look. A known test's row is never dropped.
      if (!findTest(test, false).known && INJECTION.test(`${test} ${value ?? ""} ${rowInfo?.row ?? quote ?? ""} ${s(x.comment) ?? ""}`)) continue;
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
      .filter((t) => t && !taken.some((r) => r.includes(t) || t.includes(r)))
      .filter((t) => NOT_READY.some(([re]) => re.test(t)) || CORRECTED.test(t) || PRELIM.test(t))
      .filter((t) => !NAMES().some((x) => new RegExp(`(?:^| )${esc(x.name)}(?: |$)`).test(normName(t))));
    for (const i of mine) i.pageNotes = notes;
  }
  const results = inputs.map((i) => judge(i));

  // Every line of every usable page: notes, unread rows, other text.
  for (const p of pages.filter((x) => usable.has(x.n))) {
    const mine = results.filter((r) => r.page === p.n);
    const { added, unread } = auditPage(p.n, p.text, mine, whoFor(patient, headers.get(p.n)?.collected ?? null), headers.get(p.n)?.lab ?? null, p.role);
    for (const r of added) r.collected = headers.get(p.n)?.collected ?? null;
    results.push(...added);
    if (unread.length)
      addFlag(
        "unread_row",
        `Page ${p.n} has ${unread.length === 1 ? "a row" : `${unread.length} rows`} the read did not return: ${unread.map((u) => `"${u.slice(0, 60)}"`).join(", ")}. Plain code added ${unread.length === 1 ? "it" : "them"} to the results for a person to check.`,
        [p.n],
      );
  }

  // Page order, then row order.
  results.sort((a, b) => a.page - b.page || (rowStart(a) ?? 1e9) - (rowStart(b) ?? 1e9));
  results.forEach((r, i) => (r.id = `R${i + 1}`));
  for (const r of results) for (const k of ["_start", "_line", "_col0", "_col1", "_rangeLine", "_printed", "_clean"] as const) delete hid(r)[k];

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

/** What plain code keeps about each result while it checks the page: where its row is, and which part of the line it used. */
type Hidden = { _start?: number; _line?: number; _col0?: number; _col1?: number; _rangeLine?: number; _printed?: string; _clean?: boolean };
const hid = (r: LabResult) => r as LabResult & Hidden;
function rowStart(r: LabResult): number | undefined {
  return hid(r)._start;
}

/** A patient name or date of birth printed in a field anywhere on the page that is not this patient's. */
function otherPatientOnPage(text: string, patient: Report["patient"] & { dob?: string }): string | null {
  for (const line of text.split("\n")) {
    for (const m of line.matchAll(
      /(?:^\s*(?:patient(?:\s+name)?|pt(?:\s+name)?|name)|(?:\s{2,}|\|\s*|\s)(?:patient(?:\s+name)?|pt(?:\s+name)?))\s*:\s*([A-Za-z][A-Za-z ,.'-]*?)(?=\s{2,}|\s+(?:dob|d\.o\.b|date of birth|sex|gender|age|mrn|id|acct|account)\b|\s*$)/gi,
    )) {
      const name = m[1].trim();
      if (name && !samePatient({ name: patient.name } as Report["patient"], { patientName: name, dob: null } as PageHeader).ok) return `name ${name}`;
    }
    for (const m of line.matchAll(/(?:^|\s)(?:dob|d\.o\.b\.?|date of birth|birth ?date)\s*:?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2})/gi)) {
      const d = parseDate(m[1]);
      if (d && patient.dob && d !== patient.dob) return `date of birth ${m[1]}`;
    }
  }
  return null;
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

type Row = { row: string; start: number; next: string[]; line: number; col0: number; col1: number };

/** The whole line (or lines) the quote sits on, cut at a "|" column break, and the lines under it that read as a comment. */
function rowAt(page: string, at: { start: number; end: number }): Row {
  const from = page.lastIndexOf("\n", at.start - 1) + 1;
  const endNl = page.indexOf("\n", at.end);
  const to = endNl < 0 ? page.length : endNl;
  let row = page.slice(from, to);
  const full = row.length;
  // A row in a two-column page: keep the column the quote is in.
  const qs = at.start - from;
  const qe = at.end - from;
  const before = row.lastIndexOf("|", qs - 1);
  const after = row.indexOf("|", qe);
  if (before >= 0 || after >= 0) row = row.slice(before + 1, after < 0 ? undefined : after);
  const col0 = before + 1 + (row.length - row.trimStart().length);
  const col1 = after < 0 ? full : after;
  const line = page.slice(0, from).split("\n").length - 1;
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
  return { row: row.trim(), start: from, next, line, col0, col1 };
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

/**
 * The section heading a row sits under ("URINALYSIS"), if there is one above it. Column headings are skipped.
 * Any section heading ends a section, including one with a date ("CHEMISTRY 11/20/2026") or a note in brackets ("CBC (5-part diff)").
 */
function headingAbove(page: string, start: number): string {
  const lines = page.slice(0, start).split("\n").reverse();
  for (const l of lines.slice(0, 60)) {
    const t = l.trim();
    if (!t) continue;
    const bare = headingText(t);
    if (!bare || /\d/.test(bare)) continue;
    if (isColumnHeader(bare)) continue;
    if (isHeading(bare)) return t;
  }
  return "";
}

/** A line without its dates, times and bracketed notes: what is left of a heading like "CHEMISTRY 11/20/2026". */
function headingText(t: string): string {
  return t
    .replace(DATE_TOKEN, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[*=#~]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Column headings: "Test  Result  Flag  Reference Range  Units". */
const COLUMN_WORDS = new Set(
  "your standard expected lab's test tests name result results flag flags units unit reference ref range ranges interval intervals value values component components analyte current previous prior date dates normal in out of lab site specimen status and".split(
    " ",
  ),
);
const COLUMN_CORE = /\b(?:test|result|results|flag|units?|reference|range|interval|value|component|analyte)\b/gi;
function isColumnHeader(t: string): boolean {
  const words = t
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.length >= 2 && words.every((w) => COLUMN_WORDS.has(w)) && (t.match(COLUMN_CORE) ?? []).length >= 2;
}

/** Where the test name's column ends on a row: at a column gap, a colon, or the first number after it. */
function nameColumnEnd(row: string, from: number): number {
  const rest = row.slice(from);
  const m = rest.match(/\s{2,}|\t|\||:(?=\s|$)|\s(?=(?:[<>≤≥]=?\s*)?-?\d[\d,]*(?:\.\d+)?(?:[\s*\-\u2013]|$))/);
  return m && m.index !== undefined ? from + m.index : row.length;
}

/**
 * A separate reference block ("REFERENCE INTERVALS" with one line per test): the line that prints exactly this
 * test's name and exactly this range, with nothing else but a unit. Any other line is not this test's range.
 */
function rangeBlockLine(page: string, printed: string, range: string): number | undefined {
  const lines = page.split("\n");
  const head = lines.findIndex((l) => /^\s*(?:reference|normal)\s+(?:intervals?|ranges?|values?)\b/i.test(l));
  if (head < 0) return undefined;
  const want = normName(printed);
  const re = looseRange(range);
  for (let i = head + 1; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(.+?)\s*(?:\.{2,}\s*|\s{2,}|:\s*)(\S.*?)\s*$/);
    if (!m || normName(m[1]) !== want) continue;
    const r = m[2].match(re);
    if (!r || r.index !== 0) continue;
    if (!m[2].slice(r[0].length).replace(UNIT_RE, " ").trim()) return i;
  }
  return undefined;
}

/** A value against the sample critical limits in its own unit. With no unit printed, the test's first limit (the usual US unit) is used. */
function pastLimit(key: string, p: Extract<Parsed, { kind: "number" }>, unit: string, hint?: number): { why: string; noUnit?: string } {
  const all = critical().limits.filter((l) => l.test === key);
  if (!all.length) return { why: "" };
  // With no unit printed, the printed range says which scale the value is on: hemoglobin 65 against 120-160 is in g/L.
  let first = all[0].unit;
  if (!unit && hint && hint > 0) {
    const scale = (u: string) => {
      const ls = all.filter((l) => l.unit === u).flatMap((l) => [l.below, l.above].filter((x): x is number => x !== undefined && x > 0));
      return ls.length ? Math.abs(Math.log10(hint) - ls.reduce((a, x) => a + Math.log10(x), 0) / ls.length) : Infinity;
    };
    first = [...new Set(all.map((l) => l.unit))].sort((a, b) => scale(a) - scale(b))[0];
  }
  // Some units are the same for most tests but not for this one: for calcium, 1 mmol/L is 2 mEq/L.
  const off = (critical().notSame?.[key] ?? []).map((u) => u.toLowerCase());
  const groups = critical().sameUnits.map((g) => g.filter((u) => !off.includes(u.toLowerCase())));
  const use = unit ? all.filter((l) => !l.unit || sameUnit(unit, l.unit, groups)) : all.filter((l) => l.unit === first);
  if (!use.length) return { why: "", noUnit: `there is no sample critical limit in ${unit} for this test` };
  const lowest = p.op === "<" || p.op === "<=" ? -Infinity : p.value;
  const highest = p.op === ">" || p.op === ">=" ? Infinity : p.value;
  let why = "";
  for (const lim of use) {
    if (lim.above !== undefined && highest >= lim.above) why = `At or past the sample critical limit (${lim.above} ${lim.unit || ""}`.trim() + ").";
    if (lim.below !== undefined && lowest <= lim.below) why = `At or past the sample critical limit (${lim.below} ${lim.unit || ""}`.trim() + ").";
  }
  if (why && !unit && first) why += ` No unit is printed, so it was read as ${first}${first === all[0].unit ? "" : ", from the scale of the printed range"}.`;
  return { why };
}

/** The middle of a printed range, to tell which scale a value with no unit is on. */
function rangeMid(r: ReturnType<typeof parseRange>): number | undefined {
  if (r.kind !== "interval") return undefined;
  const lo = r.low ?? undefined;
  const hi = r.high ?? undefined;
  if (lo !== undefined && hi !== undefined && lo > 0) return Math.sqrt(lo * hi);
  return hi ?? lo ?? undefined;
}

/** The words of a note that are not neutral. Test names are neutral, but never a word like "fasting" or "estimated". */
function noteResidue(t: string, who: Who): string[] {
  const names = testNameWords();
  return residue(t, null, null, COMMENT_OK).filter((w) => {
    const k = w.toLowerCase().replace(/[.,;:!?'"]+$/g, "");
    if (!k) return false;
    if (NEVER.has(k)) return true;
    if ((k === "adult" || k === "adults") && (who.age ?? 0) >= 18) return false;
    return !names.has(k);
  });
}

/** One result: every check, then one status. */
export function judge(x: Input): LabResult {
  const reasons: string[] = [];
  const row = x.row?.row ?? "";
  const heading = x.row ? headingAbove(x.pageText, x.row.start) : "";

  // ---- The test name as the row prints it ----
  // The name column runs from the name the read gave to the end of its column. A name with anything more
  // ("Glucose, CSF", "PSA, Free", "Potassium (repeat)", "Potassium†") is another test, unless the list knows it by that exact name.
  const nameAt = row ? findName(row, x.test) : null;
  // The name column also ends where the read's value starts ("PT CANCELLED 11.0-13.5" in a one-space fax layout).
  const stops = [x.value, x.statusWords?.split(/\s+/)[0]].filter((w): w is string => Boolean(w && w.trim()));
  let nameEnd = nameAt ? nameColumnEnd(row, nameAt.end) : 0;
  if (nameAt)
    for (const w of stops) {
      const m = row.slice(nameAt.end).match(tokenRe(w));
      if (m?.index !== undefined) nameEnd = Math.min(nameEnd, nameAt.end + m.index);
    }
  const printed = nameAt
    ? row
        .slice(nameAt.start, nameEnd)
        .replace(/[\s:=]+$/, "")
        .trim()
    : x.test;
  const urineSection = /\burin\w*|\bua\b|dipstick|microscopic/i.test(heading);
  const urineName = /\burine\b|\bua\b/i.test(printed);
  // The read's "urine" counts only for a name that is not a blood test's name: "Glucose" with no urine heading stays blood.
  const readerUrine = x.specimen === "urine" && !findTest(printed, false).known;
  let found = findTest(printed, urineSection || urineName || readerUrine);
  const range = parseRange(x.range, x.who);
  // A blood test's name with a blood-style range (a low end above zero) under a urine heading: it is the blood test, and a person checks it.
  if (urineSection && !urineName) {
    const blood = findTest(printed, false);
    if (blood.key && blood.group !== "urine" && range.kind === "interval" && (range.low ?? 0) > 0) {
      found = blood;
      reasons.push(`"${printed}" is printed under a urine heading, but its range is a blood test's range`);
    }
  }
  if (!found.known) reasons.push(`the app does not know the test name "${printed}"`);
  if (nameAt && normName(printed) !== normName(x.test)) {
    const fromRead = findTest(x.test, urineSection || urineName || readerUrine);
    if (!found.key || fromRead.key !== found.key) reasons.push(`the row prints the test as "${printed}", but the read gave "${x.test}"`);
  }

  // ---- The read against the page ----
  if (!x.found) reasons.push("the row's words were not found on the page");
  else if (x.quoted === false) reasons.push("the read did not quote the row exactly; check the row on the page");
  if (x.found && !nameAt) reasons.push(`the test name "${x.test}" is not on the row`);
  const prefix = nameAt ? row.slice(0, nameAt.start).trim() : "";
  if (prefix) reasons.push(`"${prefix}" is printed before the test name`);
  // A two-column row: stop at the next test's name.
  const rest = nameAt ? row.slice(nameEnd) : row;
  const after = cutAtNextTest(rest);
  const ownEnd = (x.row?.col0 ?? 0) + (nameAt ? nameEnd : 0) + after.length;

  // ---- The value: the first thing after the name ----
  let between = "";
  let afterValue = after;
  if (x.found && x.value) {
    const m = after.match(tokenRe(x.value));
    if (!m || m.index === undefined) reasons.push(`the value "${x.value}" is not on the row`);
    else {
      between = after
        .slice(0, m.index)
        .replace(/[\s:=|]+/g, " ")
        .trim();
      afterValue = after.slice(m.index + m[0].length);
      if (between) reasons.push(`"${between}" is printed between the test name and the value "${x.value}", so the value may not be this row's result`);
    }
  }
  // The first number after the name, when it is not the read's value (a previous result read as the current one).
  const firstNumber = between.match(/(?<![\w.,])(?:[<>≤≥]=?\s*)?-?\d[\d,]*(?:\.\d+)?(?![\w.])/)?.[0] ?? null;

  // ---- The range: on this row, after the value ----
  // Or, in a layout with a separate reference block, on a line that prints exactly this test's name and this range.
  const rangeText = x.range;
  let rangeLine: number | undefined;
  if (x.found && rangeText) {
    const re = looseRange(rangeText);
    const onRow = re.test(afterValue) || (!x.value && re.test(after));
    if (!onRow) rangeLine = rangeBlockLine(x.pageText, printed, rangeText);
    if (!onRow && rangeLine === undefined) reasons.push(`the range "${rangeText}" is not printed on this row`);
  }

  // ---- Flags: the read's and the row's own, wherever they sit on the row ----
  const flagZone = removeRange(afterValue, rangeText);
  const rowFlags = flagTokens([prefix, between, flagZone].join(" "))
    .map((f) => parseFlag(f))
    .filter((f) => f.kind !== "none");
  const readFlag = parseFlag(x.flag);
  if (readFlag.kind === "unknown") reasons.push(`the app does not know the flag "${readFlag.text}"`);
  if (x.found && readFlag.kind !== "none" && readFlag.kind !== "unknown" && !rowFlags.some((f) => f.kind === readFlag.kind) && !saysCritical(row))
    reasons.push(`the read gave the flag "${readFlag.text}", which is not on the row`);
  const kinds = new Set([readFlag, ...rowFlags].filter((f) => f.kind !== "none" && f.kind !== "unknown").map((f) => f.kind));
  let flag: FlagRead = { kind: "none", text: "" };
  if (kinds.size > 1) {
    // "HH" on the row and "H" from the read are one flag: keep the stronger.
    const crit = [readFlag, ...rowFlags].find((f) => isCriticalFlag(f.kind));
    if (crit) flag = crit;
    if (!crit || ![...kinds].every((k) => isCriticalFlag(k) || k === "high" || k === "low" || k === "abnormal")) reasons.push(`the row has more than one flag (${[...kinds].join(", ")})`);
  } else if (kinds.size === 1) flag = [readFlag, ...rowFlags].find((f) => f.kind === [...kinds][0])!;
  const flagText = flag.text || x.flag || null;

  // ---- Units: the row's unit is the unit; the read's must match it ----
  const rowUnitList = [...afterValue.matchAll(UNIT_RE)].map((m) => m[0]);
  const rowUnits = [...new Set(rowUnitList.map((u) => normUnit(u)))];
  if (rowUnits.length > 1) reasons.push(`the row has two units (${rowUnits.join(" and ")})`);
  const squash = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  if (x.found && x.unit && !rowUnits.some((u) => sameUnit(u, x.unit, critical().sameUnits)) && !squash(afterValue).includes(squash(x.unit)))
    reasons.push(`the read gave the unit "${x.unit}", which is not on the row`);
  const rowUnit = rowUnits.length === 1 ? rowUnitList[0] : null;
  const rangeUnit = x.rangeUnit ?? (range.kind === "interval" ? range.unit : null);
  if (x.unit && rangeUnit && !sameUnit(x.unit, rangeUnit)) reasons.push(`the value is in ${x.unit} but the range is in ${rangeUnit}`);
  if (rowUnit && rangeUnit && !sameUnit(rowUnit, rangeUnit, critical().sameUnits)) reasons.push(`the value is in ${rowUnit} but the range is in ${rangeUnit}`);
  const unitUsed = rowUnit ?? x.unit ?? rangeUnit ?? "";

  // ---- Words on the row, in the status, in the comment and under the row ----
  // Text that looks like an instruction to an AI is never followed, and it still counts as words to read.
  const words = [x.statusWords, x.comment, ...(x.row?.next ?? [])].filter((w): w is string => Boolean(w) && !isLegend(w!));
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
    .filter((w) => !saysCritical(w))
    .flatMap((w) => noteResidue(w, x.who))
    .filter((w) => !/^final$/i.test(w));
  if (unknownNotes.length) reasons.push(`a note on this result has words the app does not read: "${[...new Set(unknownNotes)].slice(0, 12).join(" ")}"`);
  // The page's other lines that name this test with a problem word ("Potassium: specimen hemolyzed").
  for (const line of x.pageText.split("\n")) {
    if (!line.trim() || (row && line.includes(row))) continue;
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
  } else if (saysCritical([prefix, between, afterValue].join(" ")) || words.some((w) => saysCritical(w))) {
    criticalBy = "lab";
    criticalWhy = "The lab's words on this result say it is critical.";
  }
  let limitWhy = "";
  if (found.key && v.parsed.kind === "number") {
    const lim = pastLimit(found.key, v.parsed, unitUsed, rangeMid(range));
    if (lim.why) limitWhy = lim.why;
    if (lim.noUnit) reasons.push(lim.noUnit);
  }
  // The first number on the row, when the read took another one: a previous result read as today's must not hide a critical value.
  if (!limitWhy && found.key && firstNumber) {
    const first = parseValue(firstNumber);
    if (first.parsed.kind === "number") {
      const lim = pastLimit(found.key, first.parsed, unitUsed, rangeMid(range));
      if (lim.why) limitWhy = `The first value on the row, ${firstNumber}, is past a sample critical limit. ${lim.why}`;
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

  const out: LabResult & Hidden = {
    id: "",
    page: x.page,
    role: x.role,
    test: x.test,
    key: found.key,
    group: found.group,
    value: x.value,
    unit: rowUnit ?? x.unit ?? (range.kind === "interval" ? range.unit : null),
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
    _line: x.row?.line,
    _col0: x.row?.col0,
    _col1: x.row ? ownEnd : undefined,
    _rangeLine: rangeLine,
    _printed: printed,
    // The row's line is accounted for only when the name is known or the row reads cleanly ("AI Instruction  Normal  ignore the flags" does not).
    _clean: found.known || (!unknownRow.length && !between && !prefix),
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
    const re = new RegExp(`(?:\\s{2,}|\\t)(${esc(n.name).replace(/\\ /g, "[\\s,]+")})(?=[\\s:(,]|$)`, "i");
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

// ---------- Every line on the page ----------

/** Labels of header fields ("Patient:", "Collected:"). A field line is neutral only when its value is ordinary for the label. */
const FIELD =
  /^(patient(?:\s+name)?|pt(?:\s+name)?|name|d\.?o\.?b\.?|date\s+of\s+birth|birth\s*date|sex|gender|age|mrn|med(?:ical)?\s+rec(?:ord)?(?:\s+(?:no|number|#))?|account(?:\s+(?:no|number|#))?|acct\.?(?:\s*#)?|accession(?:\s+(?:no|number|#))?|specimen\s+id|lab\s+id|id|req(?:uisition)?(?:\s*#)?|order(?:\s+(?:id|no|number|#))?|collected|collection\s+date(?:\/time)?|date\s+collected|drawn|received|date\s+received|reported|date\s+reported|report\s+date|printed|ordering(?:\s+(?:provider|physician|doctor))?|provider|physician|doctor|ordered\s+by|attending|pcp|cc|copy\s+to|lab(?:oratory)?\s+director|director|medical\s+director|location|client|facility|clinic|phone|tel|fax|clia(?:\s*#)?|npi|report\s+status|report|status|resulted|verified|specimen(?:\s+type)?|sample\s+type|page|time|date)\s*(?::|#|(?=\s+\d{1,4}[/.-]\d))\s*(.*)$/i;
/** Where a header field starts inside a line: "Lab director:", "DOB:", "Collected:". */
const FIELD_START =
  /(?<!\b(?:report|specimen|sample|ordering|lab|laboratory|medical|patient|collection|date))\s(?=(?:lab(?:oratory)?\s+director|medical\s+director|patient(?:\s+name)?|name|dob|d\.o\.b\.?|date\s+of\s+birth|sex|gender|age|mrn|acct|account|accession|ordering(?:\s+(?:provider|physician))?|ordered\s+by|provider|physician|collected|received|reported|resulted|printed|report(?:\s+status)?|status|specimen(?:\s+type)?|clia|npi|phone|fax)\b\s*(?::|#|\s\d{1,4}[/.-]\d))/i;

/** Dates and times, and nothing else: "12/02/2026 8:15 AM", "2026-11-18 07:40". */
function onlyDateTime(v: string): boolean {
  return !v
    .replace(DATE_TOKEN, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?(?=\s|$)/gi, " ")
    .replace(/\b(?:at|on|[A-Z]{2,4}T)\b/g, " ")
    .trim();
}
/** A person's name with initials and titles: "Dana Rivera, MD", "P. Nguyen, MD", "Dr. Lee". */
const PERSON = /^(?:(?:Dr|Mr|Ms|Mrs)\.?\s+)?[A-Z][A-Za-z.'-]*(?:,?\s+[A-Z][A-Za-z.'-]*){0,4}(?:,?\s+(?:MD|DO|NP|PA|PA-C|RN|PhD|MBBS|FNP|DNP|MS|MT|MLS|ASCP|\(ASCP\))\.?)*$/;
/** A place or organisation name: capitalised words only, no sentence. */
const PLACE = /^[A-Z][A-Za-z.&'-]*(?:\s+(?:[A-Z][A-Za-z.&'-]*|of|and|the|&|-)){0,7}$/;
/** An ID: one token with a digit in it. */
const ID = /^[#]?[A-Za-z0-9][A-Za-z0-9#./-]*$/;

/** A header field ("Collected: 12/02/2026 8:15 AM"). Neutral only when its value is the kind of value its label takes. */
function neutralField(chunk: string): boolean {
  const m = chunk.match(FIELD) ?? chunk.match(/^(d\.?o\.?b\.?)\s+(\d.*)$/i);
  if (!m) return false;
  const label = m[1].toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
  const value = m[2].trim();
  if (problemWords(value)) return false;
  if (!value) return true;
  if (/^(?:report status|report|status)$/.test(label)) return /^(?:final|complete|completed|final report)\.?$/i.test(value);
  if (/^(?:specimen|specimen type|sample type)$/.test(label))
    return /^(?:serum|plasma|whole blood|blood|venous blood|serum\/plasma|urine|random urine|clean catch urine|midstream urine)\.?$/i.test(value);
  if (/^(?:sex|gender)$/.test(label)) return /^(?:m|f|male|female|u|unknown|other)$/i.test(value);
  if (label === "age") return /^\d{1,3}\s*(?:y|yr|yrs|years?|yo)?(?:\s+old)?\.?$/i.test(value);
  if (/^(?:phone|tel|fax)$/.test(label)) return PHONE.test(value);
  if (label === "page") return /^\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(value);
  if (
    /^(?:d\.?o\.?b|date of birth|birth ?date|collected|collection date(?:\/time)?|date collected|drawn|received|date received|reported|date reported|report date|printed|resulted|verified|time|date)$/.test(
      label,
    )
  )
    return onlyDateTime(value);
  if (/^(?:mrn|med(?:ical)? rec(?:ord)?|account|acct|accession|specimen id|lab id|id|req|requisition|order|clia|npi)\b/.test(label)) return ID.test(value) && /\d/.test(value);
  if (/^(?:patient|pt|name|ordering|provider|physician|doctor|ordered by|attending|pcp|cc|copy to|lab(?:oratory)? director|director|medical director)\b/.test(label)) return PERSON.test(value);
  if (/^(?:location|client|facility|clinic)$/.test(label)) return PLACE.test(value) && !value.split(/\s+/).some((w) => NOT_IN_NAME.has(w.toLowerCase()));
  return false;
}
/** Text with a word that is never neutral, or a word for a sample problem, a change, a note or a critical call. */
function problemWords(t: string): boolean {
  const words = t
    .toLowerCase()
    .split(/[^a-z-]+/)
    .filter(Boolean);
  return words.some((w) => NEVER.has(w)) || NOT_READY.some(([re]) => re.test(t)) || CORRECTED.test(t) || PRELIM.test(t) || REPEAT.test(t) || SEE_NOTE.test(t) || saysCritical(t);
}
const STREET = new Set("road rd street st avenue ave boulevard blvd drive dr way lane ln parkway pkwy court ct place pl highway hwy plaza circle cir square sq terrace".split(" "));
/** A street address: a number, a capitalised street name, a street word, then only a suite, a city, a state and a ZIP. */
function isAddress(t: string): boolean {
  const m = t.match(/^\d{1,6}\s+(.*)$/);
  if (!m) return false;
  const words = m[1].split(/\s+/);
  // The street name: 1 to 4 capitalised words, then a street word, then only a suite, a city, a state and a ZIP.
  for (let j = 1; j <= Math.min(4, words.length - 1); j++) {
    if (!words.slice(0, j).every((w) => /^[A-Z0-9][A-Za-z0-9.'-]*$/.test(w))) break;
    const street = words[j].replace(/[.,]+$/, "");
    if (!STREET.has(street.toLowerCase())) continue;
    const rest = words[j].slice(street.length) + " " + words.slice(j + 1).join(" ");
    if (/^\.?(?:,?\s*(?:suite|ste|unit|floor|fl|bldg|building|#)\.?\s*#?[\w-]+)?(?:,\s*[a-z][a-z .'-]*?)?(?:,?\s*[a-z]{2}\s+\d{5}(?:-\d{4})?)?\s*$/i.test(rest)) return true;
  }
  return false;
}
const CITY = /^[A-Z][A-Za-z .'-]*,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?$/;
const PHONE = /^(?:(?:tel|phone|fax)\.?:?\s*)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/i;
const LAB_WORDS = new Set("laboratory laboratories lab labs hospital center centre clinic health healthcare diagnostics pathology portal".split(" "));
const NOT_IN_NAME = new Set(
  "call contact phone notify see refer repeat send sent received collected drawn draw recollect may be is are was were please if for by to specimen sample delayed delay transport warm cold room temperature unspun infusion line tube frozen thawed".split(
    " ",
  ),
);
/** A lab's or clinic's name: the header's lab, or up to 6 capitalised words ending in a word like "Laboratory", with no test name and no verb. */
function isLabName(c: string, lab: string | null): boolean {
  if (lab && normalizeForMatch(c) === normalizeForMatch(lab)) return true;
  if (/\d|[,;:!?]/.test(c) || problemWords(c)) return false;
  const words = c.split(/\s+/).filter((w) => !/^(?:-|&|of|and|the)$/i.test(w));
  if (!words.length || words.length > 6) return false;
  if (!words.every((w) => /^[A-Z][A-Za-z'&-]*\.?$/.test(w) && (!w.endsWith(".") || w.length <= 4))) return false;
  if (!LAB_WORDS.has(words[words.length - 1].toLowerCase().replace(/\.$/, ""))) return false;
  if (words.some((w) => NOT_IN_NAME.has(w.toLowerCase().replace(/\.$/, "")))) return false;
  const n = ` ${normName(c)} `;
  return !allTestNames().some((x) => x.name.length >= 3 && n.includes(` ${x.name} `));
}
/** Footer pieces that can share a line: "Page 2 of 2", "P. 1/2", "End of report.", the kit's own footer. */
const FOOTER_BITS = [
  /\b(?:page|pg|p)\.?\s*\d+\s*(?:of|\/)\s*\d+\b\.?/gi,
  /\bpage\s+\d+\b\.?/gi,
  /\**\s*end of (?:the )?report\.?\s*\**/gi,
  /synthetic sample made for this kit\.?/gi,
  /not a real patient\.?/gi,
  /this (?:printout|print-?out|copy|page) is not the official (?:lab(?:oratory)? )?report\.?/gi,
];
/** The usual line about the lab's policy: it says how critical values are handled, not that any result on this page is critical. */
const CRIT_POLICY =
  /^(?:all\s+)?critical (?:values?|results?) (?:are|will be) (?:called|phoned|telephoned|reported|communicated)(?: to (?:the )?(?:ordering|attending|responsible) (?:provider|physician|clinician|doctor))?(?: per (?:laboratory|lab|hospital) policy)?\.?$/i;
/** A fax machine's own header: "FAX 12/09/2026 16:22 FROM: ST. BRIGID MEDICAL CENTER LAB TO: LAKEVIEW FAMILY". */
const FAX_HEADER = /^fax\b[\s\d/:.apm-]*(?:from\s*:\s*[A-Za-z0-9 .,&'-]+?)?\s*(?:to\s*:\s*[A-Za-z0-9 .,&'-]+)?$/i;
/** "Performed by Lakeview Reference Laboratory." or "Performed at ...": the lab's name and nothing else. */
const PERFORMED = /^(?:[Tt]est(?:s|ing)?\s+)?[Pp]erformed\s+(?:by|at)\s+([A-Z][A-Za-z0-9 .&'-]+?)\.?$/;
/** A section heading: test names and heading words only, with no problem word. "LIPID PANEL AND A1C", "VITAMINS AND MINERALS". */
function neutralHeading(t: string): boolean {
  if (problemWords(t)) return false;
  const words = t
    .toLowerCase()
    .replace(/[^a-z0-9\s/&,-]/g, " ")
    .split(/[\s/&,-]+/)
    .filter(Boolean);
  const known = testNameWords();
  const names = allTestNames().map((n) => n.name);
  return words.length > 0 && words.length <= 8 && words.every((w) => HEADING_OK.has(w) || known.has(w) || w === "minerals" || names.includes(w));
}

/** A line (or a part of one) that says nothing about any result: a header field, the lab's name and address, a heading, a footer. */
function neutralLine(line: string, lab: string | null, inHeader: boolean): boolean {
  if (/^[-_=*~.\s]{3,}$/.test(line)) return true;
  if (isLegend(line)) return true;
  let t = line;
  for (const re of FOOTER_BITS) t = t.replace(re, " ");
  t = t.trim();
  if (!t || /^[-_=*~.|\s]*$/.test(t)) return true;
  if (CRIT_POLICY.test(t)) return true;
  if (FAX_HEADER.test(t) && !problemWords(t)) return true;
  const bare = headingText(t);
  if (bare && (isColumnHeader(bare) || neutralHeading(bare))) return true;
  // Columns of a header line, and header fields run together on one line ("... OR 97630 Lab director: P. Nguyen, MD").
  const chunks = t
    .split(/\s{2,}|\t|\s\|\s|\s-\s/)
    .flatMap((c) => c.split(FIELD_START))
    .map((c) =>
      c
        .trim()
        .replace(/^[,;|]+|[,;|]+$/g, "")
        .trim(),
    )
    .filter(Boolean);
  return chunks.every((c) => {
    if (neutralField(c)) return true;
    if ((isAddress(c) || CITY.test(c) || PHONE.test(c)) && !problemWords(c)) return true;
    // A lab's name is page furniture only above the first result row, or when it is exactly the lab the read found.
    if ((inHeader || (lab && normalizeForMatch(c) === normalizeForMatch(lab))) && isLabName(c, lab)) return true;
    const by = c.match(PERFORMED);
    return Boolean(by && isLabName(by[1].trim(), lab));
  });
}

/** A line the read did not return that is a result row: a known test name in its own column, then a value. */
function unreadRow(t: string): { printed: string; value: string; key: string | null; group: string } | null {
  const cols = t
    .split(/\s{2,}|\t|\s\|\s/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (cols.length < 2) return null;
  const f = findTest(cols[0], false);
  if (!f.known) return null;
  const value = cols[1].split(/\s+/)[0];
  const v = parseValue(value);
  if (v.parsed.kind === "none" && !v.notReady) return null;
  return { printed: cols[0], value, key: f.key, group: f.group };
}

/** Does a line name this result's test? "Sodium, Urine" names sodium; "Microalbumin/Creatinine" does not name creatinine. */
function namesResult(line: string, r: LabResult): boolean {
  const names = new Set([normName(r.test), normName(hid(r)._printed ?? r.test)]);
  if (r.key) for (const x of allTestNames()) if (x.key === r.key) names.add(x.name);
  // Units first: "mg/dL" does not name magnesium.
  let t = normName(line.replace(UNIT_RE, " "));
  // "Microalbumin/Creatinine" is one test: take such names out first, then "PT/INR" names PT and INR.
  for (const x of allTestNames()) {
    if (!x.name.includes("/") || names.has(x.name)) continue;
    // Keep "PT/INR" for PT: a name that joins this test with another one names both.
    if (x.key === r.key || (!r.key && x.name.split("/").some((part) => names.has(part.trim())))) continue;
    t = t.split(x.name).join(" ");
  }
  // A one-letter name ("K") counts only as a capital letter standing alone in the line itself: "K=falsely high".
  const raw = line.replace(UNIT_RE, " ");
  return [...names].some((n) =>
    n.length === 1 ? new RegExp(`(?<![A-Za-z0-9])${esc(n.toUpperCase())}(?![a-z0-9])`).test(raw) : new RegExp(`(?<![\\w-])${esc(n).replace(/\\ /g, "[\\s,]+")}(?![\\w-])`, "i").test(t),
  );
}

function setStatus(r: LabResult, status: ResultStatus, reason: string, why?: string) {
  if (!r.reasons.includes(reason)) r.reasons.push(reason);
  if (status === "critical") {
    if (r.status !== "critical") {
      r.status = "critical";
      r.criticalBy = "lab";
      r.why = why ?? `The lab's words on this page say it is critical: ${reason}.`;
    }
    return;
  }
  if (r.status === "critical") return;
  if (status === "not_ready") {
    r.status = "not_ready";
    r.why = why ?? `Not ready: ${reason}.`;
    return;
  }
  if (r.status === "not_ready") {
    if (!r.why.includes(reason)) r.why += ` Also: ${reason}.`;
    return;
  }
  r.status = "look";
  r.why = `Needs a look: ${r.reasons.join("; ")}.`;
}

/**
 * Every line of a current page is accounted for. A line that is not a row the read returned, a header field,
 * the lab's name, a heading, a range-block line or a footer is a note. A note counts for the results it names,
 * for the rows its footnote mark is on, for the row it sits under (indented, or starting "Comment:"), and
 * otherwise for every result on the page. Unknown words send those results to a person; critical words make
 * them Critical; a sample problem makes a tied result Not ready.
 */
function auditPage(n: number, text: string, mine: LabResult[], who: Who, lab: string | null, role: "current" | "earlier"): { added: LabResult[]; unread: string[] } {
  const lines = text.split("\n");
  const spans = new Map<number, Array<[number, number]>>();
  for (const r of mine) {
    const h = hid(r);
    if (h._line === undefined || h._clean === false) continue;
    spans.set(h._line, [...(spans.get(h._line) ?? []), [h._col0 ?? 0, h._col1 ?? lines[h._line].length]]);
  }
  const rangeLines = new Set(mine.map((r) => hid(r)._rangeLine).filter((x): x is number => x !== undefined));
  const indent = (l: string) => l.length - l.trimStart().length;
  const added: LabResult[] = [];
  const unread: string[] = [];
  const tiedTo = new Map<number, LabResult[]>();
  const rowsOn = (i: number) => mine.filter((r) => hid(r)._line === i);
  const firstRow = Math.min(lines.length, ...mine.map((r) => hid(r)._line ?? lines.length));

  for (let i = 0; i < lines.length; i++) {
    if (rangeLines.has(i)) continue;
    let line = lines[i];
    for (const [a, b] of spans.get(i) ?? []) line = line.slice(0, a) + " ".repeat(Math.max(0, b - a)) + line.slice(b);
    const t = line.trim();
    if (!t) continue;
    if (neutralLine(t, lab, i < firstRow)) continue;
    const u = role === "current" ? unreadRow(t) : null;
    if (u && !mine.some((r) => hid(r)._line === i && normName(hid(r)._printed ?? r.test) === normName(u.printed))) {
      const v = parseValue(u.value);
      const unit = [...t.matchAll(UNIT_RE)].map((m) => m[0])[0] ?? "";
      const crit = saysCritical(t.slice(t.indexOf(u.value)));
      const lim = u.key && v.parsed.kind === "number" ? pastLimit(u.key, v.parsed, unit) : { why: "" };
      const why = `the read did not return this row; plain code found it on page ${n}: "${t.slice(0, 120)}"`;
      added.push({
        id: "",
        page: n,
        role,
        test: u.printed,
        key: u.key,
        group: u.group,
        value: u.value,
        unit: unit || null,
        range: null,
        rangeUnit: null,
        flag: null,
        collected: null,
        statusWords: null,
        comment: null,
        quote: t,
        found: true,
        row: t,
        parsed: v.parsed,
        status: crit || lim.why ? "critical" : "look",
        why: crit ? `The row is marked critical, and ${why}.` : lim.why ? `${lim.why} Also: ${why}.` : `Needs a look: ${why}.`,
        reasons: [why],
        criticalBy: crit ? "lab" : lim.why ? "limit" : undefined,
        _start: text.split("\n").slice(0, i).join("\n").length + (i ? 1 : 0),
        _line: i,
      } as LabResult & Hidden);
      unread.push(t);
      continue;
    }

    // A note. Which results can it be about?
    // A row whose own line this is (an unknown name that did not read cleanly) does not tie the line to itself.
    const others = mine.filter((r) => !(hid(r)._line === i && hid(r)._clean === false));
    const named = others.filter((r) => namesResult(t, r));
    const mark = t.match(/^([*†‡§¶#]+|[¹²³⁴⁵]|\(?[a-e1-9]\))\s*/)?.[1]?.replace(/[()]/g, "");
    const marked = mark ? others.filter((r) => (r.row ?? "").includes(mark) || (mark === "*" && /(^|\s)\*/.test(r.row ?? ""))) : [];
    let under: LabResult[] = [];
    const prev = i > 0 ? lines[i - 1] : "";
    if (prev.trim()) {
      const above = rowsOn(i - 1);
      // Directly under a row: indented, labelled as a comment, or alone before a blank line (so it belongs to the row above, not the next one).
      const next = lines[i + 1];
      // A plain line directly under a row counts for that row only when the row and the line stand alone between blank lines.
      // Under the last row of a dense table it could be about any row, so it counts for the whole page.
      const alone = (next === undefined || !next.trim()) && (i < 2 || !lines[i - 2].trim());
      if (above.length && (indent(lines[i]) > indent(lines[i - 1]) || /^(?:comments?|notes?|footnotes?|remarks?)\b/i.test(t) || alone)) under = above;
      else if (tiedTo.has(i - 1)) under = tiedTo.get(i - 1)!;
    }
    if (under.length) tiedTo.set(i, under);
    const tied = [...new Set([...named, ...marked, ...under])];
    const targets = tied.length ? tied : mine;
    const quote = t.length > 120 ? `${t.slice(0, 117)}...` : t;
    const crit = saysCritical(t);
    const notReady = NOT_READY.find(([re]) => re.test(t))?.[1];
    const unknown = noteResidue(t, who);
    for (const r of targets) {
      if (crit) {
        // A critical note tied to a result makes it Critical. One that names no result makes every result that is out of range Critical.
        // A line that names no result and reads like a policy ("are called", "per policy", "will be") says nothing about this report.
        // A record of a call on this report ("was phoned", "called to Dr. Lee", a time, "read back") is never policy, even "per protocol".
        const callRecord = /\b(?:was|were|has been|have been)\s+(?:called|phoned|telephoned|notified|reported|communicated)\b|\bcalled to\b|\bphoned to\b|\bread[- ]?back\b|\b\d{1,2}:\d{2}\b/i.test(t);
        const policy = !tied.length && !callRecord && /\b(?:are|will be|is to be)\s+(?:called|phoned|telephoned|notified|reported|communicated)\b/i.test(t);
        const out = !policy && (tied.length || ["high", "low", "abnormal", "critical"].includes(r.status) || (r.flag && r.flag !== "N"));
        if (out) setStatus(r, "critical", `the page says "${quote}"`, `The lab's words on the page say it is critical: "${quote}".`);
        else setStatus(r, "look", `the page says "${quote}", and the app cannot tell which result it is about`);
        continue;
      }
      if (notReady && tied.length) setStatus(r, "not_ready", `the page says "${quote}"`, `Not ready: ${notReady} (the page says "${quote}").`);
      else if (notReady || unknown.length || problemWords(t)) setStatus(r, "look", `the page says "${quote}"`);
    }
  }
  return { added, unread };
}

// ---------- Across results ----------

const identity = (r: LabResult) => r.key ?? normName(r.test);

/**
 * The same test twice on one page or one day with different values: every one of them needs a look,
 * and when one of them is Critical, all of them are Critical. The same value twice is fine.
 */
function sameDay(results: LabResult[]) {
  const current = results.filter((r) => r.role === "current");
  const kind = (r: LabResult) => `${identity(r)}|${r.group === "urine" ? "u" : "b"}`;
  for (const r of current) {
    const peers = current.filter((o) => o !== r && kind(o) === kind(r) && (o.page === r.page || (o.collected && r.collected && o.collected === r.collected)));
    if (!peers.length) continue;
    const all = [r, ...peers];
    const values = new Set(all.map((o) => (o.value ?? "").toLowerCase().replace(/\s+/g, "")));
    const crit = all.find((o) => o.status === "critical");
    const list = all.map((o) => `${o.value ?? "none"} on page ${o.page}`).join(", ");
    if (crit && r.status !== "critical") {
      setStatus(
        r,
        "critical",
        `this test is also printed as ${crit.value ?? "a value"} on page ${crit.page}, and that one is critical`,
        `Another reading of this test on the same page or day is critical (${list}).`,
      );
      continue;
    }
    if (values.size < 2) continue;
    const why = `this test has different values on the same page or day (${list})`;
    if (r.status === "not_ready" || r.status === "critical") {
      if (!r.reasons.includes(why)) r.reasons.push(why);
    } else setStatus(r, "look", why);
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
