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
import { allTestNames, critical, expectedUnits, findTest, normName, rangeLooksMisread, testNameWords, valueLooksMisread } from "./catalog";
import { ageOn, dateOnPage, dateReadings, parseDate } from "./dates";
import { INJECTION, chartDob, samePatient } from "./facts";
import {
  NOT_READY,
  UNIT_ALT,
  UNIT_RE,
  compareNumber,
  compareWord,
  flagAgrees,
  flagPieces,
  flagTokens,
  isCriticalFlag,
  isFlagPiece,
  normUnit,
  parseFlag,
  parseRange,
  parseValue,
  readFlag,
  sameUnit,
  type Compared,
  type FlagRead,
  type Who,
} from "./labs";
import { findQuote, normalizeForMatch } from "./quote";
import type { LabResult, Page, PageFlag, PageHeader, Parsed, Report, ResultStatus, UnusedPage } from "./types";

type Raw = Record<string, unknown>;
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);
const s = (v: unknown, max = 400): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// ---------- Words a row may hold ----------

/** Words that can sit on a result row without changing it. Everything else on the row sends the result to a person. Not "f": "F 12.0-15.5" is a female range. */
const ROW_OK = new Set("final ref range reference interval units unit normal-range serum plasma blood whole venous feu ddu".split(" "));
/**
 * Words a comment line or a footer under a row may hold. Not "blood" (a test's name: "Blood is in the urine"), and not urine,
 * specimen, test or performed: "Test performed on a urine specimen." changes what the result is.
 */
const COMMENT_OK = new Set([
  ...[...ROW_OK].filter((w) => w !== "blood"),
  ..."the a an of for and or by at in on to is are was were be with from this that these sample samples ranges intervals calculated calculation equation ckd-epi ckd epi 2021 race-free race-neutral race free neutral based using lab laboratory report page comment comments note notes mean average eag".split(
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
  "standard diabetes monitoring wellness annual special endocrine endocrinology hormone hormones tumor toxicology drug drugs therapeutic anemia summary requested ordered prenatal allergy cardiovascular cardiology heart metabolism bone mineral gas gases arterial infectious disease diseases hepatitis immunoassay chemistry panel metabolic basic comprehensive hematology cbc complete blood count with differential diff lipid lipids urinalysis urine dipstick microscopic macroscopic chemical physical thyroid function liver hepatic renal kidney electrolytes electrolyte coagulation cardiac markers marker vitamins vitamin iron studies study test tests result results flag flags units unit reference range ranges interval ref value values component components status serum plasma routine screen screening endocrinology immunology serology microbiology culture cultures final report prior previous current cumulative profile inflammation inflammatory other and of the bmp cmp ua chem general automated manual hemogram point care testing poc stat lab bedside istat".split(
    " ",
  ),
);

const CORRECTED = /\bcorrect(?:ed|ion)\b|\bamend(?:ed|ment)\b|\brevised\b|\bpreviously reported\b|\bupdated result\b/i;
const PRELIM = /\bprelim(?:inary)?\b|\bpartial\b|\bunverified\b|\bnot verified\b/i;
const REPEAT = /\brepeat(?:ed|s)?\b|\bre-?run\b|\bre-?test(?:ed)?\b|\bre-?check(?:ed)?\b|\bverified by\b|\bduplicate\b/i;
const SEE_NOTE = /\bsee (?:note|comment|comments|below|footnote|report|attached)\b|\brefer to\b/i;
/**
 * The lab's words for a critical result or a call about one, in full and in the short forms staff write:
 * crit, critical, panic, alert, called, c/b, rb, read back, notified, notif, informed, phoned, paged,
 * reported to, communicated, verbal, CV, T/C, aware, R/B, RBV, relayed, discussed, Notfd, TC to, life-threatening, given to, contacted,
 * acknowledged, escalated, left message, conveyed, and the sign "‼".
 * A broad list on purpose: a missed call note is the worse mistake.
 */
const CRIT_WORDS =
  /\bcrit(?!eri)\w*|\bpanic\b|\balert\b|\bcall(?:ed|back)\b|\bc\/b\b|\br\/?b\b|\brbv\b|\bread[- ]?back\b|\bnoti?f\w*|\bnotfd\b|\binformed\b|\b(?:tele)?phoned\b|\bby phone\b|\bpaged\b|\breported to\b(?!\s+(?:the\s+)?(?:state|county|local|public|cdc|health department)\b)|\bcommunicated\b|\brelayed\b|\bdiscussed\b|\bspoke (?:with|to)\b|\bverbal\w*|\bcv\b|\bt\/?c\b(?=\s+to\b|\s*$|\s*[,;])|\bt\/c\b|\baware\b|\blife[- ]threatening\b|\bgiven to\b|\bcontacted\b|\backnowledged\b|\bescalated\b|\bleft (?:a )?(?:message|msg|vm|voicemail)\b|\bconveyed\b|\u203c|\btc'?d\b|\bspoke\s+w\/|\bcall\s+placed\b|\bvia\s+(?:tele)?phone\b|\brpt'?d\b|\btel'?d\b|\b(?:msg|vm|voicemail|message)\s+left\b|\bd\/w\b|\brepeated\s+back\b|\bph\.?\s+to\b/i;
/**
 * A printed critical range ("Critical: <2.8 or >6.0", "Crit Range  <120 >160"): the lab's own limits for this row, with a "<" or ">".
 * A value past it is Critical; inside it, the range marks nothing. "CRITICAL: 0.8" (a number with no "<" or ">") is the lab saying
 * this value is critical.
 */
const CRIT_RANGE_LABEL = /\bcrit(?:ical)?(?:\s+(?:range|limits?|values?))?\s*[:=]\s*([<>≤≥]=?\s*\d[\d.,]*(?:\s*(?:or|and|,|\/)?\s*[<>≤≥]=?\s*\d[\d.,]*)?)/gi;
/** One or two bounds with "<" or ">", as printed in a critical-range column: "<120 >160", "<7.0". */
const CRIT_BOUNDS = /(?<![\w.])[<>≤≥]=?\s*\d[\d.,]*(?:\s+(?:or\s+)?[<>≤≥]=?\s*\d[\d.,]*)?(?![\w.])/g;
/** Is a value past printed critical bounds ("<1.0 >4.9")? */
function pastPrintedBounds(bounds: string, value: number): boolean {
  for (const m of bounds.matchAll(/([<>≤≥])(=?)\s*(\d[\d,]*(?:\.\d+)?)/g)) {
    const n = Number(m[3].replace(/,/g, ""));
    const eq = Boolean(m[2]) || m[1] === "≤" || m[1] === "≥";
    if ((m[1] === "<" || m[1] === "≤") && (value < n || (eq && value === n))) return true;
    if ((m[1] === ">" || m[1] === "≥") && (value > n || (eq && value === n))) return true;
  }
  return false;
}
/** Kept for the critical-word checks on a row: a labelled critical range is not by itself a critical mark. */
const CRIT_COLUMN = new RegExp(CRIT_RANGE_LABEL.source, "gi");
/** The flags a legend may define: flag letters and signs only, never a test's abbreviation ("K", "NA"). */
const LEGEND_FLAG = /^(?:H|L|HH|LL|HHH|LLL|A|AA|C|CH|CL|CR|N|PH|PL|<L|>H|H\*|L\*|\*H|\*L|H!|L!|!H|!L|\*|\*\*|!|!!|↑|↓|↑↑|↓↓)$/;
/** A flag legend ("Flags: H=High, L=Low, HH/LL=Critical") explains the flags. It marks nothing. */
function isLegend(t: string): boolean {
  const label = t.match(/^\s*(?:flags?|flag legend|legend|abbreviations?)\s*[:=]\s*/i);
  const parts = t
    .slice(label ? label[0].length : 0)
    .split(/[,;]|\s{2,}|\s(?=\S+\s*=)/)
    .map((x) => x.trim())
    .filter(Boolean);
  // Every part must define flag letters as a flag meaning, and nothing else: "K=Critical high" and "Comment: K=falsely high" are notes.
  const meaning = /^(?:(?:critical(?:ly)?|very|panic)\s+)?(?:high|low|abnormal|normal|critical|panic|alert)(?:\s+(?:high|low|value|result))?\.?$/i;
  const def = (x: string) => {
    const m = x.match(/^(\S+?)\s*=\s*(.+)$/);
    return Boolean(m && m[1].split("/").every((f) => LEGEND_FLAG.test(f)) && meaning.test(m[2].trim()));
  };
  return parts.length >= (label ? 1 : 2) && parts.every(def);
}
/**
 * Does this text say a result is critical? The lab's words anywhere in it, or, in a text made only of flags
 * ("CRIT-LOW", "**LL**"), a critical flag. A flag letter inside a sentence ("Hepatitis C") is not a flag.
 */
export function saysCritical(t: string): boolean {
  if (!t.trim() || isLegend(t)) return false;
  const u = t.replace(/^\s*(?:abnormal\s+)?(?:flags?|status|result|interpretation)\s*[:=]\s*/i, " ");
  if (CRIT_WORDS.test(u)) return true;
  const pieces = flagPieces(u.replace(DATE_TOKEN, " "));
  return pieces.length > 0 && pieces.every((p) => isFlagPiece(p)) && isCriticalFlag(readFlag(pieces, u).kind);
}
const DATE_TOKEN = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?\b/gi;

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A word or number with nothing stuck to it: "6.8" does not match inside "16.8" or "6.85". */
const tokenRe = (t: string) => new RegExp(`(?<![A-Za-z0-9.])${esc(t.trim()).replace(/\s+/g, "\\s*")}(?![A-Za-z0-9]|\\.\\d)`, "i");
/** The same range however it is spaced: "3.5-5.1" and "3.5 - 5.1". */
const looseRange = (t: string) => {
  // ">=60" also matches "> OR = 60", and "> OR = 60" also matches ">=60".
  const m = t.trim().match(/^([<>])\s*(?:or\s*)?=\s*(.*)$/i);
  const head = m ? `${m[1]}\\s*(?:or\\s*)?=\\s*` : "";
  const body = esc(m ? m[2] : t.trim())
    .replace(/\\-|-|\u2013/g, "\\s*[-\u2013]\\s*")
    .replace(/(\\<|\\>|<|>|≤|≥|=)/g, "$1\\s*")
    .replace(/\s+/g, "\\s*");
  return new RegExp(`(?<![A-Za-z0-9.])${head}${body}(?![0-9]|\\.\\d)`, "i");
};

export type Built = { pages: Page[]; results: LabResult[]; flags: PageFlag[]; collected: string | null; unused: UnusedPage[] };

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
  const unsureOn = new Map<number, string>();
  const mrns = pageMrns(report.pages.filter((p) => p.status !== "duplicate" && p.status !== "blank"));
  const pages: Page[] = report.pages.map((p) => {
    const header = headers.get(p.n) ?? p.header;
    if (p.status === "duplicate" || p.status === "blank") return { ...p, header };
    let match = samePatient(patient, header);
    // A read name with digits in it ("A1ex D0e") that is the patient's name once the digits are read as letters: keep the
    // page and flag it.
    let misread: string | null = null;
    if (!match.ok && header?.patientName && /\d/.test(header.patientName)) {
      const folded = header.patientName.replace(/\b(?=[A-Za-z0-9]*[A-Za-z])(?=[A-Za-z0-9]*\d)[A-Za-z0-9]+\b/g, ocrLetters);
      if (samePatient(patient, { ...header, patientName: folded }).ok) {
        match = { ok: true };
        misread = `name "${header.patientName}", which may be a misread of the patient's name`;
      }
    }
    // A patient field for someone else anywhere on the page (Patient, Patient Name, Pt Name, Name at the start of a patient
    // block, DOB, or an MRN that differs from the other pages) leaves the page out. A weaker sign (age, sex, a name that
    // shares part of the patient's name) keeps the page and sends the whole report to a person.
    const other = match.ok ? (otherPatientOnPage(p.text, patient, whoFor(patient, header?.collected ?? null)) ?? mrnDiffers(p.n, mrns)) : null;
    if (other && other.sure) {
      otherOn.set(p.n, other.why);
      return { ...p, header, status: "other_patient", note: `This page names another patient (${other.why}). Excluded: nothing on it is used.` };
    }
    const two = mrnsOn(p.text);
    if (other) unsureOn.set(p.n, other.why);
    else if (two.length > 1) unsureOn.set(p.n, `the page prints ${two.length} MRNs: ${two.join(", ")}`);
    else if (misread) unsureOn.set(p.n, misread);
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
  for (const p of pages.filter((x) => x.status === "other_patient")) {
    const crit = criticalLineOn(p.text);
    if (crit) addFlag("other_patient_critical", `A page that may be another patient's shows a critical value: page ${p.n} prints "${crit.slice(0, 80)}". Check whose result it is.`, [p.n]);
  }
  // "Page 1 of 3" with page 3 not in the report, or "Continued on next page" on the last page: a page may be missing.
  const missing = missingPages(pages.filter((p) => p.status === "ok" && p.role === "current"));
  if (missing) addFlag("missing_page", `${missing} Every result in the report needs a look.`, []);
  for (const [n, why] of unsureOn) addFlag("maybe_other_patient", `Page ${n} may name another patient (${why}). Its results are kept, and every result in the report needs a look.`, [n]);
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
      // A row that cites a page this read did not cover, or has no test name, is kept for a person, never dropped.
      const cited0 = typeof x.page === "number" ? x.page : Number(x.page);
      const badPage = !c.pages.includes(cited0);
      // A row that cites a page this read did not cover goes on the first usable page of the read, never on a left-out page.
      const cited = badPage ? (c.pages.find((n) => usable.has(n)) ?? c.pages[0]) : cited0;
      let quote = s(x.quote, 400);
      const noName = !s(x.test, 120);
      const test =
        s(x.test, 120) ??
        (quote
          ? quote
              .trim()
              .split(/\s{2,}|\t/)[0]
              .slice(0, 60)
          : null) ??
        (s(x.value, 80) ? "Unnamed result" : null);
      if (!test) continue;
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
        readProblem: badPage ? `the read cited page ${cited0}, which this read did not cover` : noName ? "the read gave no test name for this row" : undefined,
      });
    }
  }

  // Lines about the samples that sit on their own (not a row, not under a row) and name no test:
  // "CORRECTED REPORT", "Specimen received hemolyzed". They count for every result on their page here, and applyNotes
  // below also sends every result on the report's other pages to a person.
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

  // Every line of every usable page: notes, unread rows, other text. Notes apply across the whole report, after every page is read.
  const notes: Note[] = [];
  // Lines printed on two or more usable pages (a running footer or letterhead).
  const lineCount = new Map<string, number>();
  for (const p of pages.filter((x) => usable.has(x.n)))
    for (const t of new Set(
      p.text
        .split("\n")
        .map((l) => l.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ))
      lineCount.set(t, (lineCount.get(t) ?? 0) + 1);
  const repeated = new Set([...lineCount].filter(([, k]) => k >= 2).map(([t]) => t));
  for (const p of pages.filter((x) => usable.has(x.n))) {
    const mine = results.filter((r) => r.page === p.n);
    const { added, unread, notes: pageNotes } = auditPage(p.n, p.text, mine, headers.get(p.n)?.lab ?? null, p.role, patient.name, repeated, headers.get(p.n)?.collected ?? null);
    notes.push(...pageNotes);
    for (const r of added) r.collected = headers.get(p.n)?.collected ?? null;
    results.push(...added);
    if (unread.length)
      addFlag(
        "unread_row",
        `Page ${p.n} has ${unread.length === 1 ? "a row" : `${unread.length} rows`} the read did not return: ${unread.map((u) => `"${u.slice(0, 60)}"`).join(", ")}. Plain code added ${unread.length === 1 ? "it" : "them"} to the results for a person to check.`,
        [p.n],
      );
  }

  applyNotes(notes, results, (n) => whoFor(patient, headers.get(n)?.collected ?? null));
  spreadRowRemarks(results);
  for (const [n, why] of unsureOn) for (const r of results) setStatus(r, "look", `page ${n} may name another patient (${why})`);
  if (missing) for (const r of results) if (r.role === "current") setStatus(r, "look", missing.replace(/\.$/, ""));

  // Page order, then row order.
  results.sort((a, b) => a.page - b.page || (rowStart(a) ?? 1e9) - (rowStart(b) ?? 1e9));
  results.forEach((r, i) => (r.id = `R${i + 1}`));
  // Every line of a usable page that is not a result row, word for word: the clinician reads these before approving.
  const unused = unusedLines(pages, results);
  for (const r of results) for (const k of ["_start", "_line", "_col0", "_col1", "_rangeLine", "_printed", "_clean", "_spread"] as const) delete hid(r)[k];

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
  return { pages, results, flags, collected, unused };
}

/** What plain code keeps about each result while it checks the page: where its row is, and which part of the line it used. */
/**
 * The lines of each usable page that are not a result row (and not the second line of a row's range), word for word, in page
 * order, and every line of a page left out as another patient's. Page furniture, notes, headings and anything the rules skipped are all here: no text rule is complete, so a person
 * reads what the app did not use.
 */
function unusedLines(pages: Page[], results: LabResult[]): UnusedPage[] {
  const out: UnusedPage[] = [];
  for (const p of pages) {
    // A page left out whole (another patient's, blank, or a repeat): every line, so a person looks at the page and ticks it.
    if (p.status === "other_patient" || p.status === "blank" || p.status === "duplicate") {
      const lines = p.text
        .split("\n")
        .map((text, i) => ({ n: i + 1, text: text.trimEnd() }))
        .filter((l) => l.text.trim());
      out.push({ page: p.n, lines: lines.length ? lines : [{ n: 1, text: "(no text)" }], leftOut: p.note ?? "This page was left out." });
      continue;
    }
    if (p.status !== "ok") continue;
    const used = new Set<number>();
    for (const r of results)
      if (r.page === p.n) {
        const h = hid(r);
        if (h._line !== undefined) used.add(h._line);
        if (h._rangeLine !== undefined) used.add(h._rangeLine);
      }
    const lines = p.text
      .split("\n")
      .map((text, i) => ({ n: i + 1, text: text.trimEnd() }))
      .filter((l, i) => l.text.trim() && !used.has(i));
    out.push({ page: p.n, lines });
  }
  return out;
}

type Hidden = { _start?: number; _line?: number; _col0?: number; _col1?: number; _rangeLine?: number; _printed?: string; _clean?: boolean; _spread?: string[] };
const hid = (r: LabResult) => r as LabResult & Hidden;
function rowStart(r: LabResult): number | undefined {
  return hid(r)._start;
}

/**
 * A patient field anywhere on the page that is not this patient. At the start of a line or after a column gap the colon is
 * optional for a "Last, First" name; partway along a line after a single space ("Acct: 99812 Name: ROE, JANE") it is needed:
 * a Name, Patient or Pt with another name, a DOB or Born with another date, or a printed sex or age that is not the chart's.
 */
/** Words before a "Name:" field that make it someone other than the patient: a call record, insurance, a contact, staff. */
const NOT_PATIENT_CONTEXT =
  /\b(?:call(?:ed)?|c\/b|notif\w*|given|spoke|read[- ]?back|contact\w*|insur\w*|policy|guarantor|subscriber|emergency|next of kin|kin|verif\w*|ordering|ordered|provider|physician|doctor|reported|informed|relayed|conveyed|escalated|acknowledged|responsible|guardian|parent|spouse|employer|relationship|collected by|performed|resulted|reviewed|tech\w*|nurse|attending|referring|copy to|cc)\b/i;

/** A page the report's own page numbers say is missing: "Page 1 of 3" with no page 3, or "Continued on next page" on the last page. */
function missingPages(pages: Array<{ n: number; text: string }>): string | null {
  const seen = new Map<number, Set<number>>();
  for (const p of pages)
    for (const m of p.text.matchAll(/\bpage\s+(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/gi)) {
      const [x, of] = [Number(m[1]), Number(m[2])];
      if (x < 1 || of < x || of > 30) continue;
      seen.set(of, (seen.get(of) ?? new Set()).add(x));
    }
  for (const [of, xs] of seen) {
    const gone = Array.from({ length: of }, (_, i) => i + 1).filter((x) => !xs.has(x));
    if (gone.length) return `The report's pages say "of ${of}", but page ${gone.join(", ")} of ${of} is not in this report.`;
  }
  const last = pages[pages.length - 1];
  if (last && /\bcontinued\s+(?:on\s+)?(?:next|following)\s+page\b/i.test(last.text)) return `Page ${last.n} says it continues on the next page, but it is the last page in this report.`;
  return null;
}

/** Each page's MRN, as printed ("MRN: 00123456"). */
function pageMrns(pages: Array<{ n: number; text: string }>): Map<number, string> {
  const out = new Map<number, string>();
  for (const p of pages) {
    const m = p.text.match(/(?:^|\s)(?:mrn|med(?:ical)?\s+rec(?:ord)?\s*(?:no|number|#)?)\s*[:#]?\s*([A-Z0-9-]{4,})/i);
    if (m) out.set(p.n, m[1].replace(/^0+/, ""));
  }
  return out;
}
/** Every MRN one page prints. Two different ones on one page send the report to a person. */
function mrnsOn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(?:^|\s)(?:mrn|med(?:ical)?\s+rec(?:ord)?\s*(?:no|number|#)?)\s*[:#]?\s*([A-Z0-9-]{4,})/gi)) out.add(m[1].replace(/^0+/, ""));
  return [...out];
}
/** A page whose MRN differs from the MRN most pages print. */
function mrnDiffers(n: number, mrns: Map<number, string>): { sure: boolean; why: string } | null {
  const mine = mrns.get(n);
  if (!mine) return null;
  const counts = new Map<string, number>();
  for (const v of mrns.values()) counts.set(v, (counts.get(v) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (top.length < 2) return null;
  // A clear majority on another MRN: another patient's page. A tie, or this page on the majority: unsure, so the whole
  // report goes to a person.
  if (top[0][1] !== top[1][1] && top[0][0] !== mine) return { sure: true, why: `MRN ${mine}, but the other pages print ${top[0][0]}` };
  return { sure: false, why: `MRN ${mine}, but another page prints ${top.find(([v]) => v !== mine)![0]}` };
}
/** A line on a left-out page that holds a value past a sample critical limit, or a row marked critical. */
function criticalLineOn(text: string): string | null {
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const u = unreadRow(t);
    if (!u) continue;
    const v = parseValue(u.value);
    const unit = u.rest.match(UNIT_RE)?.[0] ?? v.unit ?? "";
    const fl = flagTokens(u.rest.split(/\s+/).slice(1).join(" ").replace(UNIT_RE, " "));
    if (isCriticalFlag(readFlag(fl, fl.join(" ")).kind) || saysCritical(u.rest.split(/\s+/).slice(1).join(" "))) return t;
    if (v.parsed.kind === "number") for (const k of [u.key, u.loose].filter((x): x is string => Boolean(x))) if (pastLimit(k, v.parsed, unit).why) return t;
  }
  return null;
}

function otherPatientOnPage(text: string, patient: Report["patient"] & { dob?: string }, who: Who): { sure: boolean; why: string } | null {
  let unsure: string | null = null;
  const lines = text.split("\n");
  const DATE =
    "(\\d{1,2}-[A-Za-z]{3}-\\d{4}|\\d{4}/\\d{1,2}/\\d{1,2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\.?,?\\s+\\d{4})";
  const DOB_FIELD = new RegExp(`(?:^|\\s)(?:(?:dob|d\\.o\\.b\\.?|date of birth|birth ?date)(?:\\s*\\/\\s*age)?\\s*[:#]?|born\\s*:)\\s*${DATE}`, "gi");
  const dobOf = (d: string) =>
    dateReadings(d.replace(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/, "$1 $2 $3").replace(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/, (_, y, mo, da) => `${y}-${mo.padStart(2, "0")}-${da.padStart(2, "0")}`));
  // The page prints the patient's own date of birth.
  const dobHere = Boolean(patient.dob) && [...text.matchAll(DOB_FIELD)].some((m) => dobOf(m[1]).includes(patient.dob!));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const m of line.matchAll(/(^|\s{2,}|\|\s*|\t|[,;]\s+|\s)(patient\s+name(?:\s*\/\s*(?:id|mrn|no\.?))?|name\s+of\s+patient|patient|pt\.?\s+name|pt\.?|name)(\s*[:#-]\s*|\s{2,}|\s+)/gi)) {
      const colon = /[:#]|\s-\s/.test(m[3]);
      const before = line.slice(0, m.index ?? 0);
      // "Facility Name:", "Client Name:", "Test Name:" name something else, not a patient.
      if (
        /\b(?:facility|client|test|panel|drug|location|lab|laboratory|site|practice|account|provider|physician|doctor|ordering|specimen|sample|product|company|clinic|hospital|file|user|device|method)\s*$/i.test(
          before,
        )
      )
        continue;
      // Partway along a line after a single space, it is a field only with a colon and after another "Label: value" field
      // ("Acct: 99812 Name: ROE, JANE").
      if (m[1] === " " && (!colon || !/\S:\s*\S/.test(before))) continue;
      let rest = line.slice((m.index ?? 0) + m[0].length);
      // "Patient:" with the name on the next line.
      if (colon && !rest.trim()) rest = (lines.slice(i + 1).find((l) => l.trim()) ?? "").trim();
      // OCR can print digits inside a name ("A1ex D0e"): read them as the letters they look like, and remember it.
      const unfolded = rest;
      rest = rest.replace(/\b(?=[A-Za-z0-9]*[A-Za-z])(?=[A-Za-z0-9]*\d)[A-Za-z0-9]+\b/g, ocrLetters);
      const name = rest
        .match(/^\s*([A-Za-z][A-Za-z ,.'-]*?)(?=\s{2,}|\s*[(#\d|]|\s+(?:dob|d\.o\.b|date of birth|born|birth|sex|gender|age|mrn|id|acct|account)\b|\s*$)/i)?.[1]
        ?.trim()
        .replace(/[,.]+$/, "");
      if (!name || !/^[A-Z]/.test(name)) continue;
      // The name as printed, before digits were read as letters.
      const rawName = unfolded.trimStart().slice(0, name.length);
      const garbled = /\d/.test(rawName);
      // "Name: Lipid Panel", "Test Name: Potassium": a panel or a test, not a person.
      if (isPlainHeading(name) || hasTestToken(name)) continue;
      // A staff member's name ("Collected by  Name: J. Smith RN", "Ordering provider name: Dr. Lee, MD") is not a patient.
      if (/,?\s(?:MD|DO|NP|PA|PA-C|RN|LPN|PhD|MBBS|FNP|DNP|MT|MLS|CLS|MLT|ASCP)\.?$/.test(name) || /^Dr\.?\s/i.test(name)) continue;
      if (/\b(?:by|tech\w*|phleb\w*|staff|nurse|provider|physician|doctor|director|ordering|attending|collector|verifier)\b/i.test(line.slice(0, m.index ?? 0))) continue;
      // Without a colon, only "Last, First" is a name ("Name ROE, JANE"): "Pt tolerated the draw" is not.
      if (!colon && !/^[A-Z][A-Za-z'-]+,\s*[A-Z]/.test(name)) continue;
      // A bare "Name:" after a call record, insurance, a contact or staff words, on its line or on the line above, is not the patient.
      const generic = /^name$/i.test(m[2].trim());
      const above = (
        lines
          .slice(0, i)
          .reverse()
          .find((l) => l.trim()) ?? ""
      ).trim();
      if (generic && (NOT_PATIENT_CONTEXT.test(before) || (!before.trim() && /:\s*$/.test(above) && NOT_PATIENT_CONTEXT.test(above)))) continue;
      if (samePatient({ name: patient.name } as Report["patient"], { patientName: name, dob: null } as PageHeader).ok) {
        // Only after reading digits as letters: probably the patient, misread. Keep the page and flag it.
        if (garbled) unsure ??= `name "${rawName}", which may be a misread of the patient's name`;
        continue;
      }
      // A patient field (Patient, Patient Name, Pt Name, or Name at the start of a line) with a name that shares nothing
      // with the patient's name: another patient. Sharing a part ("DOE-SMITH, ALEX"), or a bare "Name:" partway along a line: unsure.
      const tokens = (x: string) =>
        x
          .toLowerCase()
          .split(/[^a-z]+/)
          .filter((w) => w.length > 1);
      const shares = tokens(name).some((w) => tokens(patient.name).includes(w));
      const patientField = !generic || !before.trim();
      // A garbled name (digits in it) on a page that prints the patient's date of birth: keep the page and flag it.
      if (patientField && !shares && !(garbled && dobHere)) return { sure: true, why: `name ${name}` };
      unsure ??= `name ${name}`;
    }
    // "Born" counts only as a field ("Born: 05/04/1970"), not in a sentence ("adults born 01/01/1950 or later").
    for (const m of line.matchAll(new RegExp(`(?:^|\\s)(?:(?:dob|d\\.o\\.b\\.?|date of birth|birth ?date)(?:\\s*\\/\\s*age)?\\s*[:#]?|born\\s*:)\\s*${DATE}`, "gi"))) {
      // "14-Feb-1985" and "1985/02/14" as dates the date reader knows. A two-digit year is the century that gives an age of
      // 0 to 110, and "04/05/1970" matches when either reading (month first or day first) is the chart's date of birth.
      const readings = dateReadings(
        m[1].replace(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/, "$1 $2 $3").replace(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/, (_, y, mo, da) => `${y}-${mo.padStart(2, "0")}-${da.padStart(2, "0")}`),
      );
      if (readings.length && patient.dob && !readings.includes(patient.dob)) return { sure: true, why: `date of birth ${m[1]}` };
    }
    // A bare "LAST, FIRST" name (no label), as a whole line or as one part of a line ("SMITH, JOHN   Specimen: TP448812K",
    // "01  SMITH, JOHN"), that is not the patient's: maybe another patient.
    // A result row ("Lead, Venous   4.8   <5.0   ug/dL") prints a unit or a range: its name column is a test, not a person.
    const resultRow = (line.match(UNIT_RE) ?? []).length > 0 || /\d\s*-\s*\d|[<>]=?\s*\d/.test(line);
    for (const part of resultRow ? [] : line.split(/\s{2,}|\t/)) {
      const bare = part.trim();
      if (
        LAST_FIRST.test(bare) &&
        !problemWords(bare) &&
        !hasTestToken(bare) &&
        !isHeading(bare) &&
        !isPlainHeading(bare) &&
        !bare.split(/[\s,]+/).some((w) => NOT_IN_NAME.has(w.toLowerCase()) || FINDING_WORDS.has(w.toLowerCase())) &&
        !samePatient({ name: patient.name } as Report["patient"], { patientName: bare, dob: null } as PageHeader).ok
      )
        unsure ??= `name ${bare}`;
    }
    const sex = line.match(/(?:^|\s)(?:sex|gender)\s*[:#]?\s*(male|female|m|f)\b/i)?.[1]?.toLowerCase();
    if (sex && who.sex && (sex[0] === "m" ? "male" : "female") !== who.sex) unsure ??= `sex ${sex[0].toUpperCase()}${sex.slice(1)}, but the chart says ${who.sex}`;
    // "Age: 50", not a range label like "Age 50-59: 0-3.5".
    const age = line.match(/(?:^|\s)age\s*:\s*(\d{1,3})(?![\d.]|\s*[-\u2013]\s*\d)/i)?.[1];
    if (age && who.age !== undefined && Math.abs(Number(age) - who.age) > 1) unsure ??= `age ${age}, but the chart says ${who.age}`;
  }
  return unsure ? { sure: false, why: unsure } : null;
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
  let after = row.indexOf("|", qe);
  // Two columns with no "|": a wide gap after the quote, then another test's name and a number ("Sodium 140 ...      Ammonia   95").
  // A number in the other column is never this row's.
  if (before < 0 && after < 0 && secondColumn(row.slice(qe))) after = qe;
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

/** A name printed as "LAST, FIRST" or "LAST, FIRST MIDDLE" ("ROE, JANE MARIE", "Doe, Alex", "SMITH, JOHN Q."). */
const LAST_FIRST = /^[A-Z][A-Za-z'-]+,\s*[A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]*\.?)?$/;
/** Words that never start a second column: a row's own flag, call, repeat, correction or earlier value. */
const NOT_A_COLUMN =
  /^(?:prior|previous|prev|last|old|was|baseline|earlier|repeat(?:ed)?|rpt|redraw(?:n)?|recheck(?:ed)?|corrected|correction|amended|revised|delta|ref(?:erence)?|range|normal|interval|units?|flag|result|value|lab|site|comment|note|see|called|notified|reported|read)$/i;
/**
 * Does the text after a quote start a second column of a two-column page? Only when, after a wide gap, it starts with a
 * real test name (one the app knows, or a loose name for a critical test) followed by a number, or with a name of words
 * that are none of a flag, a call or critical word, a sample-problem or change word, followed by a number and a unit or
 * a range. "    LL   1.6-2.6", "    Critical   13-60", "    Repeat   6.9" and "    Called 0915 to RN" are this row's own text.
 */
function secondColumn(after: string): boolean {
  const m = after.match(/^\s{4,}([A-Za-z][A-Za-z0-9 ,+()/'.-]{1,40}?)\s{2,}([<>]?\d[\d.,]*)(.*)$/);
  if (!m) return false;
  const name = m[1].trim();
  const words = name.split(/[\s,()/]+/).filter(Boolean);
  if (!words.length || isFlagPiece(words[0]) || NOT_A_COLUMN.test(words[0])) return false;
  if (problemWords(name) || CRIT_WORDS.test(name) || (name.match(UNIT_RE) ?? []).length) return false;
  if (words.some((w) => isFlagPiece(w) || NOT_IN_NAME.has(w.toLowerCase()) || FINDING_WORDS.has(w.toLowerCase()))) return false;
  if (findTest(name, false).known || looseKey(name)) return true;
  const rest = m[3];
  return (rest.match(UNIT_RE) ?? []).length > 0 || /\d\s*[-\u2013]\s*\d/.test(rest);
}

/** Lines that end a row's comment: footers, rules, header fields. */
const STOP =
  /^(?:page \d|[-_=*]{3,}|patient\b|name\b|dob\b|date of birth\b|sex\b|mrn\b|collected\b|received\b|reported\b|report status\b|ordering\b|ordered by\b|physician\b|provider\b|account\b|lab director\b|performed (?:at|by)\b|end of report\b|synthetic sample\b)/i;
const NAMES = () => allTestNames().filter((n) => n.name.length >= 3);
/** Known names of one or two letters ("k", "na", "cl", "ph"). */
const SHORT_NAMES = () => [
  ...new Set(
    allTestNames()
      .filter((n) => n.name.length <= 2 && /^[a-z]+$/.test(n.name))
      .map((n) => n.name),
  ),
];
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
  /** The read cited a page it did not cover, or gave no test name: the row is kept, and a person checks it. */
  readProblem?: string;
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
    if (!bare) continue;
    // A panel heading with a number ("CHEM 7", "SMA-12", "Chem7") ends the section above it.
    if (/^[A-Z][A-Za-z]{1,10}[\s-]?\d{1,2}$/.test(bare)) return t;
    if (/\d/.test(bare)) continue;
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

/** Column headings, as whole phrases. A column header is made only of these: "Value out of reference range" is a note. */
const COLUMN_PHRASES = [
  "test name",
  "your value",
  "reference ranges",
  "reference range",
  "reference intervals",
  "reference interval",
  "ref range",
  "ref interval",
  "standard range",
  "normal range",
  "expected range",
  "out of range",
  "in range",
  "test",
  "tests",
  "component",
  "components",
  "analyte",
  "result",
  "results",
  "value",
  "values",
  "flag",
  "flags",
  "units",
  "unit",
  "range",
  "interval",
  "reference",
  "ref.",
  "ref",
  "current",
  "previous",
  "prior",
  "date",
  "specimen",
  "status",
  "lab",
  "site",
].map((p) => p.split(" "));
const COLUMN_CORE = new Set([
  "test",
  "test name",
  "component",
  "analyte",
  "result",
  "results",
  "value",
  "your value",
  "flag",
  "units",
  "unit",
  "reference range",
  "ref range",
  "range",
  "interval",
  "reference interval",
  "standard range",
]);
/** Column headings: "Test  Result  Flag  Reference Range  Units". A unit in brackets ("Result (g/dL)") is allowed; any other bracket is not. */
function isColumnHeader(t: string): boolean {
  let bad = false;
  const u = t.replace(/\(([^)]*)\)/g, (_m, inner: string) => {
    if (!inner.replace(UNIT_RE, " ").trim() && inner.trim()) return " ";
    bad = true;
    return " ";
  });
  if (bad) return false;
  const words = u
    .toLowerCase()
    .split(/[\s|]+/)
    .filter(Boolean);
  let i = 0;
  const found: string[] = [];
  while (i < words.length) {
    const p = COLUMN_PHRASES.find((ph) => ph.every((w, k) => words[i + k] === w));
    if (!p) return false;
    found.push(p.join(" "));
    i += p.length;
  }
  // "In Range  Out Of Range" is Quest's pair of result columns: only both together, apart by column gaps. "Value out of range"
  // alone is a finding.
  const inOut = found.filter((f) => f === "in range" || f === "out of range");
  if (inOut.length && !(inOut.length === 2 && new Set(inOut).size === 2 && /\s{2,}|\t|\|/.test(t.trim()))) return false;
  return found.length >= 2 && found.filter((f) => COLUMN_CORE.has(f)).length >= 1;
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
function rangeBlockLine(page: string, printed: string, range: string, who: Who): number | undefined {
  const lines = page.split("\n");
  const head = lines.findIndex((l) => /^\s*(?:reference|normal)\s+(?:intervals?|ranges?|values?)\b/i.test(l));
  if (head < 0) return undefined;
  // Only a block whose heading says nothing about who the ranges are for. Any qualifier ("(PEDIATRIC, AGE 1-5 YEARS)", "FEMALE",
  // "FASTING") means the ranges are for some patients only, and they are not used. "This laboratory" is fine, and so is
  // "adults" for a patient whose age is entered as 18 or more.
  const extra = lines[head]
    .replace(/^\s*(?:reference|normal)\s+(?:intervals?|ranges?|values?)/i, "")
    .toLowerCase()
    .split(/[^a-z']+/)
    .filter(Boolean);
  const fine = new Set(["this", "laboratory", "lab", "lab's", "our", "the", ...((who.age ?? 0) >= 18 ? ["adult", "adults"] : [])]);
  if (!extra.every((w) => fine.has(w))) return undefined;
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

/** The unit groups that count as one unit for this test: the shared ones, less the ones that differ for it, plus its own. */
function unitGroups(key: string | null): string[][] {
  const off = key ? (critical().notSame?.[key] ?? []).map((u) => u.toLowerCase()) : [];
  return [...critical().sameUnits.map((g) => g.filter((u) => !off.includes(u.toLowerCase()))), ...((key && critical().alsoSame?.[key]) || [])];
}

/**
 * A value against the sample critical limits. With a unit, the limits in that unit. With no unit, only the units where
 * the value makes sense (hemoglobin 65 can only be g/L); with a printed range, the one whose usual range is nearest it;
 * with no range, the value is past a limit when it is past one in any unit it could be in.
 */
function pastLimit(key: string, p: Extract<Parsed, { kind: "number" }>, unit: string, range?: ReturnType<typeof parseRange>): { why: string; noUnit?: string } {
  const all = critical().limits.filter((l) => l.test === key);
  if (!all.length) return { why: "" };
  const groups = unitGroups(key);
  let use = all;
  let how = "";
  // With no unit, a value far off the printed range's scale that is an ordinary value on another scale (hemoglobin 13.5
  // against 135-175 is a usual g/dL value) is not read as critical: a person checks which scale it is on.
  let every = false;
  if (unit) {
    use = all.filter((l) => !l.unit || sameUnit(unit, l.unit, groups));
    if (!use.length) return { why: "", noUnit: `there is no sample critical limit in ${unit} for this test` };
  } else {
    // A limit marked printedOnly (glucose in g/L) is never guessed for a value with no unit.
    const guessable = all.filter((l) => !l.printedOnly);
    const allG = guessable;
    if (!guessable.length) return { why: "" };
    const units = [...new Set(guessable.map((l) => l.unit))];
    const fits = (u: string) => allG.filter((l) => l.unit === u).every((l) => !l.plausible || (p.value >= l.plausible[0] && p.value <= l.plausible[1]));
    let cands = units.filter(fits);
    if (!cands.length) cands = units;
    const mid = range ? rangeMid(range) : undefined;
    if (mid !== undefined && mid > 0 && cands.length > 1) {
      const dist = (u: string) => {
        const r = allG.find((l) => l.unit === u)?.ref;
        if (!r) return Infinity;
        const m = r[0] > 0 ? Math.sqrt(r[0] * r[1]) : r[1];
        return Math.abs(Math.log10(mid) - Math.log10(m));
      };
      const lo = range?.kind === "interval" ? (range.low ?? 0) : 0;
      const hi = range?.kind === "interval" ? (range.high ?? Infinity) : Infinity;
      // Only the test's main unit (the first in config/critical.json) counts: platelets of 15 against 150000-400000 could be
      // 15 x10^4/uL, but it could as well be a critical 15 x10^3/uL, so it stays Critical.
      const main = allG[0];
      const ordinaryElsewhere = Boolean(main.ref && cands.includes(main.unit) && p.value >= main.ref[0] && p.value <= main.ref[1]);
      if (((lo > 0 && p.value < lo / 5) || p.value > hi * 5) && ordinaryElsewhere) every = true;
      else cands = [[...cands].sort((a, b) => dist(a) - dist(b))[0]];
    }
    use = allG.filter((l) => cands.includes(l.unit));
    if (cands.length === 1 && cands[0])
      how = ` No unit is printed, so it was read as ${cands[0]}${mid !== undefined && units.length > 1 ? ", from the scale of the printed range" : units.length > 1 ? ", the only unit where this value makes sense" : ""}.`;
    else if (cands.length > 1) how = " No unit is printed, and the value is past a limit in one of the units it could be in.";
  }
  const lowest = p.op === "<" || p.op === "<=" ? -Infinity : p.value;
  const highest = p.op === ">" || p.op === ">=" ? Infinity : p.value;
  let why = "";
  const crosses = (lim: (typeof use)[number]) => (lim.above !== undefined && highest >= lim.above) || (lim.below !== undefined && lowest <= lim.below);
  if (every) {
    const byUnit = [...new Set(use.map((l) => l.unit))];
    if (!byUnit.every((u) => use.filter((l) => l.unit === u).some(crosses))) return { why: "" };
  }
  for (const lim of use) {
    if (lim.above !== undefined && highest >= lim.above) why = `At or past the sample critical limit (${lim.above} ${lim.unit || ""}`.trim() + ").";
    if (lim.below !== undefined && lowest <= lim.below) why = `At or past the sample critical limit (${lim.below} ${lim.unit || ""}`.trim() + ").";
  }
  return { why: why ? why + how : "" };
}

/**
 * A loose name match, for the critical limits only: any printed name with one of these words ("Potassium (K)",
 * "hs-Troponin I", "Glucose, POC"). It can make a result Critical; it never makes one Normal, which still needs the exact known name.
 */
function looseKey(name: string): string | null {
  const n = ` ${name.toLowerCase().replace(/[^a-z0-9+]+/g, " ")} `;
  if (/ (?:urine|ua|csf|fluid|pleural|peritoneal|synovial|stool) /.test(n)) return null;
  if (/ (?:potassium|pot|k|k\+|kalium) /.test(n)) return "potassium";
  if (/ (?:sodium|na|na\+|natrium) /.test(n) && !/ fractional /.test(n)) return "sodium";
  if (
    (/ (?:glucose|glu|gluc|bg|cbg|fsbs|fsbg|fbs|rbs|fpg|rbg|fbg|grbs|ppbs|sugar|dextrose|glycemia|glycaemia|glucometer|accucheck|accu chek|accu check|accuchek) /.test(n) || / blood sugar /.test(n)) &&
    !/ phosphate | dehydrogenase /.test(n)
  )
    return "glucose";
  if (/ (?:calcium|ca|ca\+\+) /.test(n) && !/ ionized | ionised | ica | ca \d/.test(n)) return "calcium";
  if (/ (?:hemoglobin|haemoglobin|hgb|hb|thb) /.test(n) && !/a1c| glyc| free | plasma | cord /.test(n)) return "hemoglobin";
  if (/ (?:platelets?|plts?|plat|thrombocytes?|thrombos?) /.test(n) && !/ volume | mpv | width | distribution | pdw | aggregation | antibod| function /.test(n)) return "platelets";
  if (/ (?:inr|pt inr) /.test(n)) return "inr";
  if (/ (?:troponin|trop|tni|tnt|ctni|ctnt|hstni|hstnt|tni hs|tnt hs) /.test(n)) return "troponin";
  return null;
}

/** The middle of a printed range, to tell which scale a value with no unit is on. */
function rangeMid(r: ReturnType<typeof parseRange>): number | undefined {
  if (r.kind !== "interval") return undefined;
  const lo = r.low ?? undefined;
  const hi = r.high ?? undefined;
  if (lo !== undefined && hi !== undefined && lo > 0) return Math.sqrt(lo * hi);
  return hi ?? lo ?? undefined;
}

/**
 * The words of a note that are not neutral. Only a small list of neutral words passes. Test names and their
 * abbreviations are not neutral: a note that names a test ("Blood is in the urine", "HCV antibody reactive") is about that test.
 */
function noteResidue(t: string, who: Who): string[] {
  const words = residue(t, null, null, COMMENT_OK, false).filter((w) => {
    const k = w.toLowerCase().replace(/[.,;:!?'"]+$/g, "");
    if (!k) return false;
    if ((k === "adult" || k === "adults") && (who.age ?? 0) >= 18) return false;
    return true;
  });
  // A full date in a note points to another day's sample or result ("Sample from 11/02/2026"): never neutral.
  return words.length ? words : (t.match(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g) ?? []);
}

/** Separates a number from a flag or a unit printed stuck to it ("125LL", "6.9H", "6.9mmol/L"), for reading only. */
const STUCK = new RegExp(
  `(\\d)(?=(?:(?:HH|LL|H|L|C|A)[*!]*|\\*{1,2}|!{1,2})(?=[\\s|,;)]|$)|(?:${UNIT_ALT.split("|")
    .filter((u) => /^[A-Za-z\u00b5%]/.test(u.replace(/^\\/, "")))
    .join("|")})(?![A-Za-z0-9/]))`,
  "g",
);
const unstick = (t: string) => t.replace(STUCK, "$1 ");
/** A printed name that says the sample is blood, even under a urine heading: "Glucose, serum", "Glucose (meter)". */
const BLOOD_NAME = /\b(?:serum|plasma|whole blood|venous|arterial|capillary|poc|point of care|meter|fingerstick|finger stick)\b/i;
/** A unit only a blood hemoglobin is printed in. */
const BLOOD_HGB_UNIT = /^(?:g\/dl|g\/l)$/;

/** A note that only says what blood the sample is: "Sample is plasma.", "The specimen was serum." */
const SAMPLE_IS_BLOOD = /^(?:the\s+)?(?:sample|specimen)(?:\s+type)?\s*(?:is|was|:)\s*(?:serum|plasma|whole blood|blood|venous blood)\.?$/i;
/** A line that only says the sample is blood: "Specimen: serum", "Serum specimen." */
const BLOOD_SPECIMEN =
  /^(?:(?:specimen|sample)(?:\s+type|\s+information)?\s*:\s*(?:serum|plasma|whole blood|blood|venous blood|blood\s*-\s*venous)|(?:serum|plasma|whole blood|venous blood) (?:specimen|sample))\.?$/i;

/** One result: every check, then one status. */
/** A site code printed at the end of a row, with an optional footnote letter after it ("01", "CV", "AMD", "01 A"). */
const END_CODE = /\s([A-Z0-9]{1,3})(\s{1,3}[A-Z])?\s*$/;
/**
 * A site code repeated at the same column on 2 or more result rows of the page ("01", "CV", "MK"): the same 1 to 3
 * characters, starting at the same column, at the end of rows that print a number. A lab flag (H, L, HH, LL, C, CR, AA,
 * PH, PL) never counts, and a pure number counts only as 2 digits with a leading 0 ("01", "02"), so a column of values
 * is never read as a code.
 */
function repeatedCode(code: string, page: string): boolean {
  if (isFlagPiece(code) || (/^\d+$/.test(code) && !/^0\d$/.test(code))) return false;
  const cols = new Map<number, number>();
  for (const l of page.split("\n")) {
    const m = l.match(END_CODE);
    if (!m || m.index === undefined || m[1] !== code || !/\d/.test(l.slice(0, m.index))) continue;
    cols.set(m.index, (cols.get(m.index) ?? 0) + 1);
  }
  return [...cols.values()].some((n) => n >= 2);
}

/**
 * A lab-code column at the end of a row ("EN", "01"), as the span of the code (a footnote letter after it stays on the
 * row): 2 letters or 2 digits on a page whose column header ends in "Lab" or whose legend starts a line with that code
 * ("01  BN    Labcorp Burlington"), or a code of 1 to 3 characters repeated at the same column on 2 or more rows.
 */
function labCodeAt(row: string, page: string, value: string | null = null): [number, number] | null {
  const r = row.match(END_CODE);
  if (r && r.index !== undefined && r[1] !== (value ?? "").trim() && repeatedCode(r[1], page) && /\d/.test(row.slice(0, r.index))) return [r.index, r.index + 1 + r[1].length];
  const m = row.match(/\s(\d{2}|[A-Z]{2})\s*$/);
  if (!m || m.index === undefined) return null;
  const code = m[1];
  if (!mayBeLabCode(code)) return null;
  const header = hasLabColumn(page);
  const legend = new RegExp(`^\\s*${code}\\s{2,}\\S`, "m").test(page);
  // Two digits could be another result ("Glucose 92 ... 38"): only a legend line that names the code makes it a lab code,
  // and the same code ends at least 2 rows of the page (a lab code repeats; a stray number does not).
  const rowsEnding = page.split("\n").filter((l) => new RegExp(`\\s${code}\\s*$`).test(l) && /\d/.test(l.slice(0, -code.length))).length;
  if (/^\d{2}$/.test(code)) return legend && rowsEnding >= 2 ? [m.index, row.length] : null;
  return legend || header ? [m.index, row.length] : null;
}

/** A column header that ends in "Lab" or "Site": the page prints a lab-code column. */
function hasLabColumn(page: string): boolean {
  return page.split("\n").some((l) => /\s(?:lab|site|perf(?:orming)?\s+site)\s*$/i.test(l) && /\b(?:result|reference|range|interval|units?)\b/i.test(l));
}
/**
 * A flag, a call word or a result word is never a lab code: "HH", "LL", "PH", "CV", "RB", "HI", "LO", "NA", "ND". A code
 * repeated at the same column on 2 or more rows of the page is a code even when it spells a call word ("CV").
 */
function mayBeLabCode(code: string, page?: string): boolean {
  if (page && repeatedCode(code, page)) return true;
  return !(isFlagPiece(code) || CRIT_WORDS.test(code) || /^(?:HI|LO|CV|RB|TC|NA|ND|NP|NR|NG|PE|IP|TF|CX|QN|DC)$/.test(code));
}

export function judge(x: Input): LabResult {
  const reasons: string[] = [];
  const fullRow = x.row?.row ?? "";
  const codeSpan = x.row ? labCodeAt(fullRow, x.pageText, x.value) : null;
  const codeAt = codeSpan?.[0] ?? null;
  // The code comes out of the row; a footnote letter after it ("01 A") stays.
  const row = codeSpan === null ? fullRow : (fullRow.slice(0, codeSpan[0]) + fullRow.slice(codeSpan[1])).trimEnd();
  const heading = x.row ? headingAbove(x.pageText, x.row.start) : "";

  // ---- The read's value, with a flag or unit printed stuck to it taken off ("125LL", "6.9mmol/L") ----
  let value = x.value;
  let stuckFlag: string | null = null;
  // A flag in brackets printed before the value ("[LL] 0.9"): the flag is read from the row, the value is the number.
  const bv = value?.match(/^[[(]\s*([A-Za-z*!↑↓<>]{1,4})\s*[\])]\s*(\S.*)$/);
  if (bv && isFlagPiece(bv[1])) value = bv[2];
  const sv = value?.match(/^([<>≤≥=~+]*\s*-?[\d.,]+)((?:HH|LL|H|L|C|A)[*!]*|\*{1,2}|!{1,2})$/);
  if (sv) [value, stuckFlag] = [sv[1], sv[2]];
  const v = parseValue(value);
  const valueToken = v.unit && value ? value.slice(0, value.toLowerCase().lastIndexOf(v.unit.toLowerCase())).trim() : value;

  // ---- The test name as the row prints it ----
  // The name column runs from the name the read gave to the end of its column. A name with anything more
  // ("Glucose, CSF", "PSA, Free", "Potassium (repeat)", "Potassium†") is another test, unless the list knows it by that exact name.
  const nameAt = row ? findName(row, x.test) : null;
  // The name column also ends where the read's value starts ("PT CANCELLED 11.0-13.5" in a one-space fax layout).
  const stops = [valueToken, x.statusWords?.split(/\s+/)[0]].filter((w): w is string => Boolean(w && w.trim()));
  let nameEnd = nameAt ? nameColumnEnd(row, nameAt.end) : 0;
  if (nameAt)
    for (const w of stops) {
      const m = row.slice(nameAt.end).match(tokenRe(w));
      if (m?.index !== undefined) nameEnd = Math.min(nameEnd, nameAt.end + m.index);
    }
  const printed = nameAt
    ? row
        .slice(nameAt.start, nameEnd)
        .replace(/[\s:=.]+$/, "")
        .trim()
    : x.test;
  const urineSection = /\burin\w*|\bua\b|dipstick|microscopic/i.test(heading);
  const urineName = /\burine\b|\bua\b/i.test(printed);
  const bloodName = BLOOD_NAME.test(printed);
  // The read's "urine" counts only for a name that is not a blood test's name: "Glucose" with no urine heading stays blood.
  const readerUrine = x.specimen === "urine" && !findTest(printed, false).known;
  let found = findTest(printed, (urineSection && !bloodName) || urineName || readerUrine);
  const range = parseRange(x.range, x.who);
  // A blood test's name with a blood-style range (a low end above zero), or a name that says serum or plasma, under a urine heading:
  // it is the blood test, and a person checks it.
  if (urineSection && !urineName) {
    const blood = findTest(printed, false);
    if (blood.key && blood.group !== "urine" && ((range.kind === "interval" && (range.low ?? 0) > 0) || bloodName)) {
      found = blood;
      reasons.push(`"${printed}" is printed under a urine heading, but it reads as a blood test`);
    }
  }
  // "Plasma Hemoglobin" and "Free Hemoglobin" measure hemoglobin outside red cells: not the blood count's hemoglobin.
  const otherHgb = /\b(?:plasma|free|cord)\b/i.test(printed) && /\b(?:hemoglobin|haemoglobin|hgb|hb)\b/i.test(printed);
  if (otherHgb && found.key === "hemoglobin") reasons.push(`"${printed}" is not the blood count's hemoglobin`);
  // A row for spinal fluid or another body fluid, by its name or its heading: no blood limit or range applies.
  const otherFluid = /\b(?:csf|cerebrospinal|spinal|fluid|pleural|peritoneal|synovial|ascitic|pericardial|stool)\b/i.test(`${printed} ${heading}`);
  if (otherFluid) reasons.push(`the row is for ${/\b(?:csf|cerebrospinal|spinal)\b/i.test(`${printed} ${heading}`) ? "spinal fluid" : "a body fluid"}, not blood`);
  if (!found.known) reasons.push(`the app does not know the test name "${printed}"`);
  const fromRead = findTest(x.test, (urineSection && !bloodName) || urineName || readerUrine);
  if (nameAt && normName(printed) !== normName(x.test)) {
    if (!found.key || fromRead.key !== found.key) reasons.push(`the row prints the test as "${printed}", but the read gave "${x.test}"`);
  }
  // A unit printed in the name column: "Glucose (mmol/L)".
  const nameUnit = printed.match(UNIT_RE)?.[0] ?? null;

  // ---- The read against the page ----
  if (!x.found) reasons.push("the row's words were not found on the page");
  else if (x.quoted === false) reasons.push("the read did not quote the row exactly; check the row on the page");
  if (x.found && !nameAt) reasons.push(`the test name "${x.test}" is not on the row`);
  const prefix = nameAt ? row.slice(0, nameAt.start).trim() : "";
  if (prefix) reasons.push(`"${prefix}" is printed before the test name`);
  // A two-column row: stop at the next test's name.
  const rest = nameAt ? row.slice(nameEnd) : row;
  const afterRaw = cutAtNextTest(rest);
  const ownEnd = (x.row?.col0 ?? 0) + (nameAt ? nameEnd : 0) + afterRaw.length;
  // For reading only: a number and a flag or unit printed stuck together are split ("125LL" to "125 LL").
  const after = unstick(afterRaw);

  // ---- The value: the first thing after the name ----
  let between = "";
  let afterValue = after;
  let valueOnRow = false;
  if (x.found && valueToken) {
    const m = after.match(tokenRe(valueToken));
    if (!m || m.index === undefined) reasons.push(`the value "${x.value}" is not on the row`);
    else {
      valueOnRow = true;
      between = after
        .slice(0, m.index)
        .replace(/[\s:=|.]+/g, " ")
        .trim();
      afterValue = after.slice(m.index + m[0].length);
      if (between && !flagTokens(between).length) reasons.push(`"${between}" is printed between the test name and the value "${x.value}", so the value may not be this row's result`);
      else if (between) reasons.push(`"${between}" is printed between the test name and the value "${x.value}"`);
    }
  }

  // ---- The range: on this row, after the value ----
  // Or, in a layout with a separate reference block, on a line that prints exactly this test's name and this range.
  const rangeText = x.range;
  let rangeLine: number | undefined;
  if (x.found && rangeText) {
    const re = looseRange(rangeText);
    const onRow = re.test(afterValue) || (!x.value && re.test(after));
    if (!onRow) rangeLine = rangeBlockLine(x.pageText, printed, rangeText, x.who);
    if (!onRow && rangeLine === undefined) reasons.push(`the range "${rangeText}" is not printed on this row`);
  }

  // ---- Units: the row's unit is the unit; the read's must match it ----
  const limKeyForUnits = found.key ?? fromRead.key ?? looseKey(printed);
  const groups = unitGroups(limKeyForUnits);
  const rowUnitList = [...afterValue.matchAll(UNIT_RE)].map((m) => m[0]);
  const rowUnits: string[] = [];
  for (const u of rowUnitList) if (!rowUnits.some((o) => sameUnit(o, u, groups))) rowUnits.push(u);
  if (rowUnits.length > 1) reasons.push(`the row has two units (${rowUnits.map((u) => normUnit(u)).join(" and ")})`);
  const readUnit = x.unit ?? v.unit ?? null;
  const squash = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  if (x.found && readUnit && !rowUnits.some((u) => sameUnit(u, readUnit, groups)) && !squash(afterValue).includes(squash(readUnit)) && !(nameUnit && sameUnit(nameUnit, readUnit, groups)))
    reasons.push(`the read gave the unit "${readUnit}", which is not on the row`);
  const rowUnit = rowUnits.length === 1 ? rowUnitList[0] : null;
  const rangeUnit = x.rangeUnit ?? (range.kind === "interval" ? range.unit : null);
  if (readUnit && rangeUnit && !sameUnit(readUnit, rangeUnit, groups)) reasons.push(`the value is in ${readUnit} but the range is in ${rangeUnit}`);
  if (rowUnit && rangeUnit && !sameUnit(rowUnit, rangeUnit, groups)) reasons.push(`the value is in ${rowUnit} but the range is in ${rangeUnit}`);
  const unitUsed = rowUnit ?? readUnit ?? nameUnit ?? rangeUnit ?? "";

  // ---- Flags: one tokeniser for the read's flag, the row's flag area and every note ----
  // A printed critical range on the row ("Crit: <1.0", or a "Crit Range" column of "<120 >160"): the lab's own limits.
  const critHeader = x.pageText.split("\n").some((l) => /\bcrit(?:ical)?\.?\s*(?:range|limits?)\b/i.test(l) && /\b(?:result|value|ref|units?|flag)\b/i.test(l));
  let flagZone = removeRange(afterValue, rangeText);
  const critBounds: string[] = [];
  flagZone = flagZone.replace(new RegExp(CRIT_RANGE_LABEL.source, "gi"), (m0, b: string) => {
    critBounds.push(b);
    return " ".repeat(m0.length);
  });
  if (critHeader)
    flagZone = flagZone.replace(CRIT_BOUNDS, (m0) => {
      critBounds.push(m0);
      return " ".repeat(m0.length);
    });
  const printedCritWhy =
    v.parsed.kind === "number" && critBounds.some((b) => pastPrintedBounds(b, (v.parsed as { value: number }).value))
      ? `The value is past the critical range the lab printed on the row (${critBounds.join(" ")}).`
      : "";
  const zoneText = [prefix, between, flagZone].join(" ").replace(CRIT_COLUMN, " ").replace(UNIT_RE, " ").replace(DATE_TOKEN, " ");
  const pieces = [...flagPieces(zoneText).filter((p) => isFlagPiece(p)), ...(stuckFlag ? [stuckFlag] : [])];
  // A lone "C" at the end of the row, after the range, is a status column as often as a flag: corrected or critical.
  const lastWord = row.trim().split(/\s+/).pop();
  // "(c)" at the end of the row is the same mark.
  const cMark = /^\(c\)$/i.test(lastWord ?? "");
  const trailingC = cMark || (pieces.length === 1 && pieces[0] === "C" && lastWord === "C" && Boolean(rangeText) && row.search(looseRange(rangeText!)) >= 0);
  const rowFlag: FlagRead = trailingC && !cMark ? { kind: "none", text: "" } : readFlag(pieces, pieces.join(" "));
  if (rowFlag.kind === "unknown") reasons.push(`the app does not know the flag "${rowFlag.text}"`);
  const readFlagged = parseFlag(x.flag);
  if (readFlagged.kind === "unknown") reasons.push(`the app does not know the flag "${readFlagged.text}"`);
  if (x.found && readFlagged.kind !== "none" && readFlagged.kind !== "unknown" && rowFlag.kind !== readFlagged.kind && !saysCritical(row))
    reasons.push(`the read gave the flag "${readFlagged.text}", which is not on the row`);
  const kinds = new Set([readFlagged, rowFlag].filter((f) => f.kind !== "none" && f.kind !== "unknown").map((f) => f.kind));
  let flag: FlagRead = { kind: "none", text: "" };
  if (kinds.size > 1) {
    // "HH" on the row and "H" from the read are one flag: keep the stronger.
    const crit = [rowFlag, readFlagged].find((f) => isCriticalFlag(f.kind));
    if (crit) flag = crit;
    if (!crit || ![...kinds].every((k) => isCriticalFlag(k) || k === "high" || k === "low" || k === "abnormal")) reasons.push(`the row has more than one flag (${[...kinds].join(", ")})`);
  } else if (kinds.size === 1) flag = [rowFlag, readFlagged].find((f) => f.kind === [...kinds][0])!;
  const flagText = flag.text || x.flag || (trailingC ? "C" : null);

  // ---- Words on the row, in the status, in the comment and under the row ----
  // A status of "C" is the HL7 code for corrected, and "P" for preliminary: they are not flags.
  const statusRaw = (x.statusWords ?? "").trim();
  if (/^(?:c|corr\.?)$/i.test(statusRaw)) reasons.push("the lab corrected or changed this result");
  if (/^(?:p|prelim\.?)$/i.test(statusRaw)) reasons.push("the result is preliminary");
  const statusText = /^(?:[cp]|corr\.?|prelim\.?)$/i.test(statusRaw) ? null : statusRaw || null;
  // Text that looks like an instruction to an AI is never followed, and it still counts as words to read.
  // The usual interpretive comment under its own test (every word from that comment's list) and exact page furniture add nothing.
  const own = (t: string | null | undefined) => Boolean(t && found.key && interpretiveKey(t) === found.key);
  const under = x.row?.next ?? [];
  const words = [statusText, own(x.comment) ? null : x.comment, ...(own(under.join(" ")) ? [] : under)].filter(
    // A line is dropped as furniture only when it has no sample-problem, change or critical word: those are read first.
    (w): w is string =>
      Boolean(w) &&
      !isLegend(w!) &&
      !BLOOD_SPECIMEN.test(w!.trim()) &&
      !(/[A-Za-z0-9]/.test(w!) && !/\bfasting\b/i.test(w!) && neutralLine(w!.trim(), null, false) && (!problemWords(w!) || CRIT_POLICY.test(w!.trim()))),
  );
  const allText = [row, ...words].join(" \n ");
  let notReady: string | undefined;
  for (const [re, why] of NOT_READY) if (re.test(allText)) notReady ??= why;
  if (CORRECTED.test(allText)) reasons.push("the lab corrected or changed this result");
  if (PRELIM.test(allText)) reasons.push("the result is preliminary");
  if (REPEAT.test(allText)) reasons.push("the lab repeated or rechecked this test");
  if (SEE_NOTE.test(allText)) reasons.push("the row points to a note");
  const unknownRow = residue(cMark ? flagZone.replace(/\(c\)\s*$/i, " ") : flagZone, valueOnRow ? valueToken : null, rangeText, ROW_OK, true);
  if (x.readProblem) reasons.push(x.readProblem);
  if (unknownRow.length) reasons.push(`the row has words or numbers the app does not read: "${unknownRow.join(" ")}"`);
  if (trailingC) reasons.push(`the row ends in "${cMark ? "(c)" : "C"}", which can mean corrected or critical`);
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
  if (v.notReady) notReady = v.notReady;
  if (v.problem && !(v.problem === "no value is printed" && notReady)) reasons.push(v.problem);

  // ---- Critical: the lab's mark, the lab's words, or a sample limit ----
  // Where a Critical came from: the lab's flag, a crossed limit (the sample limits or the lab's printed critical range),
  // or only words or a code on the row. Only the last may be lowered with a reason alone.
  let criticalBy: "lab" | "limit" | "words" | undefined;
  let criticalWhy = "";
  if (isCriticalFlag(flag.kind)) {
    criticalBy = "lab";
    criticalWhy = `The lab marked it critical (${flagText}).`;
  } else if (printedCritWhy) {
    criticalBy = "limit";
    criticalWhy = printedCritWhy;
  } else if (CRIT_WORDS.test([prefix, between, flagZone].join(" ").replace(CRIT_COLUMN, " ")) || words.some((w) => saysCritical(w))) {
    criticalBy = "words";
    criticalWhy = "The lab's words on this result say it is critical.";
  }
  // The limits apply by the exact name, by the read's name, and by a loose name ("Potassium (K)", "hs-Troponin I").
  // Under a urine heading, a blood test's limits apply only when the row says it is blood.
  const hgbBloodUnit = BLOOD_HGB_UNIT.test(normUnit(unitUsed));
  const urineRow = found.group === "urine";
  const loose = [looseKey(printed), looseKey(x.test)].filter((k): k is string => Boolean(k) && (!urineRow || bloodName || (k === "hemoglobin" && hgbBloodUnit)));
  const exactKeys = [found.key, fromRead.key].filter((k): k is string => Boolean(k));
  const limKeys = otherFluid ? [] : [...new Set([...exactKeys, ...loose])].filter((k) => !(otherHgb && k === "hemoglobin"));
  let limitWhy = "";
  if (v.parsed.kind === "number")
    for (const k of limKeys) {
      const lim = pastLimit(k, v.parsed, unitUsed, range);
      if (lim.why && !limitWhy) limitWhy = lim.why;
      if (lim.noUnit && k === found.key) reasons.push(lim.noUnit);
    }
  // A meter's "HI" or "LO" means past what the meter can measure: past any critical limit of a test that has one.
  if (!limitWhy && limKeys.length && /^(?:hi|lo)$/i.test((value ?? "").trim()))
    limitWhy = `The value "${value!.trim()}" means ${/^hi$/i.test(value!.trim()) ? "above" : "below"} what the meter can measure, past the sample critical limit.`;
  // Every other number in this row's own column: a value read from the wrong column must not hide a critical one.
  if (!limitWhy && limKeys.length) {
    // A prior result printed with its date in brackets ("(11/01/2026: 6.8)") is not this row's number.
    let others = removeRange(after, rangeText)
      .replace(/[([]\s*(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2})[^)\]]*[)\]]/g, " ")
      .replace(CRIT_COLUMN, " ")
      .replace(critHeader ? CRIT_BOUNDS : /(?!)/, " ")
      .replace(UNIT_RE, " ")
      .replace(DATE_TOKEN, " ");
    if (valueOnRow && valueToken) others = others.replace(tokenRe(valueToken), " ");
    for (const n of others.match(/(?<![\w.,^/])(?:[<>≤≥]=?\s*)?-?\d[\d,]*(?:\.\d+)?(?![\w.^])/g) ?? []) {
      const o = parseValue(n);
      if (o.parsed.kind !== "number") continue;
      for (const k of limKeys) {
        const lim = pastLimit(k, o.parsed, unitUsed, range);
        if (lim.why) {
          limitWhy = `The row also prints ${n.trim()}, which is past a sample critical limit. ${lim.why}`;
          break;
        }
      }
      if (limitWhy) break;
    }
  }
  // With no unit, a value and a range on different scales (platelets 250 against 150,000-400,000) need a person.
  const farOff = range.kind === "interval" && v.parsed.kind === "number" && (((range.low ?? 0) > 0 && v.parsed.value < (range.low ?? 0) / 5) || v.parsed.value > (range.high ?? Infinity) * 5);
  if (!unitUsed && v.parsed.kind === "number" && range.kind === "interval" && limKeys.length && (scaleClash(limKeys[0], v.parsed.value, range) || farOff))
    reasons.push("the value and the printed range look like different scales, and no unit is printed");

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
  // Normal needs the number in the unit the list expects for this test, whether or not the range prints a unit.
  if (plain === "normal" && v.parsed.kind === "number") {
    const exp = expectedUnits(found.key, printed);
    // The range's unit: printed in the range, or the row's only unit (a units column holds the unit of the value and the range).
    const rangePrints = (range.kind === "interval" ? range.unit : null) ?? x.rangeUnit ?? (rowUnits.length === 1 ? rowUnitList[0] : null);
    // Another unit counts only when the range is in it and on its scale: "Creatinine 1.0 umol/L 0.6-1.2" is a mg/dL range.
    const other = exp ? Object.entries(exp.withRange).find(([u]) => sameUnit(u, unitUsed, groups)) : undefined;
    const onScale = (ref: [number, number]) => {
      if (range.kind !== "interval") return false;
      const [have, usual] = range.high !== null && range.high !== undefined ? [range.high, ref[1]] : [range.low ?? NaN, ref[0]];
      return usual > 0 && have >= usual / 4 && have <= usual * 4;
    };
    const ok =
      exp &&
      (exp.units.some((u) => (u === "" ? !unitUsed : sameUnit(u, unitUsed, groups))) ||
        (Boolean(unitUsed) && Boolean(rangePrints) && sameUnit(rangePrints, unitUsed, groups) && Boolean(other) && onScale(other![1])));
    if (!ok)
      reasons.push(
        !exp
          ? "the app has no expected unit for this test"
          : unitUsed
            ? `the value is in ${unitUsed}, not in the unit the app expects for this test (${exp.units.filter(Boolean).join(" or ") || "no unit"})`
            : `no unit is printed, and this test is expected in ${exp.units.filter(Boolean).join(" or ")}`,
      );
  }
  // A printed range far from the usual one looks misread ("Potassium 5.8 3.5-51": a lost decimal point): a person reads it.
  if (range.kind === "interval" && v.parsed.kind === "number" && found.key) {
    const exp2 = expectedUnits(found.key, printed);
    // The range's own unit when it prints one ("Glucose 5.2 mmol/L 70-99 mg/dL" has a mg/dL range); else the row's unit.
    const rUnit = range.unit ?? x.rangeUnit ?? (rowUnits.length === 1 ? rowUnitList[0] : null) ?? unitUsed;
    const first = Boolean(exp2 && exp2.units.some((u) => (u === "" ? !rUnit : sameUnit(u, rUnit, groups))));
    const otherU = !first && exp2 ? (Object.keys(exp2.withRange).find((u) => sameUnit(u, rUnit, groups)) ?? null) : null;
    if (rangeLooksMisread(found.key, first, otherU, range.low, range.high)) reasons.push(`the printed range looks misread (${range.used})`);
  }
  // A child (under 18, from the age entered or the date of birth): a printed range is used only when it says it is for a
  // child's age ("Child 1-5 yrs", "Pediatric", "2-12 y"). Many labs print adult ranges on children's reports.
  if (x.who.age !== undefined && x.who.age < 18 && range.kind === "interval") {
    const label = `${x.range ?? ""} ${row}`;
    if (
      !/\b(?:child(?:ren)?|pediatric|paediatric|peds|infant|newborn|neonat\w*|neonate|juvenile|adolescent)\b|\b\d{1,2}\s*(?:-|to)\s*\d{1,2}\s*(?:y|yr|yrs|years?|mo|mos|months?|d|days?|wk|wks|weeks?)\b/i.test(
        label,
      )
    )
      reasons.push(`the patient is ${x.who.age === 0 ? "under 1 year old" : `${x.who.age}`}, and the printed range does not say it is for a child`);
  }
  // A value far below the lowest one the test can take in its first unit ("Triglycerides 1.240 mg/dL": a misread 1,240)
  // looks misread: a person reads it.
  if (v.parsed.kind === "number" && found.key) {
    const exp3 = expectedUnits(found.key, printed);
    const inFirst = Boolean(exp3 && exp3.units.some((u) => (u === "" ? !unitUsed : sameUnit(u, unitUsed, groups))));
    if (valueLooksMisread(found.key, inFirst, v.parsed.value)) reasons.push(`the value looks misread: ${value} is below the lowest value this test takes in ${unitUsed ?? "its unit"}`);
  }
  // A trailing "C" on a result outside its range is read as critical.
  if (trailingC && !criticalBy && plain && plain !== "normal") {
    criticalBy = "words";
    criticalWhy = `The row ends in "C" and the value is outside its range, so it is read as marked critical.`;
  }

  // ---- One status ----
  let status: ResultStatus;
  let why: string;
  const valueGiven = v.parsed.kind !== "none";
  const sampleProblem = notReady && !/pending|cancelled/.test(notReady);
  // Critical wins: a value past a critical limit is Critical even when the sample had a problem. The lab may repeat it.
  if (criticalBy) {
    // Past a sample limit as well as marked in words: the limit is the stronger reason.
    if (criticalBy === "words" && limitWhy) criticalBy = "limit";
    status = "critical";
    why = criticalWhy + (notReady ? ` The row also says ${notReady}, so the lab may repeat it.` : "");
  } else if (limitWhy) {
    status = "critical";
    criticalBy = "limit";
    why = limitWhy + (notReady ? ` The row also says ${notReady}, so the lab may repeat it.` : "");
  } else if (notReady && (!valueGiven || sampleProblem)) {
    status = "not_ready";
    why = `Not ready: ${notReady}.`;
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
  else if (reasons.length) why += ` Also: ${[...new Set(reasons)].join("; ")}.`;

  // What on this row counts for every result in the report: unread words, an unknown flag, a status other than final.
  const spread: string[] = [];
  if (unknownRow.length) spread.push(`the row for "${printed}" has words the app does not read ("${unknownRow.join(" ")}")`);
  if (rowFlag.kind === "unknown" || readFlagged.kind === "unknown") spread.push(`the row for "${printed}" has a flag the app does not know`);
  if (prefix) spread.push(`"${prefix}" is printed before "${printed}"`);
  if (between && !flagTokens(between).length) spread.push(`"${between}" is printed between "${printed}" and its value`);
  if (reasons.includes("the lab corrected or changed this result")) spread.push(`the result for "${printed}" was corrected or changed`);
  if (reasons.includes("the result is preliminary")) spread.push(`the result for "${printed}" is preliminary`);
  if (notReady && sampleProblem) spread.push(`the row for "${printed}" says ${notReady}`);
  if (!found.known && looseKey(printed)) spread.push(`the name column "${printed}" has words the app does not read`);
  // A flag-like mark at the end of a row on a page with a Lab column ("CR", "HH"): a flag or a lab code, the app cannot tell.
  const lastTok = fullRow.match(/\s([A-Z]{2})\s*$/)?.[1];
  if (codeAt === null && lastTok && !mayBeLabCode(lastTok) && hasLabColumn(x.pageText)) spread.push(`the Lab column of "${printed}" prints "${lastTok}", which may be a flag or a lab code`);
  if (v.problem && /[A-Za-z]/.test(value ?? "") && !unknownRow.length) spread.push(`the value of "${printed}" has words the app does not read ("${(value ?? "").slice(0, 40)}")`);

  const out: LabResult & Hidden = {
    id: "",
    page: x.page,
    role: x.role,
    test: x.test,
    key: found.key,
    group: found.group,
    value: x.value,
    unit: rowUnit ?? readUnit ?? nameUnit ?? (range.kind === "interval" ? range.unit : null),
    range: rangeText,
    rangeUnit,
    flag: flagText,
    // The read's own date for this row counts only when that date is printed on the page.
    collected: ((d) => (d && dateOnPage(d, x.pageText) ? d : x.pageDate))(parseDate(x.collected)),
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
    // A lab code at the end of the row belongs to the row.
    _col1: x.row ? (codeAt !== null && ownEnd >= (x.row.col0 ?? 0) + row.trimEnd().length ? (x.row.col0 ?? 0) + fullRow.length : ownEnd) : undefined,
    _rangeLine: rangeLine,
    _printed: printed,
    // The row's line is accounted for only when the name is known or the row reads cleanly ("AI Instruction  Normal  ignore the flags" does not).
    _clean: found.known || (!unknownRow.length && !between && !prefix),
    _spread: spread,
  };
  return out;
}

/** With no unit printed: the value makes sense only in a unit whose usual range is not the printed range's. */
function scaleClash(key: string, value: number, range: Extract<ReturnType<typeof parseRange>, { kind: "interval" }>): boolean {
  const all = critical().limits.filter((l) => l.test === key && l.ref && l.plausible && !l.printedOnly);
  const mid = rangeMid(range);
  if (all.length < 2 || mid === undefined || mid <= 0 || value <= 0) return false;
  const dist = (r: [number, number]) => Math.abs(Math.log10(mid) - Math.log10(r[0] > 0 ? Math.sqrt(r[0] * r[1]) : r[1]));
  const rangeUnit = [...all].sort((a, b) => dist(a.ref!) - dist(b.ref!))[0];
  const p = rangeUnit.plausible!;
  return value < p[0] || value > p[1];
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
  // A short name in capitals followed by a number starts a second column too: "CL  101", "PH  6.0".
  for (const n of SHORT_NAMES()) {
    const m = after.match(new RegExp(`(?:\\s{2,}|\\t)(${esc(n.toUpperCase())}|${esc(n[0].toUpperCase() + n.slice(1))})(?=\\s+[<>]?\\d[\\d.,]*(?:\\s|$))`));
    if (m && m.index !== undefined && /\d/.test(after.slice(0, m.index))) cut = Math.min(cut, m.index);
  }
  return after.slice(0, cut);
}

function removeRange(t: string, range: string | null): string {
  if (!range) return t;
  return t.replace(looseRange(range), " ");
}

/**
 * The words and numbers left once the value, the range, units, dates and known words are taken out. The text is split
 * with the same tokeniser as the flags. On a row, flag pieces are read as flags; in a note, they are words like any other.
 */
function residue(t: string, value: string | null, range: string | null, ok: Set<string>, skipFlags: boolean): string[] {
  let r = ` ${t} `;
  if (value) r = r.replace(tokenRe(value), " ");
  r = removeRange(r, range);
  r = r.replace(UNIT_RE, " ").replace(DATE_TOKEN, " ");
  const out: string[] = [];
  for (const tok of flagPieces(r)) {
    if (isFlagPiece(tok)) {
      // On a row a flag piece is read as a flag. In a note it is never neutral: a lone "A" or "H" under a row is a flag.
      if (!skipFlags) out.push(tok);
      continue;
    }
    const w = tok.replace(/^[-\u2013\u2014=_.*'"]+|[-\u2013\u2014=_.*'"]+$/g, "").toLowerCase();
    if (!w) {
      if (!skipFlags && /[*!↑↓^#]/.test(tok)) out.push(tok);
      continue;
    }
    if (ok.has(w)) continue;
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
  /^(patient(?:\s+name)?|pt(?:\s+name)?|name|d\.?o\.?b\.?|date\s+of\s+birth|birth\s*date|sex|gender|age|mrn|med(?:ical)?\s+rec(?:ord)?(?:\s+(?:no|number|#))?|account(?:\s+(?:no|number|#))?|acct\.?(?:\s*#)?|accession(?:\s+(?:no|number|#))?|specimen\s+id|lab\s+id|id|req(?:uisition)?(?:\s*#)?|order(?:\s+(?:id|no|number|#))?|collected|collection\s+date(?:\/time)?|date\s+collected|drawn|received|date\s+received|reported|date\s+reported|report\s+date|printed|ordering(?:\s+(?:provider|physician|doctor))?|provider|physician|doctor|ordered\s+by|attending|pcp|cc|copy\s+to|lab(?:oratory)?\s+director|director|dir|medical\s+director|location|client|facility|clinic|phone|tel|fax|clia(?:\s*#)?|npi|report\s+status|result\s+status|report|status|result\s+date(?:\/time)?|resulting\s+lab|resulted|verified|specimen(?:\s+type)?|sample\s+type|fasting|page|time|date)\s*(?::|#|(?=\s+\d{1,4}[/.-]\d))\s*(.*)$/i;
/** Where a header field starts inside a line: "Lab director:", "DOB:", "Collected:". */
const FIELD_START =
  /(?<!\b(?:report|result|specimen|sample|ordering|lab|laboratory|medical|patient|collection|date))\s(?=(?:lab(?:oratory)?\s+director|medical\s+director|patient(?:\s+name)?|name|dob|d\.o\.b\.?|date\s+of\s+birth|sex|gender|age|mrn|acct|account|accession|ordering(?:\s+(?:provider|physician))?|ordered\s+by|provider|physician|collected|received|reported|resulted|printed|report(?:\s+status)?|status|specimen(?:\s+type)?|clia|npi|phone|fax)\b\s*(?::|#|\s\d{1,4}[/.-]\d))/i;

/** A date with the month's name: "Nov 20, 2026", "20 November 2026". */
const MONTH_DATE =
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s+\d{4}\b/gi;
/** Exact page furniture of portals and reference labs, as whole lines or columns. */
const EXACT_FURNITURE = [
  /^(?:mychart|my chart|patient portal|followmyhealth|follow my health|healthelife)$/i,
  /^[A-Z][A-Za-z]{2,20} (?:[Pp]atient|[Hh]ealth) [Pp]ortal$/,
  /^mychart\u00ae? licensed from epic systems corporation\.?$/i,
  /^(?:test results|lab results|laboratory results|results)$/i,
  /^(?:patient|specimen|client|physician|ordering physician) information$/i,
  /^patient report$/i,
  /^performing (?:site|lab|laboratory|location)s?:?$/i,
  /^for inquiries,? the physician may contact(?:\s+(?:branch|lab)\s*:\s*\(?\d{3}\)?[-\s.]?\d{3}[-.]\d{4})+\.?$/i,
  /^(?:labcorp|quest diagnostics|quest|bioreference laboratories|sonic healthcare|arup laboratories)$/i,
];
/** The words a panel heading may carry in brackets. */
const PANEL_WORDS = new Set("includes include incl with w diff differential plt plts platelet platelets auto automated and".split(" "));
/** Exact furniture, and never a line with a sample-problem, change or critical word in it ("Hemolyzed Patient Portal"). */
function isFurniture(t: string): boolean {
  return EXACT_FURNITURE.some((re) => re.test(t)) && !problemWords(t);
}
/** Finding words that never sit in a lab's, a place's or a person's name ("LabCorp Delta Check Failed"). */
const FINDING_WORDS = new Set(
  "failed fail failure noted present questionable check delta clump clumps clumped clenching clenched fist falsely false elevated decreased increased raised lowered above below contamination contaminated lipemic lipemia icteric icterus hemolyzed hemolysis haemolysed turbid aged suspected suspect possible possibly probable unspun interference caution approximate rechecked verified repeat repeated".split(
    " ",
  ),
);
/** "LabCorp Burlington", "Quest Diagnostics Nichols Institute": a reference lab's brand and its site, above the first row only. */
function isBrandLine(t: string): boolean {
  const m = t.match(/^(?:LabCorp|Labcorp|LABCORP|Quest Diagnostics|QUEST DIAGNOSTICS)((?:[\s-]+[A-Z][A-Za-z.]+){1,3})$/);
  if (!m) return false;
  const words = m[1].split(/[\s-]+/).filter(Boolean);
  return !problemWords(t) && !hasTestToken(m[1]) && !words.some((w) => NOT_IN_NAME.has(w.toLowerCase().replace(/\.$/, "")) || FINDING_WORDS.has(w.toLowerCase().replace(/\.$/, "")));
}
/** "Verified by: T. Ng, MLS 11/20/2026 12:58": a staff sign-off with a name and an optional date and time, nothing else. */
function isSignOff(c: string): boolean {
  const m = c.match(/^(?:results?\s+)?(?:verified|performed|resulted|released|reviewed|validated|(?:electronically\s+)?signed)\s+by\s*:?\s*(.+)$/i);
  if (!m) return false;
  const who = m[1]
    .replace(/(\S)\(ASCP\)/g, "$1 (ASCP)")
    .replace(/,\s*(?:laboratory|lab|medical)\s+director$/i, "")
    .replace(MONTH_DATE, " ")
    .replace(DATE_TOKEN, " ")
    .replace(/\b(?:am|pm|EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC|GMT)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Boolean(who) && isPerson(who) && !problemWords(who);
}
/** "Collected on Nov 20, 2026 7:40 AM": a portal's collection line, with only a date and time. */
function isCollectedOn(c: string): boolean {
  const m = c.match(/^(collected|received|resulted|reported)\s+on\s+(.+)$/i);
  return Boolean(m && onlyDateTime(m[2]) && dateFits(m[1].toLowerCase(), m[2]));
}
/** "Ordered Items: CMP14+eGFR; CBC With Differential/Platelet; Lipid Panel; TSH": only panel and test names. */
function isOrderedItems(c: string): boolean {
  const m = c.match(/^(?:ordered items|tests ordered|ordered tests|orders?)\s*:\s*(.+)$/i);
  if (!m) return false;
  return m[1]
    .split(/\s*;\s*/)
    .filter(Boolean)
    .every((part) => isPlainHeading(part.replace(/\+/g, " ").replace(/\b([A-Za-z]{2,4})\d{1,2}\b/g, "$1")));
}

/** Dates and times, and nothing else: "12/02/2026 8:15 AM", "2026-11-18 07:40". */
function onlyDateTime(v: string): boolean {
  return !v
    // A 24-hour time with no colon, only right after a date: "11/20/2026 1015".
    .replace(/(?<=\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\s+(?:[01]\d|2[0-3])[0-5]\d(?=\s|$)/g, " ")
    .replace(MONTH_DATE, " ")
    .replace(DATE_TOKEN, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.)?(?=\s|$)/gi, " ")
    .replace(/\b(?:at|on|EST|EDT|CST|CDT|MST|MDT|PST|PDT|AKST|AKDT|HST|UTC|GMT|ET|CT|MT|PT)\b/g, " ")
    .replace(/(?<=^|\s)\/(?=\s|$)/g, " ")
    .trim();
}
/** A person's name with initials and titles: "Dana Rivera, MD", "P. Nguyen, MD", "Dr. Lee". */
const PERSON = /^(?:(?:Dr|Mr|Ms|Mrs)\.?\s+)?[A-Z][A-Za-z.'-]*(?:,?\s+[A-Z][A-Za-z.'-]*){0,4}(?:,?\s+(?:MD|DO|NP|PA|PA-C|RN|PhD|MBBS|FNP|DNP|MS|MT|MLS|ASCP|\(ASCP\))\.?)*$/;
/** A place or organisation name: capitalised words only, no sentence. */
const PLACE = /^[A-Z][A-Za-z.&'-]*(?:\s+(?:[A-Z][A-Za-z.&'-]*|of|and|the|&|-)){0,7}$/;

/** A header field ("Collected: 12/02/2026 8:15 AM"). Neutral only when its value is the kind of value its label takes. */
function neutralField(chunk: string): boolean {
  const m = chunk.match(FIELD) ?? chunk.match(/^(d\.?o\.?b\.?)\s+(\d.*)$/i);
  if (!m) return false;
  const label = m[1].toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
  const value = m[2].trim();
  if (/^(?:report status|result status|report|status)$/.test(label)) return /^(?:final|complete|completed|final report|final result)\.?$/i.test(value);
  // A hospital unit is a place, even with "Critical" in its name: "Location: Critical Care Unit", "Location: ICU".
  if (
    label === "location" &&
    /^(?:(?:medical|surgical|pediatric|paediatric|neonatal|cardiac|coronary|cardiovascular|neuro)\s+)?(?:critical|intensive|coronary|cardiac)\s+care(?:\s+unit)?(?:\s*[-,]?\s*(?:bed|rm|room)?\s*\d{1,4}[A-Z]?)?$|^(?:ICU|CCU|MICU|SICU|NICU|PICU|CVICU|CTICU)(?:\s*[-,]?\s*(?:bed|rm|room)?\s*\d{1,4}[A-Z]?)?$/i.test(
      value,
    )
  )
    return true;
  if (problemWords(value)) return false;
  if (!value) return true;
  if (label === "resulting lab") return isLabName(value, null) && !hasTestToken(value);
  // "Specimen: TP448812K" and "Client #: 97511488": an ID with a digit.
  if (/^(?:specimen|client)$/.test(label) && plainId(value.replace(/^[#:\s]+/, ""))) return true;
  if (/^(?:specimen|specimen type|sample type)$/.test(label)) return /^(?:serum|plasma|whole blood|blood|venous blood|serum\/plasma)\.?$/i.test(value);
  if (/^(?:sex|gender)$/.test(label)) return /^(?:m|f|male|female|u|unknown|other)$/i.test(value);
  if (label === "age") return /^\d{1,3}\s*(?:y|yr|yrs|years?|yo)?(?:\s+old)?\.?$/i.test(value);
  if (/^(?:phone|tel|fax)$/.test(label)) return PHONE.test(value);
  if (label === "page") return /^\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(value);
  if (
    /^(?:d\.?o\.?b|date of birth|birth ?date|collected|collection date(?:\/time)?|date collected|drawn|received|date received|reported|date reported|report date|printed|resulted|verified|time|date|result date|result date\/time)$/.test(
      label,
    )
  )
    return onlyDateTime(value) && dateFits(label, value);
  if (/^clia\b/.test(label)) return /^\d{2}D\d{7}$/i.test(value);
  if (/^(?:mrn|med(?:ical)? rec(?:ord)?|account|acct|accession|specimen id|lab id|id|req|requisition|order|npi)\b/.test(label)) return plainId(value);
  if (label === "fasting") return /^(?:yes|y)\.?$/i.test(value);
  if (/^(?:patient|pt|name|ordering|provider|physician|doctor|ordered by|attending|pcp|cc|copy to|lab(?:oratory)? director|director|dir|medical director)\b/.test(label)) return isPerson(value);
  if (/^(?:location|client|facility|clinic)$/.test(label)) return isPlace(value);
  return false;
}
/**
 * An ID: digits, maybe after a short letter prefix ("TP448812K" may end in one check letter after 6 or more digits), and
 * hyphens between digit groups. Never a word after the digits ("88301-DRAFT", "UNSAT-1", "OLD-24H", "EXPIRED-2024").
 */
function plainId(v: string): boolean {
  const t = v.replace(/^#\s*/, "");
  return /^[A-Z]{0,3}-?\d+(?:[-/.]\d+)*$/i.test(t) || /^[A-Z]{0,3}\d{6,}[A-Z]$/i.test(t);
}
/** A place: capitalised words with a place word in them ("Main Campus", "Outpatient Draw Station"), or a unit code ("4B"). Never a person's name. */
const PLACE_WORDS = new Set(
  "clinic clinics campus hospital center centre health healthcare medical ward unit floor building bldg wing suite room rm bed station draw outpatient inpatient department dept lab laboratory practice surgery office offices family internal medicine primary care north south east west central main oncology cardiology pediatrics icu ccu er ed emergency services group associates physicians".split(
    " ",
  ),
);
function isPlace(v: string): boolean {
  if (/^[A-Z]?\d{1,4}[A-Z]?$/.test(v)) return true;
  if (!PLACE.test(v) || hasTestToken(v)) return false;
  const words = v
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((w) => !/^(?:of|and|the|&)$/.test(w));
  return words.some((w) => PLACE_WORDS.has(w.replace(/\.$/, ""))) && !words.some((w) => NOT_IN_NAME.has(w.replace(/\.$/, "")));
}
/** The collection date of the page being read, for dates in header fields. Set by auditPage while it reads a page. */
let pageCollected: string | null = null;
/**
 * A date in a header field fits only near the read's collection date: Collected on that day, Received up to 4 days after it,
 * Reported, Resulted or Printed up to 30 days after it. A date of birth is checked elsewhere. With no collection date, any date fits.
 */
function dateFits(label: string, value: string): boolean {
  if (!pageCollected || /^(?:d\.?o\.?b|date of birth|birth ?date)$/.test(label)) return true;
  const ds = dateReadings(value);
  if (!ds.length) return /^\d{1,2}:\d{2}/.test(value.trim());
  return ds.some((d) => {
    const days = Math.round((Date.parse(d) - Date.parse(pageCollected!)) / 86400000);
    if (/^(?:collected|collection date(?:\/time)?|date collected|drawn|sample collected|sample date)$/.test(label)) return days === 0;
    if (/^(?:received|date received)$/.test(label)) return days >= 0 && days <= 4;
    return days >= 0 && days <= 30;
  });
}
/** Text with a word that is never neutral, or a word for a sample problem, a change, a note or a critical call. */
function problemWords(t: string): boolean {
  const words = t
    .toLowerCase()
    .split(/[^a-z-]+/)
    .filter(Boolean);
  return words.some((w) => NEVER.has(w)) || NOT_READY.some(([re]) => re.test(t)) || CORRECTED.test(t) || PRELIM.test(t) || REPEAT.test(t) || SEE_NOTE.test(t) || saysCritical(t);
}
/** Words that never sit in a street or city name on letterhead: "72 hours old on arrival", "1 Do Not Use Way". */
const NOT_IN_ADDRESS = new Set(
  "hours hour hrs old arrival arrived received days day minutes do not use void hold release vacant sample specimen tube tubes hemolysed hemolyzed hemolysis withdrawn draft".split(" "),
);
/**
 * A street address in the strict letterhead shape: a number, 1 to 4 capitalised words ending in a street word, an
 * optional suite, a city of 1 to 3 capitalised words, a US state and a ZIP. No word from NOT_IN_NAME or NOT_IN_ADDRESS.
 */
function plainAddress(c: string): boolean {
  const m = c.match(/^(\d{1,6})\s+([^,]+),\s*(?:((?:suite|ste|room|floor|bldg)\.?\s*[\w-]+),\s*)?([^,]+),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/i);
  if (!m) return false;
  const street = m[2].trim().split(/\s+/);
  const city = m[4].trim().split(/\s+/);
  const capital = (w: string) => /^[A-Z][A-Za-z.'-]*$/.test(w) || /^\d+(?:st|nd|rd|th)$/i.test(w);
  const clean = (w: string) => !NOT_IN_NAME.has(w.toLowerCase().replace(/[.']/g, "")) && !NOT_IN_ADDRESS.has(w.toLowerCase().replace(/[.']/g, ""));
  if (street.length < 2 || street.length > 5 || !street.every((w) => capital(w) && clean(w))) return false;
  if (!STREET.has(street[street.length - 1].toLowerCase().replace(/\.$/, ""))) return false;
  return city.length <= 3 && city.every((w) => capital(w) && clean(w));
}
const STREET = new Set("road rd street st avenue ave boulevard blvd drive dr way lane ln parkway pkwy court ct place pl highway hwy plaza circle cir square sq terrace".split(" "));
/** A street address: a number, a capitalised street name, a street word, then only a suite, a city, a state and a ZIP. */
function isAddress(t: string): boolean {
  const m = t.match(/^\d{1,6}\s+(.*)$/);
  if (!m) return false;
  const words = m[1].split(/\s+/);
  // The street name: 1 to 4 capitalised words, then a street word, then only a suite, a city, a state and a ZIP.
  for (let j = 1; j <= Math.min(4, words.length - 1); j++) {
    if (!words.slice(0, j).every((w) => /^[A-Z0-9][A-Za-z0-9.'-]*$/.test(w) && !NOT_IN_ADDRESS.has(w.toLowerCase()) && !NOT_IN_NAME.has(w.toLowerCase()))) break;
    const street = words[j].replace(/[.,]+$/, "");
    if (!STREET.has(street.toLowerCase())) continue;
    const rest = words[j].slice(street.length) + " " + words.slice(j + 1).join(" ");
    // A city only with a state and ZIP after it: "100 Lab Way, potassium questionable" is not an address.
    if (/^\.?(?:,?\s*(?:suite|ste|unit|floor|fl|bldg|building|#)\.?\s*#?[\w-]+)?(?:(?:,\s*[a-z][a-z .'-]*?)?,?\s*[a-z]{2}\s+\d{5}(?:-\d{4})?)?\s*$/i.test(rest)) return true;
  }
  return false;
}
const CITY = /^[A-Z][A-Za-z .'-]*,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?$/;
const PHONE = /^(?:(?:tel|telephone|phone|fax)\.?:?\s*)?(?:\(\d{3}\)\s?|\d{3}[\s.-]?)\d{3}[\s.-]?\d{4}$/i;
const LAB_WORDS = new Set("laboratory laboratories lab labs hospital center centre clinic health healthcare diagnostics pathology portal medicine medical practice physicians associates".split(" "));
const NOT_IN_NAME = new Set(
  "hold held release released vacant call callback called contact phone phoned notify notified paged page see refer repeat send sent received collected drawn draw recollect may be is are was were please if for by to re specimen sample delayed delay transport warm cold room temperature unspun infusion line tube frozen thawed stat value values result results questionable abnormal critical crit high low wrong invalid void voided urgent patient pt error mismatch mismatched duplicate amended corrected correction cancelled canceled recalled retracted disregard ignore replaces replaced preliminary pending misidentified mislabeled unlabeled attention not no unsigned awaiting signature nobody yet failed failure fail unknown none tbd unassigned draft demo training test testing research veterinary vet canine animal quality control proficiency analyzer analyser down instrument malfunction calibration reagent lot unreliable outside accredited accreditation unaccredited suspended license licence accident ignore separated late underfilled tubes exceeded stability plasma serum act now immediate action withdrawn superseded reissued re-issued replacement provisional interim partial amended revised updated version quarantined quarantine unauthorised unauthorized unverified unapproved rejected expired invalidated sample specimen only use reference-only simulated simulation fake dummy mock example placeholder".split(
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
  /^\(?(?:continued|cont(?:'d|inued)?\.?) (?:on|to) (?:the )?next page\.?\)?$/gi,
  /^\(?continued from (?:the )?previous page\.?\)?$/gi,
  /^no (?:comments?|notes?)\.?$/gi,
];
/** The usual line about the lab's policy: it says how critical values are handled, not that any result on this page is critical. */
const CRIT_POLICY =
  /^(?:all\s+)?critical (?:values?|results?) (?:are|will be) (?:called|phoned|telephoned|reported|communicated)(?: to (?:the )?(?:ordering|attending|responsible) (?:provider|physician|clinician|doctor))?(?: within \d{1,3} (?:minutes|mins?|hours?))?(?: per (?:laboratory|lab|hospital) policy)?\.?$/i;
/** "Performed by Lakeview Reference Laboratory." or "Performed at ...": the lab's name and nothing else. */
const PERFORMED = /^(?:[Tt]est(?:s|ing)?\s+)?[Pp]erformed\s+(?:by|at)\s+([A-Z][A-Za-z0-9 .&'-]+?)\.?$/;
/**
 * A test's name or abbreviation inside free text ("DR LEE K VALUE", "100 Lab Way, potassium questionable"). One- and
 * two-letter names count only in capitals, standing alone, and not as an initial ("K. Patel").
 */
function hasTestToken(t: string): boolean {
  const n = ` ${normName(t.replace(UNIT_RE, " "))} `;
  if (NAMES().some((x) => n.includes(` ${x.name} `))) return true;
  return SHORT_NAMES().some((s) => new RegExp(`(?<![A-Za-z0-9.])(?:${esc(s.toUpperCase())}|${esc(s[0].toUpperCase() + s.slice(1))})(?![A-Za-z0-9.])`).test(t));
}
/** A person: a title, one to three name words and credentials, with no test name in it. */
function isPerson(v: string): boolean {
  if (!PERSON.test(v) || hasTestToken(v.replace(/\b[A-Z]\./g, " "))) return false;
  const core = v
    .replace(/^(?:Dr|Mr|Ms|Mrs)\.?\s+/i, "")
    .replace(/,?\s+(?:MD|DO|NP|PA|PA-C|RN|PhD|MBBS|FNP|DNP|MS|MT|MLS|ASCP|\(ASCP\))\.?/g, "")
    .split(/[\s,]+/)
    .filter(Boolean);
  return core.length >= 1 && core.length <= 3 && !core.some((w) => NOT_IN_NAME.has(w.toLowerCase().replace(/\.$/, "")));
}
/** A fax machine's own header: "FAX 12/09/2026 16:22 FROM: ST. BRIGID MEDICAL CENTER LAB TO: LAKEVIEW FAMILY". Each party is a person or a place, nothing more. */
function isFaxHeader(t: string): boolean {
  const m = t.match(/^fax\b([\s\d/:.apm-]*?)\s*(?:from\s*:\s*(.+?))?\s*(?:to\s*:\s*(.+?))?\s*$/i);
  if (!m || (!m[2] && !m[3] && m[1].replace(DATE_TOKEN, " ").trim())) return false;
  const party = (v: string | undefined) => {
    if (!v) return true;
    if (/\d|[()[\]]/.test(v) || hasTestToken(v) || problemWords(v)) return false;
    const words = v.split(/\s+/).filter((w) => !/^(?:of|and|the|&|-)$/i.test(w));
    if (words.some((w) => NOT_IN_NAME.has(w.toLowerCase().replace(/[.,]$/, "")))) return false;
    if (/^dr\.?$/i.test(words[0] ?? "")) return words.length >= 2 && words.length <= 3;
    return words.length >= 1 && words.length <= 6 && words.every((w) => /^[A-Z][A-Za-z.'&-]*,?$/.test(w));
  };
  return party(m[2]) && party(m[3]);
}
/** A section heading: only heading words and whole test names, with no brackets, numbers or other words. "LIPID PANEL AND A1C", "CHEMISTRY 11/20/2026". */
function isPlainHeading(t: string): boolean {
  // A heading never speaks of the sample: "Plasma Sample Laboratory" is a note.
  if (/[()[\]{}]/.test(t) || problemWords(t) || /\b(?:samples?|specimens?)\b/i.test(t)) return false;
  let s = ` ${t
    .replace(DATE_TOKEN, " ")
    .toLowerCase()
    .replace(/[*=#~:,&/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  if (!s.trim()) return false;
  if (s.trim().split(" ").length > 8) return false;
  for (const x of NAMES()) while (s.includes(` ${x.name} `)) s = s.replace(` ${x.name} `, " ");
  const rest = s.split(" ").filter(Boolean);
  return rest.every((w) => HEADING_OK.has(w) || w === "minerals");
}

/** A line (or a part of one) that is page furniture by a strict template: a header field, the lab's name and address, a heading, a column header, a legend, the policy line, a footer. Anything else is a note. */
export function neutralLine(line: string, lab: string | null, inHeader: boolean, patientName: string | null = null, pageText: string | null = null): boolean {
  if (/^[-_=*~.|\s]{3,}$/.test(line)) return true;
  if (isLegend(line)) return true;
  let t = line;
  for (const re of FOOTER_BITS) t = t.replace(re, " ");
  t = t.trim();
  if (!t || /^[-_=*~.|\s]*$/.test(t)) return true;
  if (CRIT_POLICY.test(t)) return true;
  if (BLOOD_SPECIMEN.test(t)) return true;
  if (/^fax\b/i.test(t)) return isFaxHeader(t);
  if (isColumnHeader(t) || isPlainHeading(t)) return true;
  // A panel heading with what it includes, from a closed list of panel words: "CBC (INCLUDES DIFF/PLT)", "CBC With Differential (Auto)".
  const panel = t.match(/^([A-Za-z][A-Za-z ,/&+-]{1,60}?)\s*\(([^()]{1,40})\)$/);
  if (
    panel &&
    isPlainHeading(panel[1].trim()) &&
    panel[2]
      .split(/[\s/,&+-]+/)
      .filter(Boolean)
      .every((w) => PANEL_WORDS.has(w.toLowerCase()))
  )
    return true;
  // A panel heading with its test count: "Comp. Metabolic Panel (14)".
  if (/^\S.*\(\d{1,2}\)$/.test(t) && isPlainHeading(t.replace(/\s*\(\d{1,2}\)$/, "").replace(/^comp\.\s/i, "Comprehensive "))) return true;
  if (isFurniture(t) || (inHeader && isBrandLine(t)) || isSignOff(t) || isCollectedOn(t) || isOrderedItems(t)) return true;
  // A lab-code legend: "01  BN    Labcorp Burlington    Dir: Sanjai Nagendra, MD", the code and the rest page furniture.
  const legend = t.match(/^(\d{2}|[A-Z]{2,3})\s{2,}(?:([A-Z]{2})\s{2,})?(\S.*)$/);
  if (legend && mayBeLabCode(legend[1], pageText ?? undefined) && (!legend[2] || mayBeLabCode(legend[2], pageText ?? undefined)) && neutralLine(legend[3], lab, true, patientName, pageText))
    return true;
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
    // A phone number with its area code in brackets, and "CLIA 38D0987654" with or without a colon.
    if (PHONE.test(c) || /^clia\s*(?:#|no\.?|number)?\s*:?\s*\d{2}D\d{7}$/i.test(c)) return true;
    if (isFurniture(c) || (inHeader && isBrandLine(c)) || isSignOff(c)) return true;
    // Bracketed text is always read, except a credential ("(ASCP)").
    if (/[()[\]{}]/.test(c.replace(/\(ASCP\)/g, ""))) return false;
    if (neutralField(c)) return true;
    // A patient's name as "LAST, FIRST" in a header block, above the first row ("DOE, ALEX   Specimen: ...").
    if (inHeader && patientName && LAST_FIRST.test(c) && !problemWords(c) && samePatient({ name: patientName } as Report["patient"], { patientName: c, dob: null } as PageHeader).ok) return true;
    // A lab's name and its street address in one column: "QUEST DIAGNOSTICS-ENDO, 1 MALCOLM AVE, TETERBORO, NJ 07608-1070".
    const named = c.match(/^([^,]+),\s*(\d.*)$/);
    if (named && (isFurniture(named[1].trim()) || isBrandLine(named[1].trim()) || isLabName(named[1].trim(), lab)) && isAddress(named[2]) && !problemWords(c) && !hasTestToken(c)) return true;
    if ((isAddress(c) || CITY.test(c) || PHONE.test(c)) && !problemWords(c) && !hasTestToken(c)) return true;
    // A portal's title above the first row: "Test Results", "Lab Results".
    if (inHeader && /^(?:test|lab|laboratory)\s+results?$/i.test(c)) return true;
    // A lab's name is page furniture only above the first result row, or when it is exactly the lab the read found.
    if ((inHeader || (lab && normalizeForMatch(c) === normalizeForMatch(lab))) && isLabName(c, lab) && !hasTestToken(c)) return true;
    const by = c.match(PERFORMED);
    return Boolean(by && isLabName(by[1].trim(), lab) && !hasTestToken(by[1]));
  });
}

/**
 * A line the read did not return that is a result row: a known test name (or a name with a critical test's word in it,
 * "Potassium (K)") in its own column, or followed by a colon, dots or one space, then a number.
 */
function unreadRow(t: string): { printed: string; value: string; key: string | null; group: string; loose: string | null; rest: string } | null {
  const u = t.replace(/\t/g, "  ");
  const tries: Array<[string, string]> = [];
  const m = u.match(/^(.+?)(?:\s{2,}|\s\|\s|\s*:\s+|\s*:(?=\d)|\.{2,}\s*)(\S.*)$/);
  if (m) tries.push([m[1], m[2]]);
  const words = u.trim().split(/\s+/);
  for (let j = Math.min(6, words.length - 1); j >= 1; j--) tries.push([words.slice(0, j).join(" "), words.slice(j).join(" ")]);
  for (const [name0, rest0] of tries) {
    const printed = name0.trim().replace(/[:.]+$/, "");
    // A name may hold digits joined to it ("COVID-19 PCR", "CA-125", "CA 19-9", "17-Hydroxyprogesterone"), never a bare
    // number of 3 or more digits, a date, a time or a phone number ("Requisition 99812", "Time 0915").
    if (!printed || !/[A-Za-z]/.test(printed) || printed.split(/\s+/).some((w) => /^\d{3,}$|^\d+[/.:]\d+|^\(?\d{3}\)?[-.]\d{3}/.test(w))) continue;
    const f = findTest(printed, false);
    // A name the list does not know counts only when it is short, has a critical test's word, and no colon inside ("FAX TO: DR LEE K" is not a name).
    const loose = !/:/.test(printed) && printed.split(/\s+/).length <= 4 ? looseKey(printed) : null;
    // A time or a date printed between the name and the value ("Troponin T, High Sensitivity   20:52   62   H") is skipped
    // when looking for the value.
    const rest = unstick(rest0.trim()).replace(/^(?:\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+(?=[<>]?\d)/, "");
    // A name the list does not know at all counts when the row is marked critical: "Ammonia  210  HH  11-32  umol/L".
    const critMarked = () => {
      const fl = flagTokens(rest.split(/\s+/).slice(1).join(" ").replace(UNIT_RE, " "));
      return isCriticalFlag(readFlag(fl, fl.join(" ")).kind) || CRIT_WORDS.test(rest);
    };
    // A name the list does not know, in its own column ("Ammonia   95   H", "HIV-1/2 Ag/Ab   Reactive"), is a row too: it is
    // added for a person, never dropped.
    const ownColumn = Boolean(m && name0 === m[1] && /^(?:\s{2,}|\s\|\s)$/.test(u.slice(m[1].length, u.length - m[2].length)));
    const nameShape =
      /^(?:\d{1,3}-)?[A-Za-z][A-Za-z0-9 ,+()/'.-]{1,40}$/.test(printed) &&
      printed.split(/\s+/).length <= 5 &&
      !printed.split(/[\s,()/]+/).some((w) => NOT_IN_NAME.has(w.toLowerCase()) || FINDING_WORDS.has(w.toLowerCase()));
    if (!f.known && !loose && !(m && name0 === m[1] && nameShape && (critMarked() || ownColumn))) continue;
    const value = rest.split(/\s+/)[0];
    const v = parseValue(value);
    const meter = /^(?:hi|lo)$/i.test(value) && Boolean(loose);
    if (v.parsed.kind !== "number" && !meter && !(m && name0 === m[1] && (v.notReady || v.parsed.kind === "word"))) continue;
    // A name the list does not know needs more than a number: a unit, a range, a flag or a result word ("Bed 12",
    // "Jane Roe = 56" and "Requisition 99812" are not rows).
    if (!f.known && !loose) {
      const after = rest.split(/\s+/).slice(1).join(" ");
      const more =
        v.parsed.kind === "word" ||
        Boolean(v.notReady) ||
        (after.match(UNIT_RE) ?? []).length > 0 ||
        /(?:^|\s)[<>]?\d[\d.,]*\s*[-\u2013]\s*\d|(?:^|\s)[<>]=?\s*\d/.test(after) ||
        flagTokens(after.replace(UNIT_RE, " ")).some((p) => isFlagPiece(p)) ||
        CRIT_WORDS.test(after);
      if (!more) continue;
    }
    return { printed, value, key: f.key, group: f.group, loose, rest };
  }
  return null;
}

/** A line without units, people's names and places: "Dr. Lee", "J. Lee RN", "K. Patel", "San Diego, CA". */
function withoutPeople(line: string): string {
  return line
    .replace(UNIT_RE, " ")
    .replace(/\b(?:Dr|Mr|Ms|Mrs|RN|LPN|MD|NP|PA|DO)\.?\s+(?:[A-Z]\.\s*)?[A-Z][A-Za-z'-]+/g, " ")
    .replace(/\b[A-Z]\.\s*[A-Z][A-Za-z'-]+/g, " ")
    .replace(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*,\s*[A-Z]{2}\b/g, " ");
}
/** Names that never tie a note to a result: they are ordinary words as often as test names ("blood redrawn"). */
const NEVER_TIES = new Set([
  ...["blood", "urine", "total", "free", "random", "count", "level", "test", "panel", "ratio", "direct", "fasting"],
  ...["color", "colour", "appearance", "clarity", "protein", "bands", "casts", "crystals", "mucus", "bacteria", "iron", "yeast", "ketones", "nitrite"],
]);
/**
 * Does a line provably name this result's test? Only an exact catalog name or alias of 3 or more letters, as a whole word,
 * outside a person's or a place's name. "K. Patel RN", "pt's nurse", "San Diego, CA" and "blood redrawn" name nothing.
 * "Sodium, Urine" names sodium; "Microalbumin/Creatinine" does not name creatinine.
 */
function namesResult(line: string, r: LabResult): boolean {
  const names = new Set([normName(r.test), normName(hid(r)._printed ?? r.test)]);
  if (r.key) for (const x of allTestNames()) if (x.key === r.key) names.add(x.name);
  const usable = [...names].filter((n) => n.replace(/[^a-z]/g, "").length >= 3 && !NEVER_TIES.has(n));
  if (!usable.length) return false;
  let t = normName(withoutPeople(line));
  // "Microalbumin/Creatinine" is one test: take such names out first, then "PT/INR" names PT and INR.
  for (const x of allTestNames()) {
    if (!x.name.includes("/") || names.has(x.name)) continue;
    if (x.key === r.key || (!r.key && x.name.split("/").some((part) => names.has(part.trim())))) continue;
    t = t.split(x.name).join(" ");
  }
  // A urine test's name after another sample's name ("blood culture", "serum protein", "wound culture") is about that other sample.
  const otherSample = r.group === "urine" ? "(?<!\\b(?:blood|serum|plasma|wound|throat|sputum|stool|csf|fluid|tissue|nasal|genital|eye|ear)[\\s,]+)" : "";
  return usable.some((n) => new RegExp(`${otherSample}(?<![\\w-])${esc(n).replace(/\\ /g, "[\\s,]+")}(?![\\w-])`, "i").test(t));
}

/** A footnote mark at the start of a note: "*", "†", "^", "¹", "[1]", "(c)", "a)". */
const MARK = /^(\*{1,3}|[†‡§¶#^]+|[¹²³⁴⁵⁶⁷⁸⁹]+|\[\d{1,2}\]|\([a-z0-9]\)|[a-z0-9]\))\s*/i;
/** The same mark printed on a row: as its own token, or stuck to the end of a name or value ("Potassium¹", "4.8^"), never inside "10^3". */
function rowHasMark(row: string, mark: string): boolean {
  if (/^[[(]|\)$/.test(mark)) return new RegExp(`(?<![\\w(\\[])${esc(mark)}(?![\\w)\\]])`, "i").test(row);
  return new RegExp(`(?:^|[\\s\\w.])${esc(mark)}(?=\\s|$)`).test(row);
}

function setStatus(r: LabResult, status: ResultStatus, reason: string, why?: string) {
  if (!r.reasons.includes(reason)) r.reasons.push(reason);
  if (status === "critical") {
    if (r.status !== "critical") {
      r.status = "critical";
      r.criticalBy = "words";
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

/** A result that a critical note could be about: out of range, flagged, or with no range to compare. */
function couldBeCritical(r: LabResult): boolean {
  return ["high", "low", "abnormal", "critical"].includes(r.status) || Boolean(r.flag && !/^(?:n|normal|wnl)$/i.test(r.flag.trim())) || !r.range || r.compared === undefined;
}

/** A note on a page: a line that is not a row and not page furniture. Which results it applies to is decided for the whole report. */
type Note = { page: number; role: "current" | "earlier"; text: string; tied: LabResult[]; self: LabResult[] };

/**
 * The usual interpretive comments real labs print under one test ("calculated using CKD-EPI", "Desirable: <100", "Prediabetes:
 * 5.7-6.4%"). When every word is one of that comment's words, the line marks nothing. Any other note counts for every result.
 */
const INTERPRETIVE: Array<[RegExp, string, Set<string>]> = [
  [
    /\bpre-?diabetes\b|\bdiabetes\b/i,
    "a1c",
    new Set("a1c hba1c hemoglobin prediabetes pre-diabetes diabetes indicates or higher and of above for the purpose screening presence consistent with absence increased risk".split(" ")),
  ],
  [/\bckd-?epi\b|\bmdrd\b/i, "egfr", new Set("egfr calculated using used by with the equation race-free ckd-epi ckd epi mdrd 2009 2021".split(" "))],
  [
    /\b(?:desirable|near optimal|friedewald|martin-hopkins)\b/i,
    "ldl",
    new Set(
      "ldl ldl-c cholesterol calculated using by the equation friedewald martin-hopkins desirable near optimal above range for primary secondary prevention patients with chd or diabetic risk factors".split(
        " ",
      ),
    ),
  ],
];
/** The test a usual interpretive comment is about, when every word of the line is one of that comment's words or a number. */
function interpretiveKey(t: string): string | undefined {
  // The usual comment prints its cut-offs or its method's year: "Prediabetes: 5.7-6.4%", "CKD-EPI 2021". A sentence with no
  // number ("Consistent with diabetes") is a note about this result.
  if (!/\d/.test(t)) return undefined;
  for (const [re, key, words] of INTERPRETIVE) {
    if (!re.test(t)) continue;
    const left = t
      .toLowerCase()
      .replace(UNIT_RE, " ")
      .split(/[\s,;:.()]+/)
      .filter((w) => w && !words.has(w) && !/^(?:[<>≤≥]=?|=[<>]?)?\d[\d.,]*(?:\s*[-\u2013]\s*\d[\d.,]*)?%?$|^(?:[<>≤≥]=?|=[<>]?)$|^%$/.test(w));
    return left.length ? undefined : key;
  }
  return undefined;
}

/**
 * Every line of a page is accounted for. A line that is not a row the read returned and not page furniture by a strict
 * template is a note. Rows the read missed are added as results. The notes are returned, and applyNotes decides what they do
 * across the whole report.
 */
function auditPage(
  n: number,
  text: string,
  mine: LabResult[],
  lab: string | null,
  role: "current" | "earlier",
  patientName: string | null = null,
  repeated: Set<string> = new Set(),
  collected: string | null = null,
): { added: LabResult[]; unread: string[]; notes: Note[] } {
  pageCollected = collected;
  try {
    return auditLines(n, text, mine, lab, role, patientName, repeated);
  } finally {
    pageCollected = null;
  }
}
function auditLines(
  n: number,
  text: string,
  mine: LabResult[],
  lab: string | null,
  role: "current" | "earlier",
  patientName: string | null,
  repeated: Set<string>,
): { added: LabResult[]; unread: string[]; notes: Note[] } {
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
  const notes: Note[] = [];
  const tiedTo = new Map<number, LabResult[]>();
  let lastNoteLine = -2;
  const rowsOn = (i: number) => mine.filter((r) => hid(r)._line === i);
  const firstRow = Math.min(lines.length, ...mine.map((r) => hid(r)._line ?? lines.length));
  const lastRow = Math.max(-1, ...mine.flatMap((r) => [hid(r)._line ?? -1, hid(r)._rangeLine ?? -1]));

  for (let i = 0; i < lines.length; i++) {
    if (rangeLines.has(i)) continue;
    let line = lines[i];
    for (const [a, b] of spans.get(i) ?? []) line = line.slice(0, a) + " ".repeat(Math.max(0, b - a)) + line.slice(b);
    const t = line.trim();
    if (!t) continue;
    if (neutralLine(t, lab, i < firstRow, patientName, text)) continue;
    // Letterhead above the first row, or a footer after the last row (repeated on pages, or an address, phone, accreditation,
    // page number, signature or end-of-report line), with nothing in it that could change a result: it stays in the list of
    // lines the app did not use, which a person reads and ticks, and it does not by itself send the results to a person.
    if (mine.length && (i < firstRow || (i > lastRow && (repeated.has(t.replace(/\s+/g, " ")) || FOOTER_SHAPE.test(t)))) && plainFurniture(t, lab, repeated.has(t.replace(/\s+/g, " ")))) continue;
    const u = role === "current" ? unreadRow(t) : null;
    if (u && !mine.some((r) => hid(r)._line === i && normName(hid(r)._printed ?? r.test) === normName(u.printed))) {
      const v = parseValue(u.value);
      const unit = u.rest.match(UNIT_RE)?.[0] ?? u.printed.match(UNIT_RE)?.[0] ?? v.unit ?? "";
      const rangeText = u.rest.match(/(?<![\d.])\d[\d.,]*\s*[-\u2013]\s*\d[\d.,]*/)?.[0] ?? null;
      const range = parseRange(rangeText);
      const restFlags = flagTokens(
        u.rest
          .slice(u.value.length)
          .replace(UNIT_RE, " ")
          .replace(rangeText ?? "\u0000", " "),
      );
      const crit = saysCritical(u.rest.slice(u.value.length)) || isCriticalFlag(readFlag(restFlags, restFlags.join(" ")).kind);
      let limWhy =
        /^(?:hi|lo)$/i.test(u.value) && (u.key || u.loose)
          ? `The value "${u.value}" means ${/^hi$/i.test(u.value) ? "above" : "below"} what the meter can measure, past the sample critical limit.`
          : "";
      if (v.parsed.kind === "number")
        for (const k of [u.key, u.loose].filter((x): x is string => Boolean(x))) {
          const lim = pastLimit(k, v.parsed, unit, range);
          if (lim.why) {
            limWhy = lim.why;
            break;
          }
        }
      const why = `the read did not return this row; plain code found it on page ${n}: "${t.slice(0, 120)}"`;
      const last0 = () => added[added.length - 1];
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
        flag: restFlags.join(" ") || null,
        collected: null,
        statusWords: null,
        comment: null,
        quote: t,
        found: true,
        row: t,
        parsed: v.parsed,
        status: crit || limWhy ? "critical" : "look",
        why: crit ? `The row is marked critical, and ${why}.` : limWhy ? `${limWhy} Also: ${why}.` : `Needs a look: ${why}.`,
        reasons: [why],
        criticalBy: crit ? "lab" : limWhy ? "limit" : undefined,
        _start: text.split("\n").slice(0, i).join("\n").length + (i ? 1 : 0),
        _line: i,
      } as LabResult & Hidden);
      unread.push(t);
      // A row with a name the list does not know exactly ("Kalium", "Thrombocytes"), or words past the row's columns, is also a note.
      const extra = residue(u.rest, u.value, rangeText, ROW_OK, true).filter(
        (w) => !/^(?:negative|neg|positive|pos|normal|clear|yellow|amber|straw|trace|none|seen|not|detected|non-?reactive|reactive|small|moderate|large|few|rare|many)$/i.test(w),
      );
      if (!findTest(u.printed, false).known || extra.length) notes.push({ page: n, role, text: t, tied: [], self: [last0()] });
      // The line still counts for the other results it names: the same test twice on one page, one of them critical.
      const quote = t.length > 120 ? `${t.slice(0, 117)}...` : t;
      const last = added[added.length - 1];
      for (const r of mine.filter((x) => namesResult(t, x)))
        if (last.status === "critical") setStatus(r, "critical", `the page also prints "${quote}", and it is critical`, `The page also prints this test as "${quote}", and that one is critical.`);
        else setStatus(r, "look", `the page also prints "${quote}"`);
      continue;
    }

    // A note. The rows it is tied to by place: its footnote mark, or directly under a row (indented, "Comment:", or alone).
    // A tie by place can only raise those rows (Critical, Not ready); it never means the others are safe.
    const others = mine.filter((r) => !(hid(r)._line === i && hid(r)._clean === false));
    const mark = t.match(MARK)?.[1];
    const marked = mark ? others.filter((r) => rowHasMark(r.row ?? "", mark)) : [];
    let under: LabResult[] = [];
    const prev = i > 0 ? lines[i - 1] : "";
    if (prev.trim()) {
      const above = rowsOn(i - 1);
      const next = lines[i + 1];
      const alone = (next === undefined || !next.trim()) && (i < 2 || !lines[i - 2].trim());
      if (above.length && (indent(lines[i]) > indent(lines[i - 1]) || /^(?:comments?|notes?|footnotes?|remarks?)\b/i.test(t) || alone)) under = above;
      else if (tiedTo.has(i - 1)) under = tiedTo.get(i - 1)!;
    }
    if (under.length) tiedTo.set(i, under);
    // An indented line right under an indented note line goes on with that note ("Desirable range <100 mg/dL for primary", "prevention; <70 ...").
    const last = notes[notes.length - 1];
    if (last && lastNoteLine === i - 1 && indent(lines[i]) > 0 && indent(lines[i]) === indent(lines[i - 1])) {
      last.text = `${last.text} ${t}`;
      last.tied = [...new Set([...last.tied, ...marked, ...under])];
    } else notes.push({ page: n, role, text: t, tied: [...new Set([...marked, ...under])], self: mine.filter((r) => hid(r)._line === i && hid(r)._clean === false) });
    lastNoteLine = i;
  }
  return { added, unread, notes };
}

/**
 * What every note does, across the whole report (all its pages). There is no narrowing: naming a test only picks which results
 * become Critical.
 * - Critical words (a call, "CRITICAL: 0.8", a printed critical range): the results it names by exact name or sits under are
 *   Critical, every result in the report that is out of range, flagged, has no range or is Not ready is Critical too, and every
 *   other result needs a look.
 * - Any other word outside a small neutral list (a sample problem, a status other than final, any remark): every result in the
 *   report needs a look, and the results it names or sits under are Not ready when it says the sample cannot be used.
 * - The usual eGFR, LDL and A1c comments, when every word is one of that comment's words, mark nothing.
 */
function applyNotes(notes: Note[], results: LabResult[], who: (page: number) => Who) {
  for (const note of notes) {
    const t = note.text;
    const pool = results.filter((r) => r.role === note.role);
    const quote = t.length > 120 ? `${t.slice(0, 117)}...` : t;
    const where = (r: LabResult) => (r.page === note.page ? "the page" : `page ${note.page}`);
    // A row's own line (an unknown name that did not read cleanly) does not name that row.
    const named = pool.filter((r) => !note.self.includes(r) && namesResult(t, r));
    const raised = [...new Set([...named, ...note.tied])];
    if (saysCritical(t)) {
      // Tied by an exact test name: those results are Critical and the rest need a look. Tied only by place, or not at all:
      // every result that could be the critical one is Critical.
      const byName = named.length > 0;
      for (const r of pool) {
        if (raised.includes(r)) setStatus(r, "critical", `${where(r)} says "${quote}"`, `The lab's words on ${where(r)} say it is critical: "${quote}".`);
        else if (!byName && (couldBeCritical(r) || r.status === "not_ready"))
          setStatus(
            r,
            "critical",
            `${where(r)} says "${quote}"`,
            `The lab's words on ${where(r)} say a result is critical: "${quote}". This one is out of range, flagged, has no range or is not ready.`,
          );
        else
          setStatus(
            r,
            "look",
            byName
              ? `${where(r)} says "${quote}": a critical note in the report, about ${[...new Set(named.map((n) => n.test))].join(", ")}`
              : `${where(r)} says "${quote}", and the app cannot be sure which result it is about`,
          );
      }
      continue;
    }
    const notReady = NOT_READY.find(([re]) => re.test(t))?.[1];
    if (!notReady && !problemWords(t) && interpretiveKey(t)) continue;
    // A note about the sample itself ("Plasma Sample Laboratory") is never neutral, whatever its words.
    const problem = Boolean(notReady) || noteResidue(t, who(note.page)).length > 0 || problemWords(t) || (/\b(?:samples?|specimens?|tubes?)\b/i.test(t) && !SAMPLE_IS_BLOOD.test(t.trim()));
    if (!problem) continue;
    if (notReady) for (const r of raised) setStatus(r, "not_ready", `${where(r)} says "${quote}"`, `Not ready: ${notReady} (${where(r)} says "${quote}").`);
    for (const r of pool) setStatus(r, "look", `${where(r)} says "${quote}"`);
  }
}

/**
 * Words on a result's own row that plain code does not account for, an unknown flag, or a status other than final: they count for
 * every result in the report, not only that row ("** SPECIMEN HEMOLYZED - ALL RESULTS AFFECTED **" at the end of the potassium row).
 */
function spreadRowRemarks(results: LabResult[]) {
  for (const r of results) for (const why of hid(r)._spread ?? []) for (const o of results) if (o !== r && o.role === r.role) setStatus(o, "look", `page ${r.page}: ${why}`);
}

// ---------- Across results ----------

const identity = (r: LabResult) => r.key ?? normName(r.test);
/** For the same test twice on one page or day: the loose name counts too ("K+ (iSTAT)", "Potassium, Whole Blood", "Glucose, POC"). */
const QUALIFIERS = /\b(?:poct?|point of care|i-?stat|gem|repeat(?:ed)?|manual|reflex|wb|whole blood|stat|venous|arterial|capillary|meter|fingerstick|finger stick|blood gas|bg|serum|plasma)\b/gi;
/**
 * A name without its qualifiers: "Creatinine, POC", "Hct (iSTAT)", "ALT (repeat)", "WBC, manual" are the same test as the
 * plain name. A name the list does not know that starts with a known test's name ("TSH w/ Reflex", "ALT, Repeat Analysis",
 * "Magnesium 2nd draw") is that test too, for this comparison only.
 */
const plainKey = (name: string) => {
  const bare = name
    .replace(QUALIFIERS, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/[,(]\s*$/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[,]+$/, "");
  if (bare && bare !== name) {
    const k = findTest(bare, false).key;
    if (k) return k;
  }
  const words = name.split(/[\s,()/:;-]+/).filter(Boolean);
  for (let j = Math.min(4, words.length - 1); j >= 1; j--) {
    const k = findTest(words.slice(0, j).join(" "), false).key;
    // The rest may not name another analyte of the same family ("Calcium, Ionized", "Bilirubin, Direct", "Iron Saturation").
    if (k && !words.slice(j).some((w) => OTHER_ANALYTE.has(w.toLowerCase()))) return k;
  }
  return null;
};
const OTHER_ANALYTE = new Set(
  "ionized ionised free direct indirect conjugated unconjugated delta saturation sat binding capacity tibc uibc ratio index fraction percent pct total bound unbound urine ur urinary 24h 24hr 24-hour timed random csf fluid peritoneal pleural synovial creatinine albumin protein clearance excretion calculated calc estimated non-hdl hdl ldl vldl".split(
    " ",
  ),
);
const looseIdentity = (r: LabResult) => looseKey(r.test) ?? r.key ?? plainKey(r.test) ?? identity(r);

/**
 * The same test twice on one page or one day with different values: every one of them needs a look,
 * and when one of them is Critical, all of them are Critical. The same value twice is fine.
 */
function sameDay(results: LabResult[]) {
  const current = results.filter((r) => r.role === "current");
  const kind = (r: LabResult) => `${looseIdentity(r)}|${r.group === "urine" ? "u" : "b"}`;
  for (const r of current) {
    // Two dates that differ are two days, even on one page ("PRIOR RESULTS 10/01/2026" under today's rows).
    const sameDate = (o: LabResult) => !o.collected || !r.collected || o.collected === r.collected;
    // Any page of the current report counts, also a page that prints no date.
    const peers = current.filter((o) => o !== r && kind(o) === kind(r) && sameDate(o));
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

/** Digits OCR prints for letters in a name: 0 o, 1 l, 3 e, 4 a, 5 s, 6 g, 7 t, 8 b. Only inside a word with letters. */
function ocrLetters(w: string): string {
  const map: Record<string, string> = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "6": "g", "7": "t", "8": "b" };
  return w.replace(/\d/g, (d, i) => {
    const l = map[d] ?? d;
    return i === 0 || /[A-Z]/.test(w[i - 1] ?? "") ? l.toUpperCase() : l;
  });
}

/** The shapes of a footer line: an address, a phone, an accreditation, a page number, a signature, the end of the report. */
const FOOTER_SHAPE =
  /\b(?:page\s+\d+(?:\s*(?:of|\/)\s*\d+)?|tel|telephone|phone|fax|p\.?\s?o\.?\s+box|suite|clia|cap|ukas|iso\s*15189|cola|npi|accredit\w*|licen[cs]\w*|director|dir|laborator(?:y|ies)|electronic\w*|e-?sign\w*|digitally|signature|signed|verified|authori[sz]ed|released|reviewed by|end of (?:the )?report|report (?:complete|generated|printed)|printed|generated|https?:\/\/|www\.|reproduc\w*|copyright)\b|\(\d{3}\)\s?\d{3}-\d{4}|\b\d{3}[-.]\d{3}[-.]\d{4}\b|\+\d{1,3}\s\d|\*{2,}\s*end|\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/i;

/** Words about the sample itself that can change what a result means. */
const SAMPLE_WORD =
  /\b(?:hemoly\w*|haemoly\w*|lipem\w*|lipaem\w*|icter\w*|clot\w*|qns|insufficient|leak\w*|unlabel\w*|mislabel\w*|contaminat\w*|dilut\w*|stabilit\w*|unstable|delay\w*|refrigerat\w*|frozen|thaw\w*|urine|csf|fluid|capillary|arterial|cord|swab|stool|timed|fasting|heparin\w*|edta|citrate)\b/i;
/** Words that make a line more than letterhead, whatever field they sit in. */
const DANGER_WORD =
  /\b(?:void|invalid|urgent|stat|asap|post|pre|trough|peak|previous|prior|earlier|historical|cumulative|copy|duplicate|pending|cancel\w*|interim|addend\w*|amend\w*|correct\w*|revis\w*|redraw\w*|recollect\w*|repeat\w*|reject\w*|wrong|pregnan\w*|child\w*|pediatric|paediatric|infant|newborn|neonat\w*|interfer\w*|biotin|warning|caution|alert|attention|important|note|notes|comment\w*|see|abnormal|normal|high|low|positive|negative|reactive|detected|correlat\w*|recommend\w*|clinical|values?|verify|confirm\w*|test(?:ed|ing)?|result\w*|patient|pt|name|dob|birth|age|sex|gender|male|female|years?|months?|weeks?)\b/i;

/** Words a lab's name may have besides the words of the lab the read found: "Reference Laboratory", "Regional Medical Center". */
const LETTERHEAD_WORDS = new Set(
  "laboratory laboratories lab labs reference regional medical center centre hospital health healthcare clinic clinical pathology diagnostics diagnostic services department dept of and the & community general memorial university county family associates group".split(
    " ",
  ),
);

/**
 * A letterhead or footer line made only of shapes from a strict list. Each piece (split on 2 or more spaces) is one of: a phone
 * or fax number; a web or email address; a street address with a state and ZIP; "Page n of m"; a CLIA or accession label with
 * digits (at most a short letter prefix, never a suffix); or the lab's name, exactly as the read found it or printed on 2 or
 * more pages, with every word one of that name's words or a letterhead word. Anything else stays a note.
 */
export function plainFurniture(t0: string, lab: string | null, repeatedHere: boolean): boolean {
  // A web or email address is checked as a shape, not for the words in it ("/results").
  const WEB = /^(?:https?:\/\/|www\.)[\w.-]+\.[a-z]{2,}(?:\/[\w./-]*)?$|^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/i;
  const t = t0
    .split(/(\s{2,}|\t|\s\|\s)/)
    .map((c) => (WEB.test(c.trim()) ? " " : c))
    .join("");
  if (!t.trim()) return true;
  if (problemWords(t) || CRIT_WORDS.test(t) || SAMPLE_WORD.test(t) || CORRECTED.test(t) || PRELIM.test(t) || unreadRow(t) || DANGER_WORD.test(t)) return false;
  const labWords = new Set(
    normalizeForMatch(lab ?? "")
      .split(/\s+/)
      .filter(Boolean),
  );
  const pieces = t
    .split(/\s{2,}|\t|\s\|\s/)
    .map((c) => c.trim())
    .filter(Boolean);
  return pieces.every((c) => {
    if (hasTestToken(c) || (c.match(UNIT_RE) ?? []).length) return false;
    if (/^(?:(?:tel|telephone|phone|ph|fax)\.?\s*:?\s*)?(?:(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-]?)\d{3}[\s.-]?\d{4}|\+\d{1,3}(?:[\s.-]?\d{1,4}){2,5})$/i.test(c)) return true;
    if (/^p\.?\s?o\.?\s+box\s+\d{1,6}$/i.test(c)) return true;
    if (plainAddress(c)) return true;
    if (/^page\s+\d+\s*(?:of|\/)\s*\d+$/i.test(c)) return true;
    if (/^(?:clia|acc(?:ession)?)(?:\s*(?:#|no\.?|number))?\s*:?\s*(?:\d{2}D\d{7}|[A-Z]{0,3}\d[\d-]*)$/i.test(c) && !/-$/.test(c)) return true;
    // The lab's name: exactly the lab the read found, or printed on 2 or more pages, and only its own or letterhead words.
    const n = normalizeForMatch(c);
    if (!(lab && n === normalizeForMatch(lab)) && !repeatedHere) return false;
    const words = n.split(/\s+/).filter(Boolean);
    return words.length > 0 && words.every((w) => labWords.has(w) || LETTERHEAD_WORDS.has(w));
  });
}
