/**
 * Reading one result in plain code: the value, the printed range, the unit and the lab's flag.
 *
 * Everything here works by whitelist. A value is a number or a word from KNOWN_WORDS; a range is a
 * number range, a limit ("<200", "> 60") or known words ("Negative"); a flag is one of FLAGS. Anything
 * else is "unknown", and an unknown never becomes Normal. No Node imports: the tests and the browser can use it.
 */
import type { Parsed } from "./types";

// ---------- Units ----------

/** One spelling per unit: lower case, no spaces, "µ" and "mcg" as "u" and "ug", every way to write "thousand per microliter" as "10^3/ul". */
export function normUnit(u: string | null | undefined): string {
  if (!u) return "";
  return u
    .toLowerCase()
    .replace(/[µμ]/g, "u")
    .replace(/\s+/g, "")
    .replace(/mcg/g, "ug")
    .replace(/\u00b3/g, "^3")
    .replace(/\/c(?:u)?mm$/, "/ul")
    .replace(/^gm?%$|^gm\/dl$|^g\/100ml$/, "g/dl")
    .replace(/^cells(?=\/(?:ul|mm3)$)/, "")
    .replace(/^mg%$/, "mg/dl")
    .replace(/^mm$/, "mmol/l")
    .replace(/^(?:x)?10(?:\^|\*|e|\()?4\)?(?=\/ul$)/, "10^4")
    .replace(/^(?:x)?10(?:\^|\*|e|\()?3\)?(?=\/)|^thou(?=\/)|^k(?=\/(?:ul|mm3))|^x?1000(?=\/ul$)|^10x3(?=\/ul$)/, "10^3")
    .replace(/^thousands?(?=\/(?:ul|mm3)$)/, "10^3")
    .replace(/^(?:x)?10(?:\^|\*|e|\()?6\)?(?=\/)|^mil(?:lions?)?(?=\/)|^m(?=\/ul)/, "10^6")
    .replace(/^(?:x)?10(?:\^|\*|e|\()?9\)?(?=\/l$)|^giga(?=\/l$)/, "10^9")
    .replace(/^(?:x)?10(?:\^|\*|e|\()?12\)?(?=\/l$)/, "10^12")
    .replace(/\/mm3$/, "/ul")
    .replace(/\{1\.73_?m2\}|1\.73m\^?2|1\.73m2/, "1.73m2")
    .replace(/^miu\/l$/, "uiu/ml")
    .replace(/\.$/, "");
}

/** Two units are the same unit. `same` adds pairs a lab treats as equal (mmol/L and mEq/L for sodium). */
export function sameUnit(a: string | null | undefined, b: string | null | undefined, same: string[][] = []): boolean {
  const x = normUnit(a);
  const y = normUnit(b);
  if (x === y) return true;
  return same.some((list) => list.map(normUnit).includes(x) && list.map(normUnit).includes(y));
}

/** Units the app knows, as they are printed. Longer ones first, so "mL/min/1.73 m2" wins over "mL". */
const UNIT_LIST = [
  "mL/min/1.73 m2",
  "mL/min/1.73m2",
  "mL/min/1.73m^2",
  "mL/min/{1.73_m2}",
  "mL/min/1.73",
  "mg/g creat",
  "mg/g Cr",
  "mg/g creatinine",
  "x10^3/uL",
  "x10^6/uL",
  "x10E3/uL",
  "Thousand/uL",
  "Million/uL",
  "x10E6/uL",
  "x10(3)/uL",
  "x10(6)/uL",
  "10^3/uL",
  "10^6/uL",
  "10*3/uL",
  "10*6/uL",
  "x10^9/L",
  "x10e9/L",
  "x10*9/L",
  "10*9/L",
  "10E9/L",
  "x10*3/uL",
  "x10*6/uL",
  "x10*12/L",
  "10*12/L",
  "x10E12/L",
  "10E12/L",
  "x10^4/uL",
  "x10\u00b3/\u00b5L",
  "x10\u00b3/uL",
  "10\u00b3/\u00b5L",
  "10\u00b3/uL",
  "x1000/uL",
  "10x3/uL",
  "/cumm",
  "gm/dL",
  "gm%",
  "g%",
  "mg%",
  "\u00b5g/L",
  "mcg/L",
  "mM",
  "x10^12/L",
  "10^9/L",
  "10^12/L",
  "K/uL",
  "M/uL",
  "K/mm3",
  "K/CMM",
  "Giga/L",
  "K/cmm",
  "thou/uL",
  "mil/uL",
  "cells/uL",
  "g/100 mL",
  "g/100mL",
  "cells/mm3",
  "/uL",
  "/mm3",
  "mmol/L",
  "mEq/L",
  "mg/dL",
  "g/dL",
  "g/L",
  "mg/L",
  "ug/dL",
  "mcg/dL",
  "µg/dL",
  "ug/L",
  "ng/mL",
  "ng/dL",
  "ng/L",
  "pg/mL",
  "pmol/L",
  "nmol/L",
  "umol/L",
  "µmol/L",
  "uIU/mL",
  "µIU/mL",
  "mIU/L",
  "mIU/mL",
  "IU/L",
  "U/L",
  "IU/mL",
  "mg/g",
  "mm/hr",
  "mOsm/kg",
  "mmol/mol",
  "S/CO",
  "mm/h",
  "EU/dL",
  "CFU/mL",
  "/hpf",
  "/HPF",
  "/lpf",
  "/LPF",
  "%",
  "fL",
  "pg",
  "sec",
  "seconds",
  "ratio",
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The known units as one alternation, longest first, with nothing around it. */
export const UNIT_ALT = [...UNIT_LIST]
  .sort((a, b) => b.length - a.length)
  .map(esc)
  .join("|");
export const UNIT_RE = new RegExp(`(?<![A-Za-z0-9/\u00b5])(?:${UNIT_ALT})(?![A-Za-z0-9/])`, "gi");

/** The known units printed in a text, in order. */
export function unitsIn(text: string): string[] {
  return [...text.matchAll(UNIT_RE)].map((m) => m[0]);
}

// ---------- Values ----------

/**
 * Word results the app knows. Each has a family: a word is only compared with a range word of the same
 * family. "Negative" and "Non-reactive" are different families, so "Negative" against "Non-reactive" is a look.
 */
const WORDS: Record<string, { word: string; family: string }> = {};
const add = (family: string, word: string, ...spellings: string[]) => {
  for (const s of [word, ...spellings]) WORDS[s] = { word, family };
};
add("presence", "negative", "neg", "negative.", "neg.");
add("presence", "trace", "tr", "trace.");
add("presence", "small", "sm");
add("presence", "moderate", "mod");
add("presence", "large", "lg");
add("presence", "positive", "pos", "positive.");
add("presence", "1+", "+1", "1 +");
add("presence", "2+", "+2", "2 +");
add("presence", "3+", "+3", "3 +");
add("presence", "4+", "+4", "4 +");
add("reactivity", "nonreactive", "non-reactive", "non reactive", "nr", "not reactive");
add("reactivity", "reactive", "repeatedly reactive");
add("detection", "not detected", "none detected", "undetected", "not detectable", "undetectable");
add("detection", "detected");
add("clarity", "clear");
add("clarity", "slightly cloudy", "sl cloudy", "slightly hazy", "sl hazy");
add("clarity", "cloudy");
add("clarity", "hazy");
add("clarity", "turbid");
add("color", "yellow");
add("color", "pale yellow", "light yellow", "lt yellow");
add("color", "straw");
add("color", "dark yellow", "dk yellow");
add("color", "amber");
add("color", "orange");
add("color", "red");
add("color", "brown");
add("color", "colorless");
add("amount", "none seen", "none", "0", "not seen");
add("amount", "rare");
add("amount", "few");
add("amount", "occasional", "occ");
add("amount", "many");
add("growth", "no growth");
add("growth", "growth");
add("normality", "normal", "wnl", "within normal limits");
add("normality", "abnormal", "abn");
// These never settle anything: a person decides.
add("unclear", "equivocal");
add("unclear", "indeterminate");
add("unclear", "borderline");
add("unclear", "inconclusive");

/** A range word accepts these values too ("Yellow" accepts "Straw"). */
const ALSO_ACCEPTS: Record<string, string[]> = { yellow: ["pale yellow", "straw"], "none seen": [] };

/** Words in a value that mean there is no result yet, or no usable one. */
export const NOT_READY: Array<[RegExp, string]> = [
  [/\bpending\b|\bin progress\b|\bto follow\b|\bnot yet (?:resulted|reported|available)\b|\bresults? to follow\b|\bincomplete\b|\bprocessing\b/i, "the result is pending"],
  [/\bcancel+ed\b|\bcanceled\b|\bnot performed\b|\btest not performed\b|\btnp\b|\bdiscontinued\b/i, "the test was cancelled or not done"],
  [/\bhemoly[sz]\w*|\bhaemoly[sz]\w*/i, "the sample was hemolyzed"],
  [/\bclott?ed\b|\bclots? (?:present|in)\b/i, "the sample was clotted"],
  [/\bqns\b|\bquantity not sufficient\b|\binsufficient (?:sample|specimen|volume|quantity)\b|\bspecimen insufficient\b/i, "there was not enough sample"],
  [
    /\b(?:specimen|sample) (?:rejected|unacceptable|not received|leaked|broken|mislabel+ed|unlabel+ed|too old)\b|\brejected\b|\bunsuitable\b|\brecollect\b|\bredraw\b|\bre-?collection\b/i,
    "the sample could not be used",
  ],
];

/** `unit` is a unit printed stuck to the number ("6.9mmol/L"). A `problem` keeps the result from being Normal, but its number still counts for critical limits. */
export type ValueRead = { parsed: Parsed; notReady?: string; problem?: string; unit?: string };

/** The value as plain code reads it. A number, a known word, "not ready", or a problem. */
export function parseValue(raw: string | null | undefined): ValueRead {
  let t = (raw ?? "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
  if (!t) return { parsed: { kind: "none" }, problem: "no value is printed" };
  for (const [re, why] of NOT_READY) if (re.test(t)) return { parsed: { kind: "none" }, notReady: why };
  if (/^see\b|\bsee (?:note|comment|below|report|attached)\b|\bcomment\b|\bnote\b/i.test(t)) return { parsed: { kind: "none" }, problem: `the value points to a note ("${t}")` };
  // A unit printed stuck to the number: "6.9mmol/L".
  let unit: string | undefined;
  const stuck = t.match(new RegExp(`^([<>≤≥=~+]*\\s*-?[\\d.,]+)\\s*(${UNIT_ALT})$`, "i"));
  if (stuck) [t, unit] = [stuck[1], stuck[2]];
  const problems: string[] = [];
  // "19 000": digits grouped by a space. Read as 19000 for the critical limits, never Normal.
  if (/^[<>]?\s*\d{1,3}(?: \d{3})+(?:\.\d+)?$/.test(t)) {
    t = t.replace(/(?<=\d) (?=\d{3})/g, "");
    problems.push(`the value is printed with its digits grouped by a space ("${raw!.trim()}")`);
  }
  // ".9" is 0.9. "~6.9", "=6.9", "+4.2" and "4.2." are read as the number for the critical limits, but never Normal:
  // a mark before the number, or a dot after it, can hide a lost digit or a flag.
  if (/^[~=+]/.test(t) || /\d\.$/.test(t)) problems.push(`the value is printed as "${raw!.trim()}"`);
  t = t
    .replace(/^[=~+]\s*/, "")
    .replace(/(?<=\d)\.$/, "")
    .replace(/^(<=|>=|<|>|≤|≥)?\s*\.(?=\d)/, "$10.");
  // A decimal comma ("6,9", "26,0"): read as 6.9, never Normal, because "6,900" style thousands look the same at a glance.
  const comma = t.match(/^(<=|>=|<|>|≤|≥)?\s*(-?\d+),(\d{1,2})$/);
  if (comma) {
    problems.push(`the value "${raw!.trim()}" is printed with a decimal comma`);
    t = `${comma[1] ?? ""}${comma[2]}.${comma[3]}`;
  }
  const num = t.match(/^(<=|>=|<|>|≤|≥)?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?)$/);
  if (num) {
    const op = num[1] === "≤" ? "<=" : num[1] === "≥" ? ">=" : ((num[1] ?? "=") as "=" | "<" | "<=" | ">" | ">=");
    return { parsed: { kind: "number", value: Number(num[2].replace(/,/g, "")), op, decimals: num[3]?.length ?? 0 }, problem: problems.join("; ") || undefined, unit };
  }
  t = (raw ?? "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim();
  const w = WORDS[t.toLowerCase().replace(/\.$/, "")];
  if (w) return { parsed: { kind: "word", word: w.word, family: w.family } };
  return { parsed: { kind: "none" }, problem: `the app does not know the value "${t}"` };
}

// ---------- Ranges ----------

export type Interval = { low: number | null; high: number | null; lowIncl: boolean; highIncl: boolean };
export type RangeRead = ({ kind: "interval"; unit: string | null; used: string } & Interval) | { kind: "words"; words: string[]; family: string; used: string } | { kind: "none"; why: string };

export type Who = { sex?: "female" | "male"; age?: number };

const NUMBER = "-?\\d+(?:,\\d{3})*(?:\\.\\d+)?";
const toNum = (s: string) => Number(s.replace(/,/g, ""));

/** Labels a lab can put before a range part. Only sex and "adult" are chosen between; any other label is left to a person. */
const LABEL = /^(adults?\s+)?(males?|females?|men|women|m|f)?\s*(?:adults?)?\s*[:=]?\s*/i;
const OTHER_LABEL =
  /\b(?:child|children|pediatric|paediatric|infants?|newborns?|neonat\w*|pregnan\w*|trimester|premenopausal|postmenopausal|years?|yrs?|age[sd]?|desirable|optimal|borderline|high|low|risk|fasting|non-?fasting|random|deficien\w*|insufficien\w*|sufficien\w*|toxic\w*|therapeutic|target|goal|normal|abnormal|critical|panic|elevated|very|ideal|acceptable|reportable|smokers?|non-?smokers?|black|african|race|white|female|male|men|women|adult)\b/i;

/** The printed range, read in plain code. Sex-specific ranges ("Male: 13.5-17.5 / Female: 12.0-15.5") use the sex staff entered. */
export function parseRange(raw: string | null | undefined, who: Who = {}): RangeRead {
  let t = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!t || /^(?:n\/?a|none|-+|not established|see (?:note|comment|below))$/i.test(t)) return { kind: "none", why: t ? `the printed range says "${t}"` : "no range is printed" };
  t = t.replace(/^(?:ref(?:erence)?(?: range| interval)?|normal(?: range)?|range)\s*[:=]\s*/i, "");
  // "150 000-400 000": digits grouped by a space.
  t = t.replace(/(?<![\d.])\d{1,3}(?: \d{3})+(?![\d.])/g, (g) => g.replace(/ /g, ""));
  // "(3.5-5.1)" is the range in brackets; "=<5.7" and "=>60" are "<=" and ">=".
  t = t
    .replace(/^\((.*)\)$/, "$1")
    .replace(/^=\s*([<>])/, "$1=")
    // "> OR = 60" and "< or = 5.0", as Quest prints them: ">=" and "<=".
    .replace(/^([<>])\s*or\s*=\s*/i, "$1=")
    // "<5.7 % of total Hgb", as Quest prints the A1c range: "<5.7 %".
    .replace(/\s*%\s*of\s+total\s+(?:hgb|hemoglobin)\.?$/i, " %")
    // "<100 mg/dL (calc)": Quest's mark for a calculated LDL, not part of the range.
    .replace(/\s*\(calc\)$/i, "")
    .trim();
  // "0.45-4.50 (Adult)": the same as "Adult 0.45-4.50", used only when staff entered an age of 18 or more.
  t = t.replace(/^([<>≤≥]?=?\s*\d[\d.,]*(?:\s*[-\u2013]\s*\d[\d.,]*)?)\s*\(\s*(adults?)\s*\)$/i, "$2 $1");
  // Parts: "Male: 13.5-17.5; Female: 12.0-15.5", "M 13.5-17.5 / F 12.0-15.5", "Men 3.4-7.0 Women 2.4-5.7".
  const parts = t
    .split(/\s*(?:;|\||\s\/\s|,\s(?=[A-Za-z])|(?<=\d)\s+(?=(?:adults?\s+)?(?:males?|females?|men|women|m|f|adults?|children|child|pediatric)\b\s*:?\s*[<>≤≥]?\s*\d))\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  // "Children 5.0-13.0; Adults 4.0-10.5": the adult part, when staff entered an age of 18 or more.
  if (parts.length === 2) {
    const kid = parts.findIndex((p) => /^(?:children|child|pediatric|paediatric)\b\s*:?\s*[<>≤≥]?\s*\d/i.test(p));
    const grown = parts.findIndex((p) => /^adults?\b\s*:?\s*[<>≤≥]?\s*\d/i.test(p));
    if (kid >= 0 && grown >= 0) {
      if (who.age === undefined || who.age < 18)
        return { kind: "none", why: `the range has a part for children and a part for adults, and the patient's age is ${who.age === undefined ? "not entered" : `${who.age}`}` };
      return plainRange(parts[grown].replace(/^adults?\b\s*:?\s*/i, ""), t);
    }
  }
  const labelled = parts.length > 1 || /^[A-Za-z]/.test(parts[0]) ? parts.map((p) => splitLabel(p)) : null;
  if (labelled && labelled.some((p) => p.label)) {
    const bad = labelled.find((p) => p.label && !p.ok);
    if (bad) return { kind: "none", why: `the range has parts the app does not choose between ("${t}")` };
    if (labelled.some((p) => !p.label)) return { kind: "none", why: `the range mixes labelled and plain parts ("${t}")` };
    if (labelled.some((p) => p.sex)) {
      if (!who.sex) return { kind: "none", why: `the range depends on sex, and no sex was entered ("${t}")` };
      const mine = labelled.filter((p) => p.sex === who.sex);
      if (mine.length !== 1) return { kind: "none", why: `no single part of the range is for ${who.sex === "female" ? "women" : "men"} ("${t}")` };
      const pick = mine[0];
      if (pick.adult && (who.age === undefined || who.age < 18))
        return { kind: "none", why: `the range is for adults, and the patient's age is ${who.age === undefined ? "not entered" : `${who.age}`}` };
      return plainRange(pick.rest, t);
    }
    // "Adult: 3.5-5.1" alone.
    if (labelled.length === 1 && labelled[0].adult) {
      if (who.age === undefined || who.age < 18) return { kind: "none", why: `the range is for adults, and the patient's age is ${who.age === undefined ? "not entered" : `${who.age}`}` };
      return plainRange(labelled[0].rest, t);
    }
    return { kind: "none", why: `the app cannot read this range ("${t}")` };
  }
  if (parts.length > 1) return { kind: "none", why: `the range has more than one part ("${t}")` };
  return plainRange(t, t);
}

function splitLabel(p: string): { label: boolean; ok: boolean; sex?: "female" | "male"; adult: boolean; rest: string } {
  const m = p.match(LABEL);
  const head = m?.[0] ?? "";
  const rest = p.slice(head.length).trim();
  const sexWord = (m?.[2] ?? "").toLowerCase();
  const sex = /^(?:male|males|men|m)$/.test(sexWord) ? "male" : /^(?:female|females|women|f)$/.test(sexWord) ? "female" : undefined;
  const adult = /adult/i.test(head);
  const label = Boolean(head.trim());
  // What is left must start with the range itself: a number, a limit sign or a word. Another label in it is not read.
  const ok = !OTHER_LABEL.test(rest) && /^(?:[<>≤≥]|-?\d|less|greater|[A-Za-z])/.test(rest);
  return { label, ok, sex, adult, rest };
}

function plainRange(t0: string, used: string): RangeRead {
  let t = t0.trim();
  // A unit at the end belongs to the range.
  let unit: string | null = null;
  const units = [...t.matchAll(UNIT_RE)];
  const last = units[units.length - 1];
  if (last && last.index !== undefined && t.slice(last.index + last[0].length).trim() === "") {
    unit = last[0];
    t = t.slice(0, last.index).trim();
  }
  if (units.length > 1) return { kind: "none", why: `the range has more than one unit ("${used}")` };
  t = t.replace(/\s+/g, " ");
  let m = t.match(new RegExp(`^(${NUMBER})\\s*(?:-|\u2013|to)\\s*(${NUMBER})$`, "i"));
  if (m) {
    const low = toNum(m[1]);
    const high = toNum(m[2]);
    if (!(low < high)) return { kind: "none", why: `the range does not read as low to high ("${used}")` };
    return { kind: "interval", unit, used, low, high, lowIncl: true, highIncl: true };
  }
  m = t.match(new RegExp(`^(<=|>=|<|>|≤|≥|less than or equal to|greater than or equal to|less than|greater than|under|over|up to)\\s*(${NUMBER})$`, "i"));
  if (m) {
    const op = m[1].toLowerCase();
    const v = toNum(m[2]);
    if (/^(<|less than|under)$/.test(op)) return { kind: "interval", unit, used, low: null, high: v, lowIncl: false, highIncl: false };
    if (/^(<=|≤|less than or equal to|up to)$/.test(op)) return { kind: "interval", unit, used, low: null, high: v, lowIncl: false, highIncl: true };
    if (/^(>|greater than|over)$/.test(op)) return { kind: "interval", unit, used, low: v, high: null, lowIncl: false, highIncl: false };
    return { kind: "interval", unit, used, low: v, high: null, lowIncl: true, highIncl: false };
  }
  m = t.match(new RegExp(`^(${NUMBER})\\s*(?:or (?:less|below|lower)|and below)$`, "i"));
  if (m) return { kind: "interval", unit, used, low: null, high: toNum(m[1]), lowIncl: false, highIncl: true };
  m = t.match(new RegExp(`^(${NUMBER})\\s*(?:or (?:more|above|higher|greater)|and above)$`, "i"));
  if (m) return { kind: "interval", unit, used, low: toNum(m[1]), high: null, lowIncl: true, highIncl: false };
  // Words: "Negative", "Negative/Trace" is not taken (a person decides), "Clear", "Yellow".
  if (!unit) {
    const w = WORDS[t.toLowerCase().replace(/\.$/, "")];
    if (w && w.family !== "unclear" && w.family !== "amount" ? true : Boolean(w && w.family === "amount" && w.word === "none seen"))
      return { kind: "words", words: [w!.word, ...(ALSO_ACCEPTS[w!.word] ?? [])], family: w!.family, used };
  }
  return { kind: "none", why: `the app cannot read this range ("${used}")` };
}

// ---------- Comparing ----------

export type Compared = "inside" | "above" | "below" | "edge" | "unclear";
const EPS = 1e-9;

/**
 * Where a number sits against a range. A value on an inclusive end ("5.1" in "3.5-5.1") is "edge": a person looks.
 * A limit value ("<0.01", ">60") is inside only when every number it can mean is inside.
 */
export function compareNumber(v: Extract<Parsed, { kind: "number" }>, r: Interval): Compared {
  const a = v.op === "<" || v.op === "<=" ? -Infinity : v.value;
  const b = v.op === ">" || v.op === ">=" ? Infinity : v.value;
  const aOpen = v.op === ">";
  const bOpen = v.op === "<";
  const L = r.low ?? -Infinity;
  const H = r.high ?? Infinity;
  const same = (x: number, y: number) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= EPS * Math.max(1, Math.abs(y));
  // A lab result is never below zero, so "<0.3" against a range that starts at 0 (inclusive) cannot fall below it.
  const floorZero = (v.op === "<" || v.op === "<=") && r.low === 0 && r.lowIncl;
  const lowOK = floorZero || L === -Infinity || (a > L && !same(a, L)) || (same(a, L) && (aOpen || r.lowIncl));
  const highOK = H === Infinity || (b < H && !same(b, H)) || (same(b, H) && (bOpen || r.highIncl));
  if (lowOK && highOK) {
    // A value of 0 on a range that starts at 0 is not on an edge: nothing can be lower.
    const lowEdge = !floorZero && same(a, L) && !aOpen && r.lowIncl && !(L === 0 && a === 0);
    const highEdge = same(b, H) && !bOpen && r.highIncl;
    return lowEdge || highEdge ? "edge" : "inside";
  }
  if ((a > H && !same(a, H)) || (same(a, H) && (aOpen || !r.highIncl))) return "above";
  if ((b < L && !same(b, L)) || (same(b, L) && (bOpen || !r.lowIncl))) return "below";
  return "unclear";
}

/** A word value against range words: "inside" when the range accepts it, "outside" when both are known words of one family. */
export function compareWord(v: Extract<Parsed, { kind: "word" }>, r: Extract<RangeRead, { kind: "words" }>): "inside" | "outside" | "unclear" {
  if (v.family === "unclear") return "unclear";
  if (v.family !== r.family) return "unclear";
  return r.words.includes(v.word) ? "inside" : "outside";
}

// ---------- Flags ----------

/** "normal" is a flag column that says the result is normal ("N", "Normal"); "none" is no flag at all. */
export type FlagRead = { kind: "none" | "normal" | "high" | "low" | "abnormal" | "critical" | "critical_high" | "critical_low" | "unknown"; text: string };

/** Flag words a lab may spell out. */
const FLAG_WORD: Record<string, FlagRead["kind"]> = {
  normal: "normal",
  wnl: "normal",
  high: "high",
  hi: "high",
  low: "low",
  lo: "low",
  abnormal: "abnormal",
  abn: "abnormal",
  critical: "critical",
  panic: "critical",
  alert: "critical",
};

/**
 * The flag area split into pieces, the same way for the read's flag, the row and every note: spaces, "|", and the
 * punctuation labs put around flags ("H,C", "L(C)", "[H]", "C:"), and a dot or dash between letters ("Crit.Low", "CRIT-L").
 */
export function flagPieces(text: string): string[] {
  return text
    .replace(/\u203c/g, "!!")
    .replace(/(?<=[A-Za-z*!])[.-](?=[A-Za-z*!])/g, " ")
    .split(/[\s|,;:()[\]{}]+/)
    .map((t) => t.replace(/^[.]+|[.]+$/g, ""))
    .filter(Boolean);
}

/** A piece that reads as a flag: capitals and flag signs ("H", "LL", "L*", "↓↓", "C", "PH"), or a flag word ("Hi", "CRIT", "Panic"). */
export function isFlagPiece(p: string): boolean {
  return /^(?:[HLACN*!↑↓<>^#+]{1,4}|P[HL]|V[HL]|[HL]P|CR|<<|>>)$/.test(p) || Object.hasOwn(FLAG_WORD, p.toLowerCase()) || /^crit\w*$/i.test(p);
}

/** One flag piece. Anything with C, CRIT, PANIC, LL, HH, !, ↑↑, ↓↓, or * on H or L is critical. Any other piece the app does not know is "unknown". */
function pieceKind(p: string): FlagRead["kind"] {
  const w = p.toLowerCase();
  if (/^crit\w*$/.test(w)) return "critical";
  if (Object.hasOwn(FLAG_WORD, w)) return FLAG_WORD[w];
  if (p === "N") return "normal";
  // "***" next to a flag is the usual critical banner on a row ("L ***").
  // AA (critically abnormal), VL and VH (very low and high), LP and HP (panic), CR, << and >> are critical marks too.
  const crit = /C|!|LL|HH|↑↑|↓↓|^P[HL]$|^V[HL]$|^[HL]P$|^AA$|^<<$|^>>$|^<L$|^>H$|^\*{3}$/.test(p) || (p.includes("*") && /[HL]/.test(p));
  const up = /H|↑|^>>$/.test(p);
  const down = /L|↓|^<<$/.test(p);
  if (crit) return up && !down ? "critical_high" : down && !up ? "critical_low" : "critical";
  if (/^(?:H|↑|\+)$/.test(p)) return "high";
  if (/^(?:L|↓)$/.test(p)) return "low";
  if (/^(?:A|AA|\*|\*\*)$/.test(p)) return "abnormal";
  return "unknown";
}

/**
 * One flag from its pieces. A critical piece wins, with a direction when the other pieces give one ("L CRIT", "Crit.Low").
 * Otherwise a piece the app does not know, or two pieces that disagree ("N,A", "L(H)"), is "unknown": a person looks.
 */
export function readFlag(pieces: string[], text: string): FlagRead {
  const kinds = pieces.map((p) => (isFlagPiece(p) ? pieceKind(p) : "unknown"));
  if (!kinds.length) return { kind: "none", text: "" };
  if (kinds.some((k) => isCriticalFlag(k))) {
    const up = kinds.some((k) => k === "high" || k === "critical_high");
    const down = kinds.some((k) => k === "low" || k === "critical_low");
    return { kind: up && !down ? "critical_high" : down && !up ? "critical_low" : "critical", text };
  }
  const set = new Set(kinds);
  if (set.has("unknown") || set.size > 1) return { kind: "unknown", text };
  return { kind: kinds[0], text };
}

/** The lab's flag as printed. An empty flag ("", "-") is "none". A flag the app does not know is "unknown". */
export function parseFlag(raw: string | null | undefined): FlagRead {
  const t = (raw ?? "").trim();
  if (!t || /^-+$/.test(t)) return { kind: "none", text: "" };
  return readFlag(flagPieces(t), t);
}

/** The pieces of a text that are flags on their own (H, L, HH, A, *, CRIT, L(C)). Letters count only in capitals or as whole flag words. */
export function flagTokens(text: string): string[] {
  return flagPieces(text).filter((p) => isFlagPiece(p));
}

export function isCriticalFlag(f: FlagRead["kind"]): boolean {
  return f === "critical" || f === "critical_high" || f === "critical_low";
}

/** Does the flag agree with how the value compares? */
export function flagAgrees(f: FlagRead["kind"], c: Compared | "outside" | "inside"): boolean {
  switch (f) {
    case "none":
    case "normal":
      return c === "inside";
    case "high":
    case "critical_high":
      return c === "above";
    case "low":
    case "critical_low":
      return c === "below";
    case "abnormal":
    case "critical":
      return c === "above" || c === "below" || c === "outside";
    default:
      return false;
  }
}
