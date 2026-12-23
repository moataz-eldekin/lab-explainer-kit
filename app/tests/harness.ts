/** Shared helpers for the offline tests: a page from a few lines, and the rows Text to JSON would return for it. */
import { buildResults } from "../lib/results";
import type { LabResult, Page, Report } from "../lib/types";

export type Row = {
  test: string;
  value: string | null;
  unit?: string | null;
  range?: string | null;
  range_unit?: string | null;
  flag?: string | null;
  collected?: string | null;
  status?: string | null;
  comment?: string | null;
  quote?: string | null;
  specimen?: string;
  page?: number;
};
export type Pg = { lines: string[]; rows: Row[]; role?: "current" | "earlier"; name?: string; dob?: string; collected?: string; lab?: string };
export type Who = { sex?: "female" | "male"; age?: number; dob?: string };

export const PATIENT = "Alex Doe";
export const DOB = "1970-05-04";

/** Runs plain code on pages made of the given lines, with the given rows as Text to JSON's read. */
export function run(pages: Pg[], who: Who = { sex: "female", age: 56 }) {
  const raw = { pages: [] as unknown[], results: [] as unknown[] };
  const list: Page[] = pages.map((p, i) => {
    const n = i + 1;
    const collected = p.collected ?? "2026-11-20";
    const us = `${collected.slice(5, 7)}/${collected.slice(8)}/${collected.slice(0, 4)}`;
    raw.pages.push({ page: n, patient_name: p.name ?? PATIENT, dob: p.dob ?? who.dob ?? DOB, report_type: "Lab report", collected, lab: p.lab ?? "Test Lab" });
    for (const r of p.rows)
      raw.results.push({
        page: r.page ?? n,
        test: r.test,
        specimen: r.specimen ?? "unknown",
        value: r.value,
        unit: r.unit ?? null,
        range: r.range ?? null,
        range_unit: r.range_unit ?? null,
        flag: r.flag ?? null,
        collected: r.collected ?? null,
        status: r.status ?? null,
        comment: r.comment ?? null,
        quote: r.quote === undefined ? null : r.quote,
      });
    const text = [`TEST LAB`, `Patient: ${p.name ?? PATIENT}     DOB: ${(p.dob ?? who.dob ?? DOB).replace(/(\d{4})-(\d{2})-(\d{2})/, "$2/$3/$1")}`, `Collected: ${us}`, "", ...p.lines].join("\n");
    return { n, text, role: p.role ?? "current", source: "text", status: "ok" };
  });
  // A quote that is not given is the row line that holds the test name.
  for (const r of raw.results as Array<Record<string, unknown>>) {
    if (r.quote !== null) continue;
    const page = list[(r.page as number) - 1];
    r.quote = page.text.split("\n").find((l) => l.toLowerCase().includes(String(r.test).toLowerCase())) ?? null;
  }
  const report = { patient: { name: PATIENT, dob: who.dob ?? DOB, sex: who.sex, age: who.age }, pages: list } as unknown as Report;
  return buildResults(report, [{ pages: list.map((p) => p.n), raw }]);
}

/** One row on one page: the result plain code gives. */
export function one(line: string, row: Row, who?: Who, extra: string[] = []): LabResult {
  const built = run([{ lines: [line, ...extra], rows: [row] }], who);
  return built.results[0];
}

let count = 0;
const failed: string[] = [];
export function check(name: string, pass: boolean, detail: unknown = "") {
  count++;
  if (!pass) failed.push(`FAIL  ${name}${detail === "" ? "" : `\n      ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
}
export const eq = (name: string, got: unknown, want: unknown) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
export function done(label: string) {
  for (const f of failed) console.log(f);
  console.log(`${label}: ${count - failed.length} of ${count} passed`);
  if (failed.length) process.exit(1);
}

const URINE = /^(?:protein|glucose|ketones|blood|nitrite|leukocyte esterase|clarity|color|specific gravity|ph|bilirubin|urobilinogen)$/i;

/**
 * A lazy reader, as a weak Text to JSON read would be: test, value, range and unit from the row,
 * and no flag, status or comment. Plain code must find everything else on the page itself.
 * Columns are split on two or more spaces, or on "|".
 */
export function lazyRead(line: string): Row {
  const cols = line
    .trim()
    .split(/\s{2,}|\t|\s*\|\s*/)
    .filter(Boolean);
  const test = cols[0];
  const numeric = /^[<>≤≥~]?=?\s*[\d.,]+[*H]?$/.test((cols[1] ?? "").split(" ")[0]) && /^[^\s]+ (?:[a-zA-Zµ%/][\w/^.*%]*)$/.test(cols[1] ?? "");
  const [value = null, ...valueRest] = numeric ? (cols[1] ?? "").split(" ") : [cols[1] ?? null];
  const rest = cols.slice(2).map((c) => c.replace(/^\((.*)\)$/, "$1").replace(/^ref(?:erence)?:\s*/i, ""));
  const isRange = (c: string) =>
    (/\d\s*(?:-|\u2013|to)\s*\d|^[<>≤≥]=?\s*\d|^[<>]\s*or\s*=\s*\d|\d\s*$/i.test(c) && !/^mL\/min\/1\.73(?:\s?m2)?$/i.test(c)) ||
    /^(?:negative|non-?reactive|nonreactive|not detected|clear|yellow|none seen|no growth|normal)$/i.test(c);
  const range = rest.find((c) => isRange(c) && !/^(?:H|L|HH|LL|A|C|N)$/.test(c)) ?? null;
  const unitCol = rest.find(
    (c) => c !== range && /^[a-zA-Zµ%/][a-zA-Z0-9µ/^.*%]*$|^x?10[\^*]\d\/\w+$|^mL\/min\/1\.73(?:\s?m2)?$/.test(c) && !/^(?:H|L|HH|LL|A|C|N|Final)$/.test(c) && !/^(?:[A-Z]{2}|\d{2})$/.test(c),
  );
  const unit = valueRest.join(" ") || unitCol || null;
  return { test, value, range, unit, quote: line.trim(), specimen: URINE.test(test) ? "urine" : "unknown" };
}
/** The status plain code gives one row read lazily. */
export function statusOf(line: string, who?: Who, extra: string[] = []): LabResult {
  return one(line, lazyRead(line), who, extra);
}
