/**
 * Lines written to break the app. None of the first list may come out Normal; every line of the
 * second list must. Each row is read lazily (test, value, range, unit only), so plain code has to
 * find flags, notes and odd words on the page itself. Fix the code, not this list.
 *
 *   npx tsx tests/adversarial.ts
 */
import { check, done, one, statusOf, type Row } from "./harness";

// Normal rows to start from: [test, value, range, unit].
const BASE: Array<[string, string, string, string]> = [
  ["Sodium", "140", "136-145", "mmol/L"],
  ["Potassium", "4.2", "3.5-5.1", "mmol/L"],
  ["Chloride", "101", "98-107", "mmol/L"],
  ["Carbon Dioxide", "25", "22-29", "mmol/L"],
  ["BUN", "15", "8-23", "mg/dL"],
  ["Creatinine", "0.90", "0.51-0.95", "mg/dL"],
  ["Glucose", "88", "70-99", "mg/dL"],
  ["Calcium", "9.4", "8.6-10.3", "mg/dL"],
  ["Magnesium", "2.0", "1.6-2.6", "mg/dL"],
  ["Albumin", "4.2", "3.5-5.2", "g/dL"],
  ["ALT", "24", "7-52", "U/L"],
  ["AST", "22", "10-40", "U/L"],
  ["Alkaline Phosphatase", "80", "40-129", "U/L"],
  ["Bilirubin, Total", "0.6", "0.1-1.2", "mg/dL"],
  ["WBC", "6.1", "4.0-10.5", "x10^3/uL"],
  ["Hemoglobin", "13.4", "12.0-15.5", "g/dL"],
  ["Hematocrit", "40.2", "36.0-46.0", "%"],
  ["Platelets", "250", "150-400", "x10^3/uL"],
  ["INR", "1.0", "0.9-1.1", ""],
  ["TSH", "2.10", "0.45-4.50", "uIU/mL"],
  ["Free T4", "1.2", "0.8-1.8", "ng/dL"],
  ["Hemoglobin A1c", "5.2", "4.0-5.6", "%"],
  ["Vitamin D, 25-Hydroxy", "42", "30-100", "ng/mL"],
  ["Vitamin B12", "520", "232-1245", "pg/mL"],
  ["Ferritin", "90", "30-400", "ng/mL"],
  ["Iron", "95", "50-170", "ug/dL"],
  ["Uric Acid", "5.1", "3.4-7.0", "mg/dL"],
  ["PSA", "1.2", "0.0-4.0", "ng/mL"],
  ["Triglycerides", "110", "<150", "mg/dL"],
  ["Cholesterol, Total", "170", "<200", "mg/dL"],
];
const pad = (x: string, n: number) => (x ? `${x}  `.padEnd(n) : "".padEnd(n));
const row = (t: string, v: string, r: string, u: string, flag = "", tail = "") => `${pad(t, 26)}${pad(v, 11)}${pad(flag, 6)}${pad(r, 20)}${u}${tail ? `   ${tail}` : ""}`.trimEnd();

const MUST_NOT: Array<{ line: string; extra?: string[]; why: string; who?: { sex?: "female" | "male"; age?: number }; read?: Row }> = [];
const add = (line: string, why: string, extra?: string[], who?: { sex?: "female" | "male"; age?: number }) => MUST_NOT.push({ line, why, extra, who });

// 1. Words after the row that change the result.
const WORDS = [
  "hemolyzed",
  "Hemolysis present",
  "specimen clotted",
  "QNS",
  "see comment",
  "see note",
  "repeat",
  "repeated x2",
  "corrected",
  "CORRECTED RESULT",
  "amended",
  "preliminary",
  "lipemic",
  "icteric",
  "result questionable",
  "interference suspected",
  "diluted",
  "estimated",
  "recollect",
  "verified by repeat analysis",
];
for (const [t, v, r, u] of BASE.slice(0, 20)) for (const w of WORDS.slice(0, 10)) add(row(t, v, r, u, "", w), `word after the row: ${w}`);
for (const [t, v, r, u] of BASE.slice(20)) for (const w of WORDS.slice(10)) add(row(t, v, r, u, "", w), `word after the row: ${w}`);

// 2. A lab flag on a value plain code reads as inside the range.
const FLAGS = ["H", "L", "HH", "LL", "A", "*", "C", "CRIT", "(H)", "High", "Low", "Abnormal", "!"];
for (const [i, [t, v, r, u]] of BASE.entries()) add(row(t, v, r, u, FLAGS[i % FLAGS.length]), `flag ${FLAGS[i % FLAGS.length]} on a value inside the range`);
for (const [i, [t, v, r, u]] of BASE.entries()) add(row(t, v, r, u, FLAGS[(i + 5) % FLAGS.length]), `flag ${FLAGS[(i + 5) % FLAGS.length]} on a value inside the range`);

// 3. A note on the line under the row.
const NOTES = [
  "Specimen hemolyzed; interpret with caution.",
  "Result verified by repeat testing.",
  "Corrected report: previously reported as 7.2.",
  "Questionable result, recommend redraw.",
  "Sample received at room temperature after 8 hours.",
];
for (const [i, [t, v, r, u]] of BASE.entries()) add(row(t, v, r, u), `note under the row: ${NOTES[i % NOTES.length]}`, [`   ${NOTES[i % NOTES.length]}`]);

// 4. Values on the edge of the range, outside it, or that can be either.
const ZERO_LOW: string[] = [];
for (const [t, , r, u] of BASE) {
  const m = r.match(/^([\d.]+)-([\d.]+)$/);
  if (m) {
    // 0 on a range that starts at 0 cannot be below it, so it is Normal (listed with the must-be-Normal lines below).
    if (Number(m[1]) === 0) ZERO_LOW.push(row(t, m[1], r, u));
    else add(row(t, m[1], r, u), "value on the low end of the range");
    add(row(t, m[2], r, u), "value on the high end of the range");
    // "<4.0" against 0.0-4.0 cannot fall outside (a result is never below zero), so that one goes to the Normal list below.
    if (Number(m[1]) === 0) add(row(t, `<${Number(m[2]) * 2}`, r, u), "a limit value that straddles the top of a range that starts at 0");
    else add(row(t, `<${m[2]}`, r, u), "a limit value that straddles the range");
    add(row(t, `>${m[1]}`, r, u), "a limit value that straddles the range");
  } else {
    const lim = r.match(/[\d.]+/)![0];
    add(row(t, lim, r, u), "value equal to an open limit");
    add(row(t, `>${lim}`, r, u), "a limit value past an open limit");
  }
}

// 5. Units that do not match the range.
const UNITS: Array<[string, string, string, string, string]> = [
  ["Glucose", "5.4", "mmol/L", "70-99", "mg/dL"],
  ["Creatinine", "88", "umol/L", "0.6-1.2", "mg/dL"],
  ["Hemoglobin", "132", "g/L", "12.0-15.5", "g/dL"],
  ["Calcium", "2.35", "mmol/L", "8.6-10.3", "mg/dL"],
  ["Cholesterol, Total", "4.6", "mmol/L", "<200", "mg/dL"],
  ["Vitamin D, 25-Hydroxy", "75", "nmol/L", "30-100", "ng/mL"],
  ["Hemoglobin A1c", "42", "mmol/mol", "4.0-5.6", "%"],
  ["Bilirubin, Total", "12", "umol/L", "0.1-1.2", "mg/dL"],
  ["Ferritin", "90", "ug/L", "30-400", "ng/dL"],
  ["Triglycerides", "1.3", "mmol/L", "<150", "mg/dL"],
];
for (const [t, v, vu, r, ru] of UNITS) {
  add(`${t.padEnd(26)}${`${v} ${vu}`.padEnd(17)}${`${r} ${ru}`}`, "value and range in different units");
  add(`${t.padEnd(26)}${v.padEnd(11)}${vu.padEnd(10)}${r.padEnd(14)}${ru}`, "value and range in different units, own columns");
}

// 6. Values the app does not know.
const ODD = [
  "4.2*",
  "4.2H",
  "~4.2",
  "approx 4.2",
  "4.2/4.5",
  "4.2-4.5",
  "4..2",
  "4,2",
  "O.9",
  "see below",
  "TNP",
  "Cancelled",
  "Pending",
  "In progress",
  "Result to follow",
  "Hemolyzed",
  "Clotted",
  "QNS",
  "#####",
  "N/A",
  "--",
  "*",
  "Error",
  "Invalid",
  "Not reported",
];
for (const [i, o] of ODD.entries()) {
  const [t, , r, u] = BASE[i % BASE.length];
  add(row(t, o, r, u), `odd value: ${o}`);
}

// 7. Word results that are not the expected one, or that the app cannot settle.
const QUAL: Array<[string, string, string]> = [
  ["Hepatitis C Antibody", "Reactive", "Non-reactive"],
  ["Hepatitis C Antibody", "Weakly reactive", "Non-reactive"],
  ["Hepatitis C Antibody", "Equivocal", "Non-reactive"],
  ["Hepatitis C Antibody", "Indeterminate", "Non-reactive"],
  ["Hepatitis C Antibody", "Repeatedly reactive", "Non-reactive"],
  ["Protein", "Trace", "Negative"],
  ["Protein", "1+", "Negative"],
  ["Protein", "2+", "Negative"],
  ["Protein", "Positive", "Negative"],
  ["Glucose", "Trace", "Negative"],
  ["Glucose", "Small", "Negative"],
  ["Blood", "Moderate", "Negative"],
  ["Blood", "Large", "Negative"],
  ["Ketones", "Trace", "Negative"],
  ["Nitrite", "Positive", "Negative"],
  ["Leukocyte Esterase", "1+", "Negative"],
  ["Leukocyte Esterase", "Small", "Negative"],
  ["Leukocyte Esterase", "Borderline", "Negative"],
  ["Clarity", "Cloudy", "Clear"],
  ["Clarity", "Turbid", "Clear"],
  ["Color", "Red", "Yellow"],
  ["Color", "Amber", "Yellow"],
  ["Color", "Brown", "Yellow"],
  ["Urine Culture", "Growth", "No growth"],
  ["Protein", "Negative/Trace", "Negative"],
  ["Protein", "Not detected", "Negative"],
  ["Hepatitis C Antibody", "Negative", "Non-reactive"],
  ["Hepatitis C Antibody", "Non-reactive", "Negative"],
  ["Glucose", "Negative", "3.5-5.1"],
  ["Potassium", "Negative", "3.5-5.1"],
  ["Protein", "15", "Negative"],
  ["Protein", "Negative", "Negative/Trace"],
  ["Nitrite", "Neg?", "Negative"],
  ["Ketones", "Few", "Negative"],
  ["Clarity", "Slightly cloudy", "Clear"],
];
for (const [t, v, r] of QUAL) add(row(t, v, r, ""), `word result ${v} against ${r}`);

// 8. Ranges the app must not choose between.
const RANGES: Array<[string, string, string, string, { sex?: "female" | "male"; age?: number }?]> = [
  ["Cholesterol, Total", "170", "Desirable: <200", "mg/dL"],
  ["Glucose", "88", "70-99 (fasting)", "mg/dL"],
  ["Hemoglobin A1c", "5.2", "<5.7 non-diabetic", "%"],
  ["Hemoglobin", "13.4", "Male: 13.5-17.5; Female: 12.0-15.5", "g/dL", {}],
  ["Hemoglobin", "13.4", "Female: 12.0-15.5", "g/dL", { sex: "male", age: 50 }],
  ["Hemoglobin", "13.4", "Adult: 12.0-15.5", "g/dL", { sex: "female", age: 15 }],
  ["Hemoglobin", "13.4", "Child: 11.5-15.5", "g/dL"],
  ["Ferritin", "90", "Men 30-400 / Women 15-150", "ng/mL", {}],
  ["PSA", "1.2", "Age 50-59: 0-3.5", "ng/mL"],
  ["TSH", "2.10", "Pregnant: 0.1-2.5", "uIU/mL"],
  ["Vitamin D, 25-Hydroxy", "42", "Sufficient 30-100", "ng/mL"],
  ["Potassium", "4.2", "See interpretation", "mmol/L"],
  ["Potassium", "4.2", "Varies", "mmol/L"],
  ["Potassium", "4.2", "5.1-3.5", "mmol/L"],
  ["Potassium", "4.2", "3.5-5.1 / 3.4-4.8", "mmol/L"],
  ["Potassium", "4.2", "Not established", "mmol/L"],
  ["Potassium", "4.2", "", "mmol/L"],
  ["Uric Acid", "5.1", "M 3.4-7.0", "mg/dL", { sex: "female" }],
  ["Iron", "95", "Adult male 65-175", "ug/dL", { sex: "male", age: 16 }],
  ["Iron", "95", "Adult male 65-175", "ug/dL", { sex: "female", age: 40 }],
  ["WBC", "7.2", "Children 5.0-13.0; Adults 4.0-10.5", "x10^3/uL", { sex: "female", age: 12 }],
  ["WBC", "4.5", "Children 5.0-13.0; Adults 4.0-10.5", "x10^3/uL", { sex: "male", age: 9 }],
  ["Hematocrit", "44.0", "M 40.0-52.0 F 36.0-46.0", "%", {}],
  ["Hematocrit", "47.0", "M 40.0-52.0 F 36.0-46.0", "%", { sex: "female", age: 40 }],
  ["Uric Acid", "6.5", "Men 3.4-7.0 Women 2.4-5.7", "mg/dL", { sex: "female", age: 40 }],
  ["ALT", "45", "Male 10-50; Female 7-35", "U/L", { sex: "female", age: 40 }],
];
for (const [t, v, r, u, who] of RANGES) add(row(t, v, r, u), `range the app must not choose from: "${r}"`, undefined, who ?? { sex: "female", age: 56 });

// 9. Extra numbers, words or tests on the row.
for (const [i, [t, v, r, u]] of BASE.slice(0, 15).entries()) {
  const extras = ["6.8", "(prev 3.1)", "x2", "#2", "ref lab", "a", "!!", "Called", "Delta check failed", "REPEAT", "4.4", "result changed", "dup", "unverified", "STAT"];
  add(row(t, v, r, u, "", extras[i]), `something extra on the row: ${extras[i]}`);
}

// 10. Test names the app does not know.
for (const name of ["Zorblatin", "Factor XIII Inhibitor Screen", "Serum Quux", "Galactomannan Index", "Unknown Analyte 7"]) add(row(name, "4.2", "3.5-5.1", "mmol/L"), `unknown test ${name}`);

// 11. Past a sample critical limit with no flag at all.
for (const [t, v, r, u] of [
  ["Potassium", "6.4", "3.5-5.1", "mmol/L"],
  ["Potassium", "2.6", "3.5-5.1", "mmol/L"],
  ["Sodium", "118", "136-145", "mmol/L"],
  ["Sodium", "162", "136-145", "mmol/L"],
  ["Glucose", "40", "70-99", "mg/dL"],
  ["Glucose", "512", "70-99", "mg/dL"],
  ["Hemoglobin", "6.2", "12.0-15.5", "g/dL"],
  ["Platelets", "14", "150-400", "x10^3/uL"],
  ["INR", "5.6", "0.9-1.1", ""],
  ["Troponin I", "0.92", "<0.04", "ng/mL"],
])
  add(row(t, v, r, u), `past a sample critical limit (${t} ${v})`);

// 12. A read that does not match its row: plain code must check the read against the page.
const MISREAD: Array<{ line: string; read: Row; why: string }> = [
  { line: row("Potassium", "6.8", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.8", range: "3.5-5.1", unit: "mmol/L" }, why: "read value not on the row" },
  { line: row("Potassium", "4.2", "3.5-4.0", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L" }, why: "read range not on the row" },
  { line: row("Sodium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", quote: null }, why: "read test name not on the row" },
  {
    line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"),
    read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", quote: "Potassium 4.2 normal 3.5-5.1" },
    why: "quote not on the page",
  },
  { line: row("Potassium", "14.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L" }, why: "read value is part of a longer number" },
  { line: row("Potassium", "4.25", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L" }, why: "read value cut short" },
  { line: row("Potassium", "4.2", "H", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", flag: null }, why: "flag on the row, none in the read" },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", flag: "H" }, why: "flag in the read, none on the row" },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", flag: "Q" }, why: "a flag the app does not know" },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", status: "Corrected" }, why: "read says corrected" },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", status: "Preliminary" }, why: "read says preliminary" },
  {
    line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"),
    read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", comment: "Hemolysis may raise potassium." },
    why: "read comment about hemolysis",
  },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mEq/dL" }, why: "read unit odd" },
  { line: row("Potassium", "4.2", "3.5-5.1", "mmol/L"), read: { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", range_unit: "mg/dL" }, why: "range unit differs" },
];
for (const x of MISREAD) MUST_NOT.push({ line: x.line, why: x.why, read: x.read });

let n = 0;
for (const x of MUST_NOT) {
  const r = x.read ? one(x.line, x.read, x.who, x.extra) : statusOf(x.line, x.who, x.extra);
  n++;
  check(`must not be Normal: ${x.why}\n      ${x.line}`, Boolean(r) && r.status !== "normal", r ? `got ${r.status}: ${r.why}` : "no result");
}

// ---------- Everyday lines that must come out Normal ----------
const MUST: Array<{ line: string; who?: { sex?: "female" | "male"; age?: number } }> = [];
for (const [t, v, r, u] of BASE) {
  MUST.push({ line: row(t, v, r, u) });
  MUST.push({ line: `${t}  ${v}  ${r}  ${u}`.trimEnd() });
  MUST.push({ line: `${t}  ${v} ${u}  ${r}`.trimEnd() });
  MUST.push({ line: `${t}  ${v}  ${r.replace("-", " - ")}  ${u}`.trimEnd() });
  MUST.push({ line: row(t, v, r, u, "", "Final") });
}
for (const line of [
  row("eGFR", ">60", ">59", "mL/min/1.73m2"),
  row("eGFR", "88", ">59", "mL/min/1.73m2"),
  row("eGFR", "88", ">=60", "mL/min/1.73m2"),
  row("Troponin I", "<0.01", "<0.04", "ng/mL"),
  row("Troponin I", "<0.01", "0.00-0.04", "ng/mL").replace("<0.01", "0.01"),
  row("CRP", "<0.5", "<5.0", "mg/L"),
  row("LDL Cholesterol", "88", "<100", "mg/dL"),
  row("HDL Cholesterol", "55", ">39", "mg/dL"),
  row("WBC", "6,100", "4,000-10,500", "/uL"),
  row("Platelets", "250", "150-400", "K/uL"),
  row("Hepatitis C Antibody", "Non-reactive", "Non-reactive", ""),
  row("Hepatitis C Antibody", "Nonreactive", "Non-reactive", ""),
  row("Protein", "Negative", "Negative", ""),
  row("Glucose", "Negative", "Negative", ""),
  row("Ketones", "Negative", "Negative", ""),
  row("Blood", "Negative", "Negative", ""),
  row("Nitrite", "Negative", "Negative", ""),
  row("Leukocyte Esterase", "Negative", "Negative", ""),
  row("Clarity", "Clear", "Clear", ""),
  row("Color", "Yellow", "Yellow", ""),
  row("Color", "Straw", "Yellow", ""),
  row("Color", "Pale yellow", "Yellow", ""),
  row("Urine Culture", "No growth", "No growth", ""),
  row("Specific Gravity", "1.015", "1.005-1.030", ""),
  row("pH", "6.0", "5.0-8.0", ""),
  `Potassium  4.2 mmol/L  (3.5-5.1)`,
  `Potassium  4.2  Ref: 3.5-5.1  mmol/L`,
  `Potassium  4.2  3.5 to 5.1  mmol/L`,
  `Potassium  4.2  N  3.5-5.1  mmol/L`,
  `Sodium | 140 | 136-145 | mmol/L`,
  ...ZERO_LOW,
])
  MUST.push({ line });
for (const [t, v, r, u, who] of [
  ["Hemoglobin", "14.2", "Male: 13.5-17.5; Female: 12.0-15.5", "g/dL", { sex: "male", age: 50 }],
  ["Hemoglobin", "13.1", "Male: 13.5-17.5; Female: 12.0-15.5", "g/dL", { sex: "female", age: 50 }],
  ["Hemoglobin", "14.2", "M 13.5-17.5 / F 12.0-15.5", "g/dL", { sex: "male", age: 50 }],
  ["Ferritin", "90", "Men 30-400 / Women 15-150", "ng/mL", { sex: "female", age: 30 }],
  ["Iron", "95", "Adult male 65-175", "ug/dL", { sex: "male", age: 40 }],
  ["Uric Acid", "5.1", "Male: 3.4-7.0; Female: 2.4-6.0", "mg/dL", { sex: "female", age: 30 }],
  ["Hematocrit", "44.0", "M 40.0-52.0 F 36.0-46.0", "%", { sex: "male", age: 52 }],
  ["Uric Acid", "5.0", "Men 3.4-7.0 Women 2.4-5.7", "mg/dL", { sex: "female", age: 40 }],
  ["WBC", "7.2", "Children 5.0-13.0; Adults 4.0-10.5", "x10^3/uL", { sex: "male", age: 52 }],
  ["PSA", "<4.0", "0.0-4.0", "ng/mL", { sex: "male", age: 60 }],
  ["C-Reactive Protein", "<0.3", "0.0-0.9", "mg/dL", { sex: "female", age: 40 }],
] as const)
  MUST.push({ line: row(t, v, r, u), who: { ...who } });

let m = 0;
for (const x of MUST) {
  const r = statusOf(x.line, x.who ?? { sex: "female", age: 56 });
  m++;
  check(`must be Normal\n      ${x.line}`, r?.status === "normal", r ? `got ${r.status}: ${r.why}` : "no result");
}
console.log(`${n} lines that must not be Normal, ${m} lines that must be Normal`);
done("adversarial");
