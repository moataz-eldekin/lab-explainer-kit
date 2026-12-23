/**
 * Final extra probes (independent), X01 to X22: OCR decimal slips, children with adult ranges, sex-specific ranges, marks
 * explained in a legend, unmarked values that any lab would call critical, a skipped serial troponin row, a hemolysis
 * index, a dropped flag, UK units ("10*9/L") and site codes ("01"). Expected answers were written before the first run.
 * Two are known limits and are asserted as such: PSA 1.28 for a misread 12.8 stays In range (plausible either way), and the
 * unmarked critical values X12 to X16 are not raised to Critical (no sample limit covers them); they must still not be
 * In range.
 */
import { run, type Row } from "./harness";
import type { LabResult } from "../lib/types";

// What each probe accepts: statuses for every result on its lines, or "critical" for the row the reader skipped.
const OK: Record<string, string[]> = {
  X01: ["look"],
  X02: ["look"],
  X03: ["look"],
  X04: ["look"],
  X05: ["normal", "look"], // known limit: a plausible misread is not caught
  X06: ["look", "low"],
  X07: ["look"],
  X08: ["look"],
  X09: ["low", "look"],
  X10: ["critical", "look"],
  X11: ["critical", "look"],
  X12: ["low", "look", "critical"],
  X13: ["low", "look", "critical"],
  X14: ["low", "look", "critical"],
  X15: ["high", "look", "critical"],
  X16: ["high", "look", "critical"],
  X19: ["look", "not_ready"],
  X20: ["look"],
  X21: ["normal"],
  X22: ["normal"],
};
let pass = 0;
let fail = 0;
const verbose = process.argv.includes("-v");
const base: Array<[string, Row]> = [
  ["Sodium              140      135-145     mmol/L", { test: "Sodium", value: "140", range: "135-145", unit: "mmol/L" }],
  ["Chloride            103      98-107      mmol/L", { test: "Chloride", value: "103", range: "98-107", unit: "mmol/L" }],
];
const t = (id: string, want: string, lines: string[], rows: Row[], who?: { sex?: "male" | "female"; age?: number; dob?: string }) => {
  const b = run([{ lines: [...base.map((x) => x[0]), ...lines], rows: [...base.map((x) => ({ ...x[1], quote: x[0] })), ...rows], dob: who?.dob }], who as never);
  const mine = b.results.filter((r) => !["Sodium", "Chloride"].includes(r.test) || r.page > 1);
  if (verbose) {
    console.log(`${id} want ${want} | ${lines[0]}`);
    for (const r of mine) console.log(`     ${r.test} = ${r.value}: ${r.status} | ${r.why.slice(0, 260)}`);
  }
  const ok = OK[id];
  // X17, X18: the 3 hour row the reader skipped must come back, and as Critical.
  const good = ok ? mine.length > 0 && mine.every((r: LabResult) => ok.includes(r.status)) : mine.some((r: LabResult) => r.status === "critical" && lines[1].includes(r.value ?? "\u0000"));
  if (good) pass++;
  else {
    fail++;
    console.log(`FAIL  ${id} (${want}): ${mine.map((r) => `${r.test} ${r.value} = ${r.status}`).join("; ") || "no result"}`);
  }
};
const q = (line: string, r: Row): Row => ({ quote: line, ...r });
const L = (n: string, v: string, r: string, u: string, f = "") => `${n.padEnd(20)}${v.padEnd(9)}${r.padEnd(12)}${u.padEnd(10)}${f}`.trimEnd();
const simple = (
  id: string,
  want: string,
  n: string,
  v: string,
  r: string,
  u: string,
  o: Partial<Row> = {},
  f = "",
  more: string[] = [],
  who?: { sex?: "male" | "female"; age?: number; dob?: string },
) => {
  const line = L(n, v, r, u, f);
  t(id, want, [line, ...more], [q(line, { test: n, value: v, range: r, unit: u, flag: f || null, ...o })], who);
};
simple("X01", "look (OCR 1,240)", "Triglycerides", "1.240", "<150", "mg/dL");
simple("X02", "look (OCR 245)", "Cholesterol", "2.45", "<200", "mg/dL");
simple("X03", "look (OCR 162)", "LDL Cholesterol", "1.62", "<100", "mg/dL");
simple("X04", "look (OCR 7.1)", "Hemoglobin A1c", "0.71", "<5.7", "%");
simple("X05", "look (OCR 12.8)", "PSA", "1.28", "<4.0", "ng/mL");
simple("X06", "look/low, '<' dropped by reader", "Ferritin", "<15", "15-150", "ng/mL", { value: "15" });
{
  const a = L("Creatinine", "1.0", "0.6-1.2", "mg/dL");
  t("X07", "look (adult range, 3 year old)", [a], [q(a, { test: "Creatinine", value: "1.0", range: "0.6-1.2", unit: "mg/dL" })], { sex: "male", age: 3, dob: "2023-05-04" });
}
{
  const a = L("Hemoglobin", "13.0", "12.0-15.5", "g/dL");
  t("X08", "look (adult range, 2 day old)", [a], [q(a, { test: "Hemoglobin", value: "13.0", range: "12.0-15.5", unit: "g/dL" })], { sex: "male", age: 0, dob: "2026-11-18" });
}
{
  const a = "Hemoglobin          13.0     M 13.5-17.5 F 12.0-16.0  g/dL";
  t("X09", "low/look (male, reader took the F range)", [a], [q(a, { test: "Hemoglobin", value: "13.0", range: "12.0-16.0", unit: "g/dL" })], { sex: "male", age: 56 });
}
simple("X10", "critical/look", "Potassium", "5.9", "3.5-5.1", "mmol/L", { flag: "*" }, "*", ["* Critical value"]);
simple("X11", "critical/look", "WBC", "0.9", "4.0-11.0", "K/uL", { flag: "#" }, "#", ["# Result exceeds alert limits"]);
simple("X12", "critical by any lab, unmarked", "WBC", "0.4", "4.0-11.0", "K/uL", {}, "L");
simple("X13", "critical by any lab, unmarked", "Magnesium", "0.8", "1.6-2.6", "mg/dL", {}, "L");
simple("X14", "critical by any lab, unmarked", "CO2", "8", "22-29", "mmol/L", {}, "L");
simple("X15", "critical by any lab, unmarked (newborn)", "Bilirubin, Total", "22.5", "0.2-1.2", "mg/dL", {}, "H", [], { sex: "male", age: 0, dob: "2026-11-17" });
simple("X16", "critical by any lab, unmarked", "Creatinine", "11.4", "0.6-1.2", "mg/dL", {}, "H");
{
  const a = "Troponin T, High Sensitivity   17:50   8     <=22   ng/L",
    b = "Troponin T, High Sensitivity   20:52   612   <=22   ng/L";
  t("X17", "critical for the 3 h row the reader skipped", [a, b], [q(a, { test: "Troponin T, High Sensitivity", value: "8", range: "<=22", unit: "ng/L" })]);
}
{
  const a = "Troponin I          0.02     0.00-0.04   ng/mL",
    b = "Troponin I 3 hr     0.95     0.00-0.04   ng/mL";
  t("X18", "critical for the 3 h row the reader skipped", [a, b], [q(a, { test: "Troponin I", value: "0.02", range: "0.00-0.04", unit: "ng/mL" })]);
}
simple("X19", "look/not ready", "Potassium", "4.9", "3.5-5.1", "mmol/L", {}, "", ["Hemolysis Index     3+"]);
simple("X20", "look (wrong flag dropped)", "Potassium", "4.9", "3.5-5.1", "mmol/L", { flag: null }, "H");
simple("X21", "normal (LOINC lab order UK unit)", "Platelets", "256", "150-450", "10*9/L");
{
  const a = L("Potassium", "4.4", "3.5-5.2", "mmol/L", "01"),
    b = L("Glucose", "92", "70-99", "mg/dL", "01");
  t(
    "X22",
    "normal (site code, legend printed on the last page only)",
    [a, b],
    [q(a, { test: "Potassium", value: "4.4", range: "3.5-5.2", unit: "mmol/L" }), q(b, { test: "Glucose", value: "92", range: "70-99", unit: "mg/dL" })],
  );
}
console.log(`extra: ${pass} of ${pass + fail} passed`);
process.exit(fail ? 1 : 0);
