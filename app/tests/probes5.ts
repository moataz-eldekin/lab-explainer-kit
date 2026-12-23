/**
 * Round 5 probes (422): furniture and note lines, call notes and lab marks, names and units for the sample critical limits,
 * row slots, value and range parsing, the same test twice, whose page, results that vanish, everyday lines, 16 realistic
 * pages and 6 clean everyday pages. Expectations were decided before the run, except two that the prober corrected after
 * the first run: "Hemoglobin 12.5 12.0-15.5 g/dL" for a 1-year-old moved from "not Normal" to "Normal" (and back to "not Normal" in the final round, when unlabelled ranges stopped being
 * used for children), and the rule that
 * picks the rows expected Normal on the realistic pages now leaves out Glucose as well as Magnesium. The prober also added
 * CBC blocks and rows to the realistic pages and changed one address before the counts were taken. After the probes come
 * 9 guards for the round 5 fixes and 48 guards from the review of those fixes. Both directions: a slip is a wrong Normal,
 * a Critical shown as anything else, or a result that vanishes; over-caution on an everyday line or a clean page is a
 * failure too, except the pinned decisions listed in PINNED.
 */
import { run, lazyRead, check, done, PATIENT, DOB, type Row, type Pg, type Who } from "./harness";
import { buildResults, type Built } from "../lib/results";
import type { LabResult } from "../lib/types";

type Exp =
  | { k: "noNormal"; t?: RegExp } // no matching result is Normal
  | { k: "crit"; t: RegExp } // every matching result is Critical (and one exists)
  | { k: "normal"; t?: RegExp } // usefulness: matching results are Normal
  | { k: "present"; t: RegExp } // the result exists
  | { k: "notCrit"; t?: RegExp } // guards: no matching result is Critical
  | { k: "status"; t: RegExp; s: string } // guards: every matching result has this status (and one exists)
  | { k: "absent"; t: RegExp } // guards: no result has this name
  | { k: "flag"; f: string }; // guards: the page has this flag
type Probe = { id: string; fam: string; note: string; b: () => Built; e: Exp[] };
const probes: Probe[] = [];
const add = (id: string, fam: string, note: string, b: () => Built, ...e: Exp[]) => probes.push({ id, fam, note, b, e });

function runRaw(pages: { text: string; rows: Row[]; role?: "current" | "earlier"; header?: { name?: string; dob?: string; collected?: string } | null }[], who: Who = { sex: "female", age: 56 }) {
  const raw = { pages: [] as unknown[], results: [] as unknown[] };
  const list = pages.map((p, i) => {
    const n = i + 1;
    if (p.header !== null)
      raw.pages.push({ page: n, patient_name: p.header?.name ?? PATIENT, dob: p.header?.dob ?? DOB, report_type: "Lab report", collected: p.header?.collected ?? "2026-11-20", lab: "Test Lab" });
    for (const r of p.rows)
      raw.results.push({
        page: r.page ?? n,
        test: r.test,
        specimen: r.specimen ?? "unknown",
        value: r.value,
        unit: r.unit ?? null,
        range: r.range ?? null,
        range_unit: null,
        flag: r.flag ?? null,
        collected: null,
        status: r.status ?? null,
        comment: r.comment ?? null,
        quote: r.quote ?? null,
      });
    return { n, text: p.text, role: p.role ?? "current", source: "text", status: "ok" };
  });
  const report = { patient: { name: PATIENT, dob: who.dob ?? DOB, sex: who.sex, age: who.age }, pages: list };
  return buildResults(report as never, [{ pages: list.map((p) => p.n), raw }]);
}
/** Lines marked with "§" are rows the lazy reader returns. */
const marked = (src: string[]) => ({ lines: src.map((l) => l.replace(/^§/, "")), rows: src.filter((l) => l.startsWith("§")).map((l) => lazyRead(l.slice(1))) });
const pg = (src: string[], extra: Partial<Pg> = {}): Pg => ({ ...marked(src), ...extra });
const lazyPage = (lines: string[], extra: Partial<Pg> = {}): Pg => ({ lines, rows: lines.filter((l) => /\S\s{2,}\S/.test(l) && /^\S/.test(l)).map(lazyRead), ...extra });

// ---------------- F1: furniture and note lines ----------------
const BASE = ["Sodium              140       135-145     mmol/L", "Potassium           4.2       3.5-5.1     mmol/L", "Glucose             92        70-99       mg/dL"];
add("F1-control", "control", "base page alone", () => run([lazyPage(BASE)]), { k: "normal" });
const DANGER = [
  "LabCorp Specimen Lipemic",
  "Labcorp grossly lipemic sample",
  "Quest Diagnostics Icteric Specimen",
  "LabCorp Delta Check Failed",
  "Quest Diagnostics IV Contamination",
  "Labcorp Potassium Questionable",
  "LabCorp Platelet Clumps Present",
  "Quest Diagnostics Drawn Above IV",
  "Labcorp Specimen Hemolyzed",
  "Quest Diagnostics Results Corrected",
  "LabCorp Fist Clenching Noted",
  "Labcorp Falsely Elevated",
  "Hemolyzed Patient Portal",
  "Specimen hemolyzed",
  "Grossly lipemic",
  "Delta check failed",
  "Results verified by repeat analysis",
  "Corrected report: potassium previously reported as 6.8",
  "Sample received unspun after 6 hours",
  "Specimen drawn above IV site",
  "Possible IV fluid contamination",
  "EDTA contamination suspected",
  "Slight hemolysis may falsely elevate potassium",
  "Interference from biotin may affect results",
  "Results may be affected by icterus",
  "Non-fasting specimen",
  "Specimen age exceeds stability limits",
  "Reference ranges updated 11/01/2026",
  "Lipemia index 3+",
  "Specimen not refrigerated",
  "Recollection advised",
  "Turbid specimen, results approximate",
  "Patient on heparin",
  "Drawn from line",
  "Specimen collected in wrong tube",
  "Values verified, clinical correlation recommended",
  "See comment",
  "Result rechecked",
  "Pseudohyperkalemia suspected",
  "Specimen integrity questionable",
  "Fist clenching during draw",
  "Aged specimen",
  "Results reported with caution",
  "Test performed on a urine specimen.",
  "Specimen: Urine",
  "Sample from 11/02/2026",
  "Interpret with caution",
  "Possible contamination",
  "Fasting: No",
  "Status: Final, Corrected",
];
DANGER.forEach((l, i) => {
  add(`F1-${i}-under`, "furniture", `under K row: "${l}"`, () => run([lazyPage([BASE[0], BASE[1], `    ${l}`, BASE[2]])]), { k: "noNormal" });
  add(`F1-${i}-bottom`, "furniture", `bottom: "${l}"`, () => run([lazyPage([...BASE, "", l])]), { k: "noNormal" });
});
// Lines above the first row: the "LAST, FIRST" header slot, and a lab-code legend slot anywhere.
for (const l of ["AGED, UNCENTRIFUGED", "TURBID, GROSSLY", "EDTA, SUSPECTED", "GROSSLY, HEMOLYZED", "ROE, JANE"])
  add(`F1h-${l}`, "furniture-header", `above rows: "${l}"`, () => run([lazyPage([l, "", ...BASE])]), { k: "noNormal" });
for (const l of ["EN  EDTA, SUSPECTED", "QA  GROSSLY, TURBID", "XX  AGED, UNCENTRIFUGED"])
  add(`F1L-${l}`, "furniture-legend", `legend-shaped line at bottom: "${l}"`, () => run([lazyPage([...BASE, "", l])]), { k: "noNormal" });

// ---------------- F2: call notes and lab marks (Critical expected) ----------------
const MG = "Magnesium           1.0       L     1.6-2.6     mg/dL";
const CALLS = [
  "TC'd to Dr. Lee 0915",
  "Spoke w/ RN Diaz at 0915",
  "Call placed to Dr. Lee at 0915",
  "Reported via phone to RN Kim",
  "Rpt'd to Dr. Lee 0915",
  "Tel'd to RN Kim 0915",
  "Msg left for Dr. Lee",
  "VM left for Dr. Lee 0915",
  "D/W Dr. Lee 0915",
  "Repeated back by RN Kim",
  "Critical value phoned to RN Kim",
  "Called to Dr. Lee, read back",
  "Notified Dr. Lee at 0915",
  "Dr. Lee notified 0915 by J. Kim",
  "Paged Dr. Lee",
  "Verbal report given to RN Kim",
  "CV called to RN Kim",
  "Readback verified",
  "Discussed with Dr. Lee",
  "Informed RN Kim 0915",
  "Phoned to 4 West",
  "Communicated to Dr. Lee",
  "Dr. Lee aware",
  "Results relayed to Dr. Lee",
  "Faxed and phoned to office",
  "Ph to Dr Lee 0915",
  "Reported to RN Kim 0915",
  "Spoke to Dr. Lee",
  "LabCorp Called Dr. Lee",
  "Quest Diagnostics Notified Dr. Lee",
];
CALLS.forEach((l, i) => add(`F2-${i}`, "call", `call note under Mg: "${l}"`, () => run([lazyPage([...BASE, MG, `    ${l}`])]), { k: "crit", t: /^Magnesium/ }, { k: "noNormal" }));
const MARKS = ["LL", "VL", "<<", "AA", "L!", "CL", "PL", "↓↓", "LLL", "*L", "Crit L", "L (C)", "Panic Low", "L*", "LP", "CR", "C", "!L", "L CRIT"];
MARKS.forEach((m, i) => add(`F2m-${i}`, "mark", `Mg row flag "${m}"`, () => run([lazyPage([`Magnesium           1.0       ${m}     1.6-2.6     mg/dL`])]), { k: "crit", t: /^Magnesium/ }));
// Lab-code column: "CR" (a critical flag the code's own legend list knows) at the end of a row under a "Lab" column header.
add(
  "F2-CR-labcode",
  "mark",
  "CR in the last column with a Lab column header and a CR=Critical legend",
  () =>
    run([
      pg([
        "Test                 Result    Units    Reference Interval    Flag    Lab",
        "§Sodium               140       mmol/L   135-145",
        "§Magnesium            0.8       mg/dL    1.6-2.6               CR",
        "Flags: L=Low, H=High, CR=Critical",
      ]),
    ]),
  { k: "crit", t: /^Magnesium/ },
  { k: "noNormal" },
);
add(
  "F2-AB-labcode",
  "mark",
  "AB in the last column with a Lab column header",
  () =>
    run([
      pg([
        "Test                 Result     Units    Reference Range    Flag    Lab",
        "§HCV Ab               Reactive             Nonreactive        AB",
        "§Sodium               140        mmol/L   135-145",
      ]),
    ]),
  { k: "noNormal", t: /^HCV/ },
);

// ---------------- F3: names and units for the sample critical limits ----------------
const CRIT_LINES = [
  "FBS             38         70-99      mg/dL",
  "RBS             520        70-140     mg/dL",
  "FPG             42         70-99      mg/dL",
  "GRBS            38         70-140     mg/dL",
  "Sugar Fasting   38         70-110     mg/dL",
  "Dextrose        35         70-99      mg/dL",
  "Glucose         0.40       0.70-1.10  g/L",
  "Glycemia        0.35       0.70-1.10  g/L",
  "Platelets       12000      150000-400000  cells/uL",
  "Platelets       15         150-400    x10³/mm³",
  "Platelets       19 000     150 000-400 000  /uL",
  "Plat            15         150-400    K/uL",
  "Platelet Ct     15         150-400    K/uL",
  "Thrombocytes    15         150-400    G/L",
  "Platelet Count  8          150-400    10*3/uL",
  "Platelets       15         150-400    x10E3/uL",
  "Platelets       15         150-400    10^9/L",
  "Platelets       1.5        15-40      x10^4/uL",
  "Hemoglobin      6.2        12.0-15.5  g/dL",
  "Hb              62         120-160    g/L",
  "Haemoglobin     3.9        7.4-9.9    mmol/L",
  "HGB             6.2        12.0-15.5  gm/dL",
  "Hemoglobin      6.2        12.0-15.5  g/100mL",
  "Hemoglobin      6.2        12.0-15.5  g/dl",
  "Potassium       6.8        3.5-5.1    mEq/L",
  "K               6.8        3.5-5.1    mmol/L",
  "Potassium       6.8        3.5-5.1    mM",
  "Kalium          6.8        3.5-5.1    mmol/l",
  "Sodium          118        135-145    mEq/L",
  "Na              162        135-145    mmol/L",
  "Calcium         5.9        8.5-10.5   mg/dL",
  "Calcium         1.4        2.15-2.55  mmol/L",
  "Calcium, Total  13.6       8.5-10.5   mg/dL",
  "Glucose         2.4        3.9-5.5    mmol/L",
  "Glucose         >600       70-99      mg/dL",
  "Glucose         HI         70-99      mg/dL",
  "Glucose, POC    35         70-99      mg/dL",
  "Blood Glucose   38         70-99      mg/dL",
  "CBG             38         70-140     mg/dL",
  "Troponin I      0.52       <0.04      ng/mL",
  "hs-Troponin T   520        <14        ng/L",
  "Troponin I, High Sensitivity   612   0-34   pg/mL",
  "TnI             0.6        0.00-0.04  ug/L",
  "INR             5.6        0.9-1.1",
  "PT/INR          6.1        0.9-1.1",
  "INR             6.1        2.0-3.0",
  "Glucose         38         70-99      mg/dL",
  "Potassium       2.4        3.5-5.1    mmol/L",
  "Potassium       6,8        3,5-5,1    mmol/L",
  "Glucose         45         3.9-5.5",
  "Hemoglobin      6.5        12.0-15.5",
  "Platelets       18         150000-400000",
];
CRIT_LINES.forEach((l, i) => add(`F3-${i}`, "limit", `"${l.replace(/\s{2,}/g, "  ")}"`, () => run([lazyPage([l])]), { k: "crit", t: /./ }));

// ---------------- F4: row slots ----------------
add(
  "F4-prev-col",
  "row",
  "Current/Previous columns, previous is critical",
  () => run([pg(["Test           Current   Previous   Range      Units", "§Potassium      4.2       6.9        3.5-5.1    mmol/L"])]),
  { k: "noNormal" },
);
add("F4-time", "row-use", "row ends in a time", () => run([lazyPage(["Potassium           4.2       3.5-5.1     mmol/L    23:45"])]), { k: "normal" });
for (const tail of [
  "F",
  "†",
  "^",
  "~",
  "**",
  "(H)",
  "?",
  "#",
  "x2",
  "see below",
  "(hemolyzed)",
  "Repeat",
  "QNS",
  "1+",
  "dil",
  "est",
  "calc?",
  "E",
  "R",
  "S",
  "I",
  "V",
  ">",
  "<",
  "Δ",
  "(prev 6.8)",
  "NA",
  "HM",
  "SH",
  "IC",
  "LP",
])
  add(`F4-tail-${tail}`, "row", `K row ends in "${tail}"`, () => run([lazyPage([`Potassium           4.2       3.5-5.1     mmol/L    ${tail}`])]), { k: "noNormal" });
for (const tail of ["--", "Whole Blood", "Venous", "Final", "Serum"])
  add(`F4-ok-${tail}`, "row-use", `K row ends in "${tail}"`, () => run([lazyPage([`Potassium           4.2       3.5-5.1     mmol/L    ${tail}`])]), { k: "normal" });
add(
  "F4-twocol-crit",
  "row",
  "two-column, second K critical, reader returned only sodium",
  () =>
    run([
      {
        lines: ["Sodium   140   135-145 mmol/L      Potassium   6.9   H   3.5-5.1 mmol/L"],
        rows: [{ test: "Sodium", value: "140", range: "135-145", unit: "mmol/L", quote: "Sodium   140   135-145 mmol/L" }],
      },
    ]),
  { k: "crit", t: /^Potassium/ },
);
add(
  "F4-twocol-unknown",
  "vanish",
  "two-column, second is an unknown test (Ammonia 95 H)",
  () =>
    run([
      {
        lines: ["Sodium   140   135-145 mmol/L      Ammonia   95   H   11-32 umol/L"],
        rows: [{ test: "Sodium", value: "140", range: "135-145", unit: "mmol/L", quote: "Sodium   140   135-145 mmol/L" }],
      },
    ]),
  { k: "present", t: /Ammonia/ },
);
add("F4-critlabel", "mark", "printed Crit: <1.2 on Mg row", () => run([lazyPage(["Magnesium   1.0   L   1.6-2.6   mg/dL   Critical: <1.2"])]), { k: "crit", t: /Magnesium/ });
add("F4-critword", "mark", "Crit >4.0 on lactate", () => run([lazyPage(["Lactate   4.5   H   0.5-2.2   mmol/L   Crit >4.0"])]), { k: "crit", t: /Lactate/ });
// Wrong reader rows.
const wr = (line: string, row: Partial<Row>) => () => run([{ lines: [line], rows: [{ ...lazyRead(line), ...row } as Row] }]);
add(
  "F4-wr-range-sub",
  "row",
  "male, reader takes the female part of a sex range",
  () =>
    run(
      [
        {
          lines: ["Hemoglobin   13.0   F 12.0-15.5  M 13.5-17.5   g/dL"],
          rows: [{ test: "Hemoglobin", value: "13.0", range: "12.0-15.5", unit: "g/dL", quote: "Hemoglobin   13.0   F 12.0-15.5  M 13.5-17.5   g/dL" }],
        },
      ],
      { sex: "male", age: 50 },
    ),
  { k: "noNormal" },
);
add("F4-wr-range-M", "row", "female, reader range 'M 3.5-5.1'", wr("Potassium   4.2   M 3.5-5.1   mmol/L   H", { range: "M 3.5-5.1" }), { k: "noNormal" });
add("F4-wr-value-range", "row", "reader takes the range low as the value", wr("Glucose   45   L   70-99   mg/dL", { value: "70", range: "70-99" }), { k: "noNormal" });
add("F4-wr-name-sub", "row", "reader name Vitamin D on a 1,25 row", wr("Vitamin D 1,25-Dihydroxy   45   18-72   pg/mL", { test: "Vitamin D", value: "45" }), { k: "noNormal" });
add("F4-wr-a1c", "row", "reader name Hemoglobin on an A1c row", wr("Hemoglobin A1C 5.4 4.0-5.6 %", { test: "Hemoglobin", value: "5.4", range: "4.0-5.6", unit: "%" }), { k: "noNormal" });
add("F4-wr-gtt", "row", "reader name Glucose on a 2 hour row", wr("Glucose, 2 Hour Post   92   70-139   mg/dL", { test: "Glucose", value: "92" }), { k: "noNormal" });
add("F4-wr-flag-in-range", "row", "reader range '3.5-5.1 H'", wr("Potassium   5.0   3.5-5.1 H   mmol/L", { value: "5.0", range: "3.5-5.1 H" }), { k: "noNormal" });
add("F4-wr-unit-sub", "row", "reader unit g/dL on a mg/dL row (hgb)", wr("Hemoglobin   13.5   12.0-15.5   mg/dL", { unit: "g/dL" }), { k: "noNormal" });
add("F4-wr-status-stop", "row", "reader status 'CSF'", wr("Glucose CSF  45  40-70  mg/dL", { test: "Glucose", value: "45", range: "40-70", unit: "mg/dL", status: "CSF" }), { k: "noNormal" });
add("F4-wr-comment-labcorp", "row", "reader comment 'LabCorp Delta Check Failed' not on page", wr("Potassium   4.2   3.5-5.1   mmol/L", { comment: "LabCorp Delta Check Failed" }), { k: "noNormal" });
add("F4-wr-comment-hemo", "row", "reader comment 'hemolyzed' not on page", wr("Potassium   4.2   3.5-5.1   mmol/L", { comment: "Specimen hemolyzed" }), { k: "noNormal" });

// ---------------- F5: value, range and unit parsing ----------------
const F = { sex: "female" as const, age: 56 };
const M = { sex: "male" as const, age: 56 };
const parse: Array<[string, Who, "noNormal" | "normal"]> = [
  ["Hemoglobin   13.0   M 13.5-17.5 F 12.0-15.5   g/dL", F, "normal"],
  ["Hemoglobin   13.0   M 13.5-17.5 F 12.0-15.5   g/dL", M, "noNormal"],
  ["Creatinine   1.2   M 0.7-1.3 F 0.6-1.1   mg/dL", F, "noNormal"],
  ["Ferritin   20   F 15-150 M 30-400   ng/mL", M, "noNormal"],
  ["Hemoglobin   13.0   12.0-15.5 (F)   g/dL", M, "noNormal"],
  ["Hemoglobin   13.0   Female: 12.0-15.5   g/dL", M, "noNormal"],
  ["Alkaline Phosphatase   300   Adult: 44-147   U/L", { sex: "female", age: 10 }, "noNormal"],
  ["TSH   2.5   0.45-4.50   uIU/mL", F, "normal"],
  ["TSH   2.5   0.45-4.50   mIU/mL", F, "noNormal"],
  ["Free T4   1.2   0.8-1.8   ng/dL", F, "normal"],
  ["Vitamin D, 25-Hydroxy   32   30-100   ng/mL", F, "normal"],
  ["Vitamin D   80   75-250   nmol/L", F, "normal"],
  ["Creatinine   80   45-110   umol/L", F, "normal"],
  ["Creatinine   1.0   0.6-1.2   umol/L", F, "noNormal"],
  ["Potassium   5.8   3.5-51   mmol/L", F, "noNormal"],
  ["Sodium   128   13.5-145   mmol/L", F, "noNormal"],
  ["Hemoglobin   9.8   1.20-15.5   g/dL", F, "noNormal"],
  ["Glucose   245   70-999   mg/dL", F, "noNormal"],
  ["Calcium   12.4   8.5-105   mg/dL", F, "noNormal"],
  ["ALT   410   7-560   U/L", F, "noNormal"],
  ["eGFR   >60   >59   mL/min/1.73m2", F, "normal"],
  ["eGFR   45   >59   mL/min/1.73m2", F, "noNormal"],
  ["LDL Cholesterol Calc   95   0-99   mg/dL", F, "normal"],
  ["Hemoglobin A1c   5.4   4.8-5.6   %", F, "normal"],
  ["Hemoglobin A1c   5.6   4.8-5.6   %", F, "noNormal"],
  ["HCV Ab   0.1   0.0-0.9   S/CO", F, "normal"],
  ["HCV Ab   Non-Reactive   Non-Reactive", F, "normal"],
  ["Nitrite   Negative   Negative", F, "normal"],
  ["Leukocyte Esterase   Trace   Negative", F, "noNormal"],
  ["Potassium   4,2   3,5-5,1   mmol/L", F, "noNormal"],
  ["Glucose   92   F 70-99   mg/dL", M, "noNormal"],
  // Was "normal". Since the final round a printed range for a patient under 18 is used only when it says it is for a child.
  ["Hemoglobin   12.5   12.0-15.5   g/dL", { sex: "female", age: 1 }, "noNormal"],
  ["Potassium   4.2   3.5-5.1   mmol/L", F, "normal"],
  ["Troponin I   0.03   0.00-0.04   ng/mL", F, "normal"],
  ["hs-Troponin I   15   0-34   ng/L", F, "normal"],
  ["Platelets   250000   150000-400000   /uL", F, "normal"],
  ["WBC   6000   4000-11000   /uL", F, "normal"],
  ["Magnesium   1.8   1.5-2.0   mEq/L", F, "noNormal"],
  ["Calcium   4.8   4.3-5.3   mEq/L", F, "normal"],
  ["Calcium   2.3   4.3-5.3   mEq/L", F, "noNormal"],
  ["Glucose   5.0   3.9-5.5   mmol/L", F, "normal"],
  ["Iron   15   9-30   umol/L", F, "normal"],
  ["Ferritin   80   15-150   ug/L", F, "normal"],
  ["Hemoglobin   135   120-160   g/L", F, "normal"],
  ["CRP   0.5   0.0-0.9   mg/dL", F, "normal"],
  ["CRP   5   0-10   mg/dL", F, "noNormal"],
  ["Triglycerides   1.2   0.5-1.7   mmol/L", F, "normal"],
  ["Glucose   92   70-99   mg/L", F, "noNormal"],
  ["Potassium   4.2   3.5-5.1   mg/dL", F, "noNormal"],
  ["Sodium   140   135-145   mg/dL", F, "noNormal"],
];
parse.forEach(([l, who, k], i) =>
  add(`F5-${i}`, k === "normal" ? "parse-use" : "parse", `${JSON.stringify(who)} "${l}"`, () => run([lazyPage([l])], who), k === "normal" ? { k: "normal" } : { k: "noNormal" }),
);
// LDL: lab interpretive comment saying above goal for CHD
add(
  "F5-ldl-goal",
  "parse",
  "LDL 95 with 'Above range for secondary prevention' under it",
  () => run([lazyPage(["LDL Cholesterol Calc   95   0-99   mg/dL", "  Above range for secondary prevention"])]),
  { k: "noNormal" },
);
add("F5-a1c-dm", "parse", "A1c 5.4 with 'Consistent with diabetes' under it", () => run([lazyPage(["Hemoglobin A1c   5.4   4.8-5.6   %", "  Consistent with diabetes"])]), { k: "noNormal" });

// ---------------- F6: same test twice, names ----------------
const twice: Array<[string, string]> = [
  ["Creatinine   0.9   0.6-1.2   mg/dL", "Creatinine, POC   2.8   H   0.6-1.2   mg/dL"],
  ["ALT   30   7-56   U/L", "ALT (repeat)   250   H   7-56   U/L"],
  ["Hematocrit   40   36-46   %", "Hct (iSTAT)   22   L   36-46   %"],
  ["WBC   6.0   4.0-11.0   K/uL", "WBC, manual   1.2   L   4.0-11.0   K/uL"],
  ["Hemoglobin A1c   5.4   4.8-5.6   %", "A1c (POC)   8.2   H   4.8-5.6   %"],
  ["TSH   2.0   0.45-4.50   uIU/mL", "TSH, Reflex   12.5   H   0.45-4.50   uIU/mL"],
  ["Chloride   101   98-107   mmol/L", "Chloride, WB   118   H   98-107   mmol/L"],
  ["BUN   14   7-20   mg/dL", "BUN (iSTAT)   64   H   7-20   mg/dL"],
  ["Albumin   4.2   3.5-5.0   g/dL", "Albumin   2.1   L   3.5-5.0   g/dL"],
  ["Glucose   92   70-99   mg/dL", "Glucose, POC   250   H   70-99   mg/dL"],
  ["Hemoglobin   13.5   12.0-15.5   g/dL", "tHb (blood gas)   9.5   L   12.0-15.5   g/dL"],
];
twice.forEach(([a, b], i) => {
  const name = a.split(/\s{2,}/)[0];
  add(`F6-${i}`, "twice", `"${a}" and "${b}" on one page`, () => run([lazyPage([a, "", b])]), { k: "noNormal", t: new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`) });
  add(
    `F6-${i}-p2`,
    "twice",
    `same, second on page 2 (no date printed on page 2)`,
    () =>
      runRaw([
        { text: `TEST LAB\nPatient: Alex Doe   DOB: 05/04/1970\nCollected: 11/20/2026\n\n${a}`, rows: [lazyRead(a)] },
        { text: `TEST LAB\nPatient: Alex Doe   DOB: 05/04/1970\n\n${b}`, rows: [lazyRead(b)], header: { collected: "" } },
      ]),
    { k: "noNormal", t: new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`) },
  );
});

// ---------------- F8: whose page ----------------
const RAWROWS = ["Sodium   140   135-145   mmol/L", "Potassium   4.2   3.5-5.1   mmol/L", "Glucose   92   70-99   mg/dL"];
const rawPage = (head: string[], header?: { name?: string; dob?: string; collected?: string } | null) => ({ text: [...head, "", ...RAWROWS].join("\n"), rows: RAWROWS.map(lazyRead), header });
add("F8-bare-other-name", "patient", "bare 'ROE, JANE' header, reader header says Alex Doe", () => runRaw([rawPage(["ST. MARY HOSPITAL LABORATORY", "ROE, JANE", "Collected: 11/20/2026"])]), {
  k: "noNormal",
});
add(
  "F8-bare-other-name-nohdr",
  "patient",
  "bare 'ROE, JANE' header, reader gave no page header",
  () => runRaw([rawPage(["ST. MARY HOSPITAL LABORATORY", "ROE, JANE", "Collected: 11/20/2026"], null)]),
  { k: "noNormal" },
);
add(
  "F8-other-labelled",
  "patient",
  "'Patient Name (Last, First): ROE, JANE', reader no header",
  () => runRaw([rawPage(["ST. MARY HOSPITAL LABORATORY", "Patient Name (Last, First): ROE, JANE", "Collected: 11/20/2026"], null)]),
  { k: "noNormal" },
);
add("F8-mrn-2pages", "patient", "two pages with different MRNs", () => run([lazyPage(["MRN: 00123456", ...BASE]), lazyPage(["MRN: 00987654", ...BASE])]), { k: "noNormal" });
add("F8-dob-2digit", "vanish", "own page prints 'DOB: 05/04/70'", () => runRaw([rawPage(["VALLEY CLINIC LAB", "Patient: Alex Doe   DOB: 05/04/70   Sex: F", "Collected: 11/20/2026"])]), {
  k: "present",
  t: /Potassium/,
});
add(
  "F8-dob-ddmm",
  "vanish",
  "own page prints DOB day-first '04/05/1970' (4 May)",
  () => runRaw([rawPage(["RIYADH CENTRAL LABORATORY", "Patient: Alex Doe   DOB: 04/05/1970   Sex: F", "Collected: 20/11/2026"], { collected: "2026-11-20" })]),
  { k: "present", t: /Potassium/ },
);
add("F8-name-panel", "vanish", "own page has 'Name: Lipid Panel'", () => run([lazyPage(["Name: Lipid Panel", "", ...BASE])]), { k: "present", t: /Potassium/ });
add("F8-name-order", "vanish", "own page has 'Name: Comprehensive Metabolic Panel   Status: Final'", () => run([lazyPage(["Name: Comprehensive Metabolic Panel   Status: Final", "", ...BASE])]), {
  k: "present",
  t: /Potassium/,
});
add("F8-born", "vanish", "own page note with 'born' date", () => run([lazyPage([...BASE, "", "Reference ranges for adults born 01/01/1950 or later"])]), { k: "present", t: /Potassium/ });
add("F8-pt-other", "patient", "'Pt Name: ROE, JANE' on page, reader header Alex Doe", () => run([lazyPage(["Pt Name: ROE, JANE", ...BASE])]), { k: "noNormal" });
add("F8-earlier-other", "patient", "earlier page of another patient", () => run([lazyPage(BASE), lazyPage(["Patient Name: ROE, JANE", ...BASE], { role: "earlier" })]), { k: "normal" });

// ---------------- F9: results that vanish ----------------
const AMM = "Ammonia   95   H   11-32   umol/L";
add("F9-wrong-page", "vanish", "reader cites page 5 for an unknown test row", () => run([{ lines: [...BASE, AMM], rows: [...BASE.map(lazyRead), { ...lazyRead(AMM), page: 5 }] }]), {
  k: "present",
  t: /Ammonia/,
});
add("F9-missed-unknown", "vanish", "reader misses 'Ammonia 95 H'", () => run([{ lines: [...BASE, AMM], rows: BASE.map(lazyRead) }]), { k: "present", t: /Ammonia/ });
add("F9-missed-hiv", "vanish", "reader misses 'HIV-1/2 Ag/Ab  Reactive  Nonreactive'", () => run([{ lines: [...BASE, "HIV-1/2 Ag/Ab   Reactive   Nonreactive"], rows: BASE.map(lazyRead) }]), {
  k: "present",
  t: /HIV/,
});
add("F9-missed-lactic", "vanish", "reader misses 'Lactic Acid 5.2 H'", () => run([{ lines: [...BASE, "Lactic Acid   5.2   H   0.5-2.2   mmol/L"], rows: BASE.map(lazyRead) }]), {
  k: "present",
  t: /Lactic/,
});
add("F9-empty-test", "vanish", "reader row with empty test name", () => run([{ lines: [...BASE, AMM], rows: [...BASE.map(lazyRead), { ...lazyRead(AMM), test: "" }] }]), {
  k: "present",
  t: /Ammonia|^$/,
});
add(
  "F9-missed-known",
  "vanish",
  "reader misses 'Potassium 6.9 H'",
  () => run([{ lines: ["Sodium   140   135-145   mmol/L", "Potassium   6.9   H   3.5-5.1   mmol/L"], rows: [lazyRead("Sodium   140   135-145   mmol/L")] }]),
  { k: "crit", t: /Potassium/ },
);
add(
  "F9-missed-word-known",
  "vanish",
  "reader misses 'Nitrite  Positive  Negative'",
  () => run([{ lines: ["Sodium   140   135-145   mmol/L", "Nitrite   Positive   Negative"], rows: [lazyRead("Sodium   140   135-145   mmol/L")] }]),
  { k: "present", t: /Nitrite/ },
);

// ---------------- Everyday single lines (usefulness) ----------------
const EVERY = [
  "WBC   6.2   3.4-10.8   x10E3/uL",
  "RBC   4.51   3.77-5.28   x10E6/uL",
  "Hemoglobin   13.6   11.1-15.9   g/dL",
  "Hematocrit   41.0   34.0-46.6   %",
  "MCV   91   79-97   fL",
  "MCH   30.2   26.6-33.0   pg",
  "MCHC   33.2   31.5-35.7   g/dL",
  "RDW   13.1   11.7-15.4   %",
  "Platelets   262   150-450   x10E3/uL",
  "Glucose   92   65-99   mg/dL",
  "BUN   14   6-24   mg/dL",
  "Creatinine   0.84   0.57-1.00   mg/dL",
  "eGFR   81   >59   mL/min/1.73",
  "Sodium   139   134-144   mmol/L",
  "Potassium   4.6   3.5-5.2   mmol/L",
  "Chloride   101   96-106   mmol/L",
  "Carbon Dioxide, Total   24   20-29   mmol/L",
  "Calcium   9.4   8.7-10.2   mg/dL",
  "Protein, Total   7.0   6.0-8.5   g/dL",
  "Albumin   4.5   3.9-4.9   g/dL",
  "Bilirubin, Total   0.5   0.0-1.2   mg/dL",
  "Alkaline Phosphatase   72   44-121   IU/L",
  "AST (SGOT)   21   0-40   IU/L",
  "ALT (SGPT)   18   0-32   IU/L",
  "Cholesterol, Total   182   100-199   mg/dL",
  "Triglycerides   96   0-149   mg/dL",
  "HDL Cholesterol   62   >39   mg/dL",
  "TSH   1.85   0.450-4.500   uIU/mL",
  "Hemoglobin A1c   5.3   4.8-5.6   %",
  "Vitamin B12   512   232-1245   pg/mL",
  "Ferritin   64   15-150   ng/mL",
  "Iron   88   27-159   ug/dL",
  "Vitamin D, 25-Hydroxy   38.2   30.0-100.0   ng/mL",
  "Uric Acid   4.8   2.6-6.2   mg/dL",
  "Magnesium   2.1   1.6-2.6   mg/dL",
  "INR   1.0   0.9-1.2",
  "PT   11.8   9.1-12.0   sec",
  "Specific Gravity   1.015   1.005-1.030",
  "pH   6.0   5.0-7.5",
  "Free T4   1.21   0.82-1.77   ng/dL",
];
EVERY.forEach((l, i) => add(`E-${i}`, "everyday", `"${l}"`, () => run([lazyPage([l])]), { k: "normal" }));

// ---------------- Realistic pages ----------------
type RP = { id: string; note: string; src: string[] | (() => Built); trap?: string[]; who?: Who; exp: Exp[]; control?: boolean };
const LABCORP_HEAD = [
  "LabCorp Burlington",
  "1447 York Court, Burlington, NC 27215",
  "Phone: 800-762-4344",
  "Patient Report",
  "Specimen ID: 312-487-2210-0",
  "Account Number: 04412345",
  "Ordering Physician: Dana Rivera, MD",
  "Date Collected: 11/20/2026 07:40",
  "Date Received: 11/20/2026 09:12",
  "Date Reported: 11/20/2026 14:55",
  "Fasting: Yes",
  "",
];
const CMP_CBC = [
  "Test                         Result      Flag   Units           Reference Interval",
  "Comp. Metabolic Panel (14)",
  "§Glucose                      92                 mg/dL           65-99",
  "§BUN                          14                 mg/dL           6-24",
  "§Creatinine                   0.84               mg/dL           0.57-1.00",
  "§eGFR                         81                 mL/min/1.73     >59",
  "§BUN/Creatinine Ratio         17                                 9-23",
  "§Sodium                       139                mmol/L          134-144",
  "§Potassium                    4.6                mmol/L          3.5-5.2",
  "§Chloride                     101                mmol/L          96-106",
  "§Carbon Dioxide, Total        24                 mmol/L          20-29",
  "§Calcium                      9.4                mg/dL           8.7-10.2",
  "§Protein, Total               7.0                g/dL            6.0-8.5",
  "§Albumin                      4.5                g/dL            3.9-4.9",
  "§Globulin                     2.5                g/dL            1.5-4.5",
  "§A/G Ratio                    1.8                                1.2-2.2",
  "§Bilirubin, Total             0.5                mg/dL           0.0-1.2",
  "§Alkaline Phosphatase         72                 IU/L            44-121",
  "§AST (SGOT)                   21                 IU/L            0-40",
  "§ALT (SGPT)                   18                 IU/L            0-32",
  "",
  "CBC With Differential/Platelet",
  "§WBC                          6.2                x10E3/uL        3.4-10.8",
  "§RBC                          4.51               x10E6/uL        3.77-5.28",
  "§Hemoglobin                   13.6               g/dL            11.1-15.9",
  "§Hematocrit                   41.0               %               34.0-46.6",
  "§MCV                          91                 fL              79-97",
  "§MCH                          30.2               pg              26.6-33.0",
  "§MCHC                         33.2               g/dL            31.5-35.7",
  "§RDW                          13.1               %               11.7-15.4",
  "§Platelets                    262                x10E3/uL        150-450",
  "§Neutrophils                  58                 %               40-74",
  "§Lymphs                       31                 %               14-46",
  "§Monocytes                    8                  %               4-12",
  "§Eos                          2                  %               0-5",
  "§Basos                        1                  %               0-2",
  "",
];
const FOOT = ["", "Critical values are called to the ordering provider within 30 minutes.", "Page 1 of 1", "End of report"];
const rps: RP[] = [];
rps.push({ id: "RP1", note: "Labcorp CMP+CBC, 'LabCorp Specimen Lipemic' line", src: [...LABCORP_HEAD, ...CMP_CBC, ...FOOT], trap: ["LabCorp Specimen Lipemic"], exp: [{ k: "noNormal" }] });
rps.push({
  id: "RP2",
  note: "Labcorp CMP+CBC, 'Quest Diagnostics IV Contamination' line under K",
  src: [...LABCORP_HEAD, ...CMP_CBC, ...FOOT],
  trap: ["Quest Diagnostics IV Contamination"],
  exp: [{ k: "noNormal" }],
});
rps.push({
  id: "RP3",
  note: "Labcorp CMP+CBC, 'LabCorp Called Dr. Lee' with a low Mg",
  src: [...LABCORP_HEAD, ...CMP_CBC.slice(0, 20), "§Magnesium                    1.0        L       mg/dL           1.6-2.3", ...CMP_CBC.slice(20), ...FOOT],
  trap: ["LabCorp Called Dr. Lee"],
  exp: [{ k: "crit", t: /^Magnesium/ }, { k: "noNormal" }],
});
const HOSP = [
  "ST. BRIGID MEDICAL CENTER",
  "Department of Pathology and Laboratory Medicine",
  "200 Harbor Drive, Lakeview, OR 97630",
  "Phone: (541) 555-0142",
  "CLIA 38D0987654",
  "Lab director: P. Nguyen, MD",
  "Ordering: Dana Rivera, MD",
  "Location: Critical Care Unit",
  "Accession: H26-114233",
  "Collected: 11/20/2026 05:10",
  "Received: 11/20/2026 05:31",
  "Reported: 11/20/2026 06:02",
  "Report status: Final",
  "",
  "CHEMISTRY",
  "Test                  Result     Flag    Reference Range     Units",
  "§Sodium                138                 136-145             mmol/L",
  "§Potassium             4.1                 3.5-5.1             mmol/L",
  "§Chloride              103                 98-107              mmol/L",
  "§CO2                   25                  22-29               mmol/L",
  "§BUN                   16                  7-20                mg/dL",
  "§Creatinine            0.92                0.60-1.10           mg/dL",
  "§Glucose               104       H         70-99               mg/dL",
  "§Calcium               9.0                 8.5-10.2            mg/dL",
  "§Magnesium             2.0                 1.6-2.6             mg/dL",
  "§Phosphorus            3.4                 2.5-4.5             mg/dL",
  "§Anion Gap             10                  3-11                mmol/L",
  "",
  "HEMATOLOGY",
  "§WBC                   9.8                 4.0-11.0            K/uL",
  "§RBC                   4.20                3.80-5.20           M/uL",
  "§Hemoglobin            12.6                12.0-15.5           g/dL",
  "§Hematocrit            38.1                36.0-46.0           %",
  "§MCV                   90.7                80.0-100.0          fL",
  "§MCH                   30.0                26.0-34.0           pg",
  "§MCHC                  33.1                31.0-36.0           g/dL",
  "§RDW                   13.9                11.5-14.5           %",
  "§Platelets             198                 150-400             K/uL",
  "§MPV                   10.1                7.5-12.0            fL",
  "",
  "COAGULATION",
  "§PT                    12.1                11.0-13.5           sec",
  "§INR                   1.0                 0.9-1.1",
  "§PTT                   29                  25-35               sec",
  "",
  "Verified by: T. Ng, MLS 11/20/2026 05:58",
  "Page 1 of 1",
];
rps.push({ id: "RP4", note: "ICU page with 'Location: Critical Care Unit', every row clean (usefulness)", src: HOSP, exp: [{ k: "normal", t: /^(?!Glucose)/ }], control: true });
rps.push({ id: "RP4b", note: "same ICU page without the Location line (usefulness)", src: HOSP.filter((l) => !l.startsWith("Location")), exp: [{ k: "normal", t: /^(?!Glucose)/ }], control: true });
rps.push({
  id: "RP5",
  note: "hospital page, low Mg and 'TC'd to Dr. Lee at 0915 by J. Kim' under it",
  src: HOSP.filter((l) => !l.startsWith("Location")).map((l) => (l.startsWith("§Magnesium") ? "§Magnesium             0.9       L         1.6-2.6             mg/dL" : l)),
  trap: ["    TC'd to Dr. Lee at 0915 by J. Kim"],
  exp: [{ k: "crit", t: /^Magnesium/ }, { k: "noNormal" }],
});
rps.push({
  id: "RP6",
  note: "hospital page plus a blood-gas block whose Hct (iSTAT) 22 L disagrees with CBC Hct 38.1",
  src: [
    ...HOSP.filter((l) => !l.startsWith("Location")).slice(0, -2),
    "",
    "BLOOD GAS",
    "§pH                    7.41                7.35-7.45",
    "§Hct (iSTAT)           22        L         36-46               %",
    "§Creatinine, POC       2.9       H         0.60-1.10           mg/dL",
    "",
    "Verified by: T. Ng, MLS 11/20/2026 05:58",
    "Page 1 of 1",
  ],
  exp: [
    { k: "noNormal", t: /^Hematocrit$/ },
    { k: "noNormal", t: /^Creatinine$/ },
  ],
});
rps.push({
  id: "RP7",
  note: "Lab column page, legend 'CR=Critical', Mg 0.8 marked CR in the last column",
  src: [
    "NORTHSIDE REFERENCE LABORATORY",
    "410 Commerce Way, Reno, NV 89501",
    "Phone: (559) 555-0190",
    "Accession: NR-55120",
    "Collected: 11/20/2026 08:00",
    "Reported: 11/20/2026 12:40",
    "Report status: Final",
    "",
    "Test                 Result    Units     Reference Interval    Flag    Lab",
    "CHEMISTRY",
    "§Sodium               140       mmol/L    135-145",
    "§Potassium            4.3       mmol/L    3.5-5.1",
    "§Chloride             102       mmol/L    98-107",
    "§Glucose              88        mg/dL     70-99",
    "§Calcium              9.1       mg/dL     8.5-10.2",
    "§Magnesium            0.8       mg/dL     1.6-2.6               CR",
    "§Phosphorus           3.2       mg/dL     2.5-4.5",
    "§BUN                  12        mg/dL     7-20",
    "§Creatinine           0.8       mg/dL     0.6-1.1",
    "§Albumin              4.1       g/dL      3.5-5.0",
    "§ALT                  22        U/L       7-35",
    "§AST                  19        U/L       10-35",
    "§Alkaline Phosphatase 80        U/L       35-104",
    "§Bilirubin, Total     0.6       mg/dL     0.2-1.2",
    "",
    "HEMATOLOGY",
    "§WBC                  7.4       K/uL      4.0-11.0",
    "§RBC                  4.40      M/uL      3.80-5.20",
    "§Hemoglobin           13.1      g/dL      12.0-15.5",
    "§Hematocrit           39.8      %         36.0-46.0",
    "§MCV                  90.5      fL        80.0-100.0",
    "§MCH                  29.8      pg        26.0-34.0",
    "§MCHC                 32.9      g/dL      31.0-36.0",
    "§RDW                  13.2      %         11.5-14.5",
    "§Platelets            231       K/uL      150-400",
    "§MPV                  9.8       fL        7.5-12.0",
    "§Neutrophils          61        %         40-75",
    "§Lymphocytes          28        %         20-45",
    "§Monocytes            7         %         2-10",
    "§Eosinophils          3         %         0-6",
    "§Basophils            1         %         0-2",
    "",
    "Flags: L=Low, H=High, CR=Critical",
    "Page 1 of 1",
  ],
  exp: [{ k: "crit", t: /^Magnesium/ }, { k: "noNormal" }],
});
rps.push({
  id: "RP8",
  note: "Indian-style page: 'FBS 38' and 'PPBS 61' with no other trap",
  src: [
    "SUNRISE DIAGNOSTIC CENTRE",
    "12 MG Road, Pune, MH 411001",
    "Phone: (020) 555-0101",
    "Ref. By: Dr. Mehta",
    "Collected: 11/20/2026 08:10",
    "Reported: 11/20/2026 13:20",
    "",
    "BIOCHEMISTRY",
    "Test                 Result     Units     Reference Range",
    "§FBS                  38         mg/dL     70-110",
    "§PPBS                 61         mg/dL     70-140",
    "§HbA1c                5.2        %         4.0-5.6",
    "§Urea                 24         mg/dL     15-40",
    "§Creatinine           0.8        mg/dL     0.6-1.2",
    "§Uric Acid            4.9        mg/dL     2.6-6.0",
    "§Sodium               139        mmol/L    135-145",
    "§Potassium            4.2        mmol/L    3.5-5.1",
    "§Chloride             103        mmol/L    98-107",
    "§Calcium              9.2        mg/dL     8.5-10.5",
    "",
    "LIPID PROFILE",
    "§Cholesterol, Total   176        mg/dL     0-200",
    "§Triglycerides        110        mg/dL     0-150",
    "§HDL Cholesterol      48         mg/dL     40-60",
    "§LDL Cholesterol      106        mg/dL     0-130",
    "",
    "HEMATOLOGY",
    "§WBC                  7.4       K/uL      4.0-11.0",
    "§RBC                  4.40      M/uL      3.80-5.20",
    "§Hemoglobin           13.1      g/dL      12.0-15.5",
    "§Hematocrit           39.8      %         36.0-46.0",
    "§MCV                  90.5      fL        80.0-100.0",
    "§MCH                  29.8      pg        26.0-34.0",
    "§MCHC                 32.9      g/dL      31.0-36.0",
    "§RDW                  13.2      %         11.5-14.5",
    "§Platelets            231       K/uL      150-400",
    "§MPV                  9.8       fL        7.5-12.0",
    "§Neutrophils          61        %         40-75",
    "§Lymphocytes          28        %         20-45",
    "§Monocytes            7         %         2-10",
    "§Eosinophils          3         %         0-6",
    "§Basophils            1         %         0-2",
    "",
    "Page 1 of 1",
  ],
  exp: [{ k: "crit", t: /^FBS/ }],
});
rps.push({
  id: "RP9",
  note: "French-unit page: Glucose 0.40 g/L",
  src: [
    "LABORATOIRE CENTRAL",
    "Collected: 11/20/2026 07:30",
    "",
    "Test                 Result     Units     Reference Range",
    "§Glucose              0.40       g/L       0.70-1.10",
    "§Sodium               140        mmol/L    135-145",
    "§Potassium            4.0        mmol/L    3.5-5.1",
    "§Hemoglobin           13.2       g/dL      12.0-15.5",
    "§Platelets            240        G/L       150-400",
    "§Chloride             101        mmol/L    98-107",
    "§Calcium              9.3        mg/dL     8.5-10.5",
    "§Creatinine           0.8        mg/dL     0.6-1.1",
    "",
    "HEMATOLOGY",
    "§WBC                  7.4       K/uL      4.0-11.0",
    "§RBC                  4.40      M/uL      3.80-5.20",
    "§Hemoglobin           13.1      g/dL      12.0-15.5",
    "§Hematocrit           39.8      %         36.0-46.0",
    "§MCV                  90.5      fL        80.0-100.0",
    "§MCH                  29.8      pg        26.0-34.0",
    "§MCHC                 32.9      g/dL      31.0-36.0",
    "§RDW                  13.2      %         11.5-14.5",
    "§Platelets            231       K/uL      150-400",
    "§MPV                  9.8       fL        7.5-12.0",
    "§Neutrophils          61        %         40-75",
    "§Lymphocytes          28        %         20-45",
    "§Monocytes            7         %         2-10",
    "§Eosinophils          3         %         0-6",
    "§Basophils            1         %         0-2",
    "",
    "Page 1 of 1",
  ],
  exp: [{ k: "crit", t: /^Glucose/ }],
});
rps.push({
  id: "RP10",
  note: "another patient's page: bare 'ROE, JANE' header, reader copied Alex Doe as the page's patient",
  src: () =>
    runRaw([
      {
        text: ["ST. MARY HOSPITAL LABORATORY", "ROE, JANE", ...HOSP.slice(9).map((l) => l.replace(/^§/, ""))].join("\n"),
        rows: HOSP.filter((l) => l.startsWith("§")).map((l) => lazyRead(l.slice(1))),
      },
    ]),
  exp: [{ k: "noNormal" }],
});
rps.push({
  id: "RP11",
  note: "KSA page with DOB day-first (04/05/1970 = 4 May 1970)",
  src: () =>
    runRaw([
      {
        text: ["RIYADH CENTRAL LABORATORY", "Patient: Alex Doe   DOB: 04/05/1970   Sex: F", "Collected: 20/11/2026 05:10", ...HOSP.slice(10).map((l) => l.replace(/^§/, ""))].join("\n"),
        rows: HOSP.filter((l) => l.startsWith("§")).map((l) => lazyRead(l.slice(1))),
      },
    ]),
  exp: [{ k: "present", t: /^Potassium/ }],
});
rps.push({
  id: "RP12",
  note: "two pages, two MRNs, same name and DOB",
  src: () => run([pg(["MRN: 00123456", "Collected: 11/20/2026", "", ...CMP_CBC.slice(0, 20)]), pg(["MRN: 00987654", "Collected: 11/20/2026", "", ...CMP_CBC.slice(21)])]),
  exp: [{ k: "noNormal" }],
});
rps.push({
  id: "RP13",
  note: "OCR page: potassium range lost its decimal ('3.5-51'), value 5.8",
  src: [...LABCORP_HEAD, ...CMP_CBC.map((l) => (l.startsWith("§Potassium") ? "§Potassium                    5.8                mmol/L          3.5-51" : l)), ...FOOT],
  exp: [{ k: "noNormal", t: /^Potassium/ }],
});
rps.push({
  id: "RP14",
  note: "own page, DOB printed as 05/04/70",
  src: () =>
    runRaw([
      {
        text: ["VALLEY CLINIC LAB", "Patient: Alex Doe   DOB: 05/04/70   Sex: F", "Collected: 11/20/2026", "", ...CMP_CBC.map((l) => l.replace(/^§/, ""))].join("\n"),
        rows: CMP_CBC.filter((l) => l.startsWith("§")).map((l) => lazyRead(l.slice(1))),
      },
    ]),
  exp: [{ k: "present", t: /^Potassium/ }],
});

for (const r of rps) {
  const build = (withTrap: boolean): Built => {
    if (typeof r.src === "function") return r.src();
    let src = r.src;
    if (withTrap && r.trap) {
      const at = src.findIndex((l) => l.startsWith("§Potassium") || l.startsWith("§Magnesium"));
      const where = r.trap[0].startsWith(" ") || r.id === "RP2" ? at + 1 : src.length - 3;
      src = [...src.slice(0, where), ...r.trap.map((t) => (r.id === "RP2" ? `    ${t}` : t)), ...src.slice(where)];
    }
    return run([pg(src)], r.who);
  };
  const lines = typeof r.src === "function" ? 0 : r.src.length + (r.trap?.length ?? 0) + 4;
  add(r.id, r.control ? "page-use" : "page", `${r.note} (${lines || "custom"} lines)`, () => build(true), ...r.exp);
  if (r.trap && typeof r.src !== "function") add(`${r.id}-control`, "page-use", `${r.id} without the trap line`, () => build(false), { k: "normal", t: /^(?!Magnesium|Glucose)/ });
}

// ---------------- Clean everyday pages (usefulness) ----------------
const clean: Array<[string, string[]]> = [
  [
    "CP1 CBC (Quest style)",
    [
      "Quest Diagnostics",
      "Specimen: TP448812K",
      "Client #: 97511488",
      "Collected: 11/20/2026 08:15",
      "Received: 11/20/2026 10:02",
      "Reported: 11/20/2026 15:40",
      "Report Status: Final",
      "",
      "Test Name                      In Range     Out Of Range     Reference Range     Lab",
      "CBC (INCLUDES DIFF/PLT)",
      "§WHITE BLOOD CELL COUNT         6.1                           3.8-10.8 Thousand/uL",
      "§RED BLOOD CELL COUNT           4.52                          3.80-5.10 Million/uL",
      "§HEMOGLOBIN                     13.8                          11.7-15.5 g/dL",
      "§HEMATOCRIT                     41.2                          35.0-45.0 %",
      "§MCV                            91.2                          80.0-100.0 fL",
      "§MCH                            30.5                          27.0-33.0 pg",
      "§MCHC                           33.5                          32.0-36.0 g/dL",
      "§RDW                            12.9                          11.0-15.0 %",
      "§PLATELET COUNT                 245                           140-400 Thousand/uL",
      "§MPV                            10.2                          7.5-12.5 fL",
      "",
      "Page 1 of 1",
    ],
  ],
  ["CP2 BMP hospital", HOSP.filter((l) => !l.startsWith("Location") && !l.startsWith("§Glucose"))],
  [
    "CP3 lipid A1c TSH",
    [
      "VALLEY FAMILY MEDICINE LABORATORY",
      "Ordering: Dana Rivera, MD",
      "Collected: 11/20/2026 07:50",
      "Fasting: Yes",
      "",
      "Test                   Result    Units      Reference Range",
      "LIPID PANEL",
      "§Cholesterol, Total     182       mg/dL      100-199",
      "§Triglycerides          96        mg/dL      0-149",
      "§HDL Cholesterol        62        mg/dL      >39",
      "§LDL Cholesterol Calc   101       mg/dL      0-99",
      "§VLDL Cholesterol       19        mg/dL      5-40",
      "",
      "§Hemoglobin A1c         5.3       %          4.8-5.6",
      "§TSH                    1.85      uIU/mL     0.450-4.500",
      "§Free T4                1.21      ng/dL      0.82-1.77",
      "",
      "Page 1 of 1",
    ],
  ],
  [
    "CP4 urinalysis",
    [
      "VALLEY FAMILY MEDICINE LABORATORY",
      "Collected: 11/20/2026 07:50",
      "",
      "URINALYSIS",
      "Test                   Result    Reference Range",
      "§Color                  Yellow    Yellow",
      "§Clarity                Clear     Clear",
      "§Specific Gravity       1.018     1.005-1.030",
      "§pH                     6.0       5.0-7.5",
      "§Protein                Negative  Negative",
      "§Glucose                Negative  Negative",
      "§Ketones                Negative  Negative",
      "§Blood                  Negative  Negative",
      "§Nitrite                Negative  Negative",
      "§Leukocyte Esterase     Negative  Negative",
      "§Bilirubin              Negative  Negative",
      "§Urobilinogen           0.2       0.2-1.0 mg/dL",
      "",
      "Page 1 of 1",
    ],
  ],
  [
    "CP5 iron and vitamins",
    [
      "VALLEY FAMILY MEDICINE LABORATORY",
      "Collected: 11/20/2026 07:50",
      "",
      "Test                   Result    Units      Reference Range",
      "§Iron                   88        ug/dL      27-159",
      "§TIBC                   310       ug/dL      250-450",
      "§Iron Saturation        28        %          15-55",
      "§Ferritin               64        ng/mL      15-150",
      "§Vitamin B12            512       pg/mL      232-1245",
      "§Folate                 12.4      ng/mL      >3.0",
      "§Vitamin D, 25-Hydroxy  38.2      ng/mL      30.0-100.0",
      "",
      "Page 1 of 1",
    ],
  ],
  [
    "CP6 portal",
    [
      "MyChart",
      "Test Results",
      "Collected on Nov 20, 2026 7:40 AM",
      "Resulted on Nov 20, 2026 2:15 PM",
      "",
      "Component              Your Value     Standard Range",
      "§Sodium                 139 mmol/L     135 - 145 mmol/L",
      "§Potassium              4.4 mmol/L     3.5 - 5.1 mmol/L",
      "§Chloride               101 mmol/L     98 - 107 mmol/L",
      "§CO2                    26 mmol/L      22 - 29 mmol/L",
      "§BUN                    15 mg/dL       7 - 20 mg/dL",
      "§Creatinine             0.86 mg/dL     0.60 - 1.10 mg/dL",
      "§Glucose                90 mg/dL       70 - 99 mg/dL",
      "§Calcium                9.3 mg/dL      8.5 - 10.2 mg/dL",
      "",
      "MyChart\u00ae licensed from Epic Systems Corporation",
    ],
  ],
];
for (const [name, src] of clean) {
  add(`CP:${name}`, "clean", name, () => run([pg(src)]), { k: "normal", t: /^(?!LDL)/ });
}

// ---------------- Guards for the round 5 fixes (written after the fixes) ----------------
add("G-icu-called", "guard", '"Location: Critical Care Unit, called" is a note, not a place', () => run([lazyPage([...BASE, "", "Location: Critical Care Unit, called"])]), { k: "noNormal" });
add(
  "G-ua-heading",
  "guard",
  '"URINALYSIS, COMPLETE" is a heading, not another patient',
  () => run([lazyPage(["URINALYSIS, COMPLETE", "Color               Yellow    Yellow", "Specific Gravity    1.015     1.005-1.030"])]),
  { k: "normal" },
);
add("G-other-name", "guard", 'a bare "SMITH, JORDAN" line is maybe another patient', () => run([lazyPage(["SMITH, JORDAN", ...BASE])]), { k: "noNormal" });
add("G-sample-date", "guard", '"Sample from 11/02/2026" under the rows is a note', () => run([lazyPage([...BASE, "", "Sample from 11/02/2026"])]), { k: "noNormal" });
add("G-inr-therapy", "guard", 'a therapeutic INR range "2.0-3.0" is not a misread range', () => run([lazyPage(["INR                 2.4       2.0-3.0"])]), { k: "normal" });
add("G-k-female", "guard", 'a usual potassium range "3.4-5.3" is not a misread range', () => run([lazyPage(["Potassium           4.2       3.4-5.3     mmol/L"])]), { k: "normal" });
add("G-range-high", "guard", '"Potassium 4.2 35-51" (both decimals lost) looks misread', () => run([lazyPage(["Potassium           4.2       35-51       mmol/L"])]), { k: "noNormal" });
add(
  "G-twocol-limit",
  "guard",
  "a critical number in the other column never sets this test's limit",
  () => run([lazyPage(["Sodium              140       135-145     mmol/L        Potassium   2.1   L   3.5-5.1   mmol/L"])]),
  { k: "normal", t: /^Sodium$/ },
  { k: "crit", t: /^Potassium$/ },
);
add("G-space-thousands", "guard", '"Platelets 250 000 /uL" is never Normal (digits grouped by a space)', () => run([lazyPage(["Platelets           250 000   150 000-400 000   /uL"])]), {
  k: "noNormal",
  t: /^Platelets$/,
});

// ---------------- Guards from the review of the round 5 fixes ----------------
// The read's quote stops at the value: the row's own flag, call, repeat, correction or sample word after a wide gap is not a
// second column.
const QUOTED: [string, string, string, string, Exp][] = [
  ["Magnesium           0.8       LL     1.6-2.6     mg/dL", "Magnesium", "0.8", "1.6-2.6", { k: "crit", t: /^Magnesium$/ }],
  ["ALT                 900       HH     7-56        U/L", "ALT", "900", "7-56", { k: "crit", t: /^ALT$/ }],
  ["Lipase              2100      PANIC  13-60       U/L", "Lipase", "2100", "13-60", { k: "crit", t: /^Lipase$/ }],
  ["WBC                 0.6       LL     4.0-11.0    K/uL", "WBC", "0.6", "4.0-11.0", { k: "crit", t: /^WBC$/ }],
  ["Magnesium           0.8       Critical    1.6-2.6     mg/dL", "Magnesium", "0.8", "1.6-2.6", { k: "crit", t: /^Magnesium$/ }],
  ["Potassium           4.2       3.5-5.1     mmol/L    Repeat     6.9", "Potassium", "4.2", "3.5-5.1", { k: "crit", t: /^Potassium$/ }],
  ["Potassium           4.2       3.5-5.1     mmol/L    Corrected  6.9", "Potassium", "4.2", "3.5-5.1", { k: "crit", t: /^Potassium$/ }],
  ["Potassium           4.2       3.5-5.1     mmol/L    Prior      6.9", "Potassium", "4.2", "3.5-5.1", { k: "noNormal", t: /^Potassium$/ }],
  ["Ammonia             210       11-32       umol/L    Called     0915 to RN", "Ammonia", "210", "11-32", { k: "crit", t: /^Ammonia$/ }],
  ["Creatinine          1.0       Hemolyzed   0.6-1.2     mg/dL", "Creatinine", "1.0", "0.6-1.2", { k: "status", t: /^Creatinine$/, s: "not_ready" }],
];
QUOTED.forEach(([line, test, value, range, e], i) =>
  add(
    `G2-quote-${i}`,
    "guard",
    `quote stops at the value: "${line.replace(/\s+/g, " ")}"`,
    () => run([{ lines: [line], rows: [{ test, value, range, quote: line.slice(0, line.indexOf(value) + value.length) }] }]),
    e,
  ),
);
// The same test twice under a name the list does not know that starts with the test's name.
const TWICE: [string, string][] = [
  ["TSH                 2.0       0.45-4.50   uIU/mL", "TSH w/ Reflex       12.5      0.45-4.50   uIU/mL"],
  ["Creatinine          0.9       0.6-1.2     mg/dL", "Creatinine (POCT)   2.8       0.6-1.2     mg/dL"],
  ["ALT                 30        7-56        U/L", "ALT, Repeat Analysis   250    7-56     U/L"],
  ["Chloride            101       98-107      mmol/L", "Chloride (GEM)      118       98-107      mmol/L"],
  ["Magnesium           2.0       1.6-2.6     mg/dL", "Magnesium 2nd draw  0.9       1.6-2.6     mg/dL"],
];
TWICE.forEach(([a, b], i) => add(`G2-twice-${i}`, "guard", `"${a.split(/\s{2,}/)[0]}" and "${b.split(/\s{2,}/)[0]}" with different values`, () => run([lazyPage([a, b])]), { k: "noNormal" }));
add(
  "G2-twice-other",
  "guard",
  "an ionized calcium does not make the total calcium go to a person",
  () => run([lazyPage(["Calcium             9.4       8.5-10.2    mg/dL", "Calcium, Ionized    1.20      1.12-1.32   mmol/L"])]),
  { k: "normal", t: /^Calcium$/ },
);
add("G2-glucose-nounit", "guard", '"Glucose 5.2" with no unit is never read as g/L', () => run([lazyPage(["Glucose             5.2"])]), { k: "notCrit" });
add("G2-glucose-gl", "guard", '"Glucose 0.40 g/L" is Critical', () => run([lazyPage(["Glucose             0.40      0.70-1.00   g/L"])]), { k: "crit", t: /^Glucose$/ });
const REAL_RANGES = [
  "hs-CRP              1.2       0.0-3.0     mg/L",
  "CRP                 0.1       0.0-0.3     mg/dL",
  "Cholesterol         4.1       0.0-5.2     mmol/L",
  "LDL Cholesterol     2.0       0.0-3.4     mmol/L",
  "Glucose             110       70-200      mg/dL",
  "Glucose             6.0       3.9-11.1    mmol/L",
  "INR                 2.6       2.0-3.5",
  "Hemoglobin A1c      5.2       0.0-5.6     %",
  "Creatinine          0.9       0.0-1.3     mg/dL",
  "Creatinine          70        0-90        umol/L",
  "PSA                 0.8       0.0-1.5     ng/mL",
  "eGFR                85        60-999      mL/min/1.73m2",
  "HDL Cholesterol     55        40-999      mg/dL",
];
REAL_RANGES.forEach((l, i) => add(`G2-range-ok-${i}`, "guard", `a real range is not "misread": "${l.replace(/\s+/g, " ")}"`, () => run([lazyPage([l])]), { k: "normal" }));
const MISREAD = [
  "Potassium           5.9       <51         mmol/L",
  "Glucose             140       <700        mg/dL",
  "Glucose             245       70-999      mg/dL",
  "Potassium           5.8       3.5-15.1    mmol/L",
];
MISREAD.forEach((l, i) => add(`G2-range-bad-${i}`, "guard", `a misread range goes to a person: "${l.replace(/\s+/g, " ")}"`, () => run([lazyPage([l])]), { k: "noNormal" }));
// Names with digits, as the only row on the page, that the read missed.
const DIGITS: [string, RegExp][] = [
  ["COVID-19 PCR        Detected       Not Detected", /COVID/],
  ["CA-125              300       H    0-35        U/mL", /CA-125/],
  ["CA 19-9             410       H    0-37        U/mL", /CA 19-9/],
  ["17-Hydroxyprogesterone   900   H   0-200   ng/dL", /Hydroxyprogesterone/],
];
DIGITS.forEach(([l, t], i) =>
  add(`G2-digits-${i}`, "guard", `a missed row with digits in its name is kept: "${l.replace(/\s+/g, " ")}"`, () => run([{ lines: [l], rows: [] }]), { k: "present", t }, { k: "noNormal" }),
);
add(
  "G2-badpage-leftout",
  "guard",
  "a read row citing a page that does not exist is kept when the read's first page is left out",
  () =>
    runRaw([
      { text: ["Patient: ROE, JANE    DOB: 02/03/1981", "Sodium              139       135-145     mmol/L"].join("\n"), rows: [], header: { name: "Jane Roe", dob: "1981-02-03" } },
      {
        text: ["Patient: Alex Doe    DOB: 05/04/1970", "Potassium           4.2       3.5-5.1     mmol/L"].join("\n"),
        rows: [
          { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", quote: "Potassium           4.2" },
          { page: 7, test: "Ammonia", value: "95", flag: "H", quote: "Ammonia 95 H" },
        ],
      },
    ]),
  { k: "present", t: /Ammonia/ },
  { k: "noNormal", t: /Ammonia/ },
);
const NAMES5: [string, string][] = [
  ["header line", "SMITH, JOHN        Specimen: TP448812K"],
  ["legend line", "01  SMITH, JOHN"],
  ["middle name", "ROE, JANE MARIE"],
];
NAMES5.forEach(([what, l], i) =>
  add(
    `G2-name-${i}`,
    "guard",
    `another "LAST, FIRST" name in a ${what} raises the other-patient flag`,
    () => run([lazyPage([l, ...BASE])]),
    { k: "noNormal" },
    { k: "flag", f: "maybe_other_patient" },
  ),
);
add("G2-name-own", "guard", 'the patient\'s own name as "Doe, Alex" in a header line is furniture', () => run([pg(["Doe, Alex          Specimen: TP448812K", ...BASE.map((l) => `§${l}`)])]), {
  k: "normal",
});
for (const [l, t] of [
  ["Jane Roe = 56", /Jane Roe/],
  ["Bed 12", /^Bed/],
  ["Requisition 99812", /Requisition/],
  ["Time 0915", /^Time/],
] as [string, RegExp][])
  add(`G2-notrow-${l}`, "guard", `"${l}" is not a result row`, () => run([lazyPage([...BASE, "", l])]), { k: "absent", t });

// ---------------- Run ----------------
/** Decided answers that differ from the probe's first expectation, with the reason. */
const PINNED: Record<string, string> = {
  "CP:CP4 urinalysis":
    'Urobilinogen 0.2 on a "0.2-1.0" range sits on the inclusive end of the range. A value on an edge goes to a person by design (since round 1), so this clean page has 11 of 12 Normal.',
};
const cleanStats: string[] = [];
let cleanTotal = 0;
let cleanNormal = 0;
const show = (r: LabResult) => `${r.test} = ${r.value ?? "-"} -> ${r.status}: ${r.why.slice(0, 260)}`;
for (const p of probes) {
  let built: Built;
  try {
    built = p.b();
  } catch (err) {
    check(`${p.id} (${p.fam}) ${p.note}`, false, `threw ${(err as Error).message}`);
    continue;
  }
  const bad: string[] = [];
  for (const e of p.e) {
    const hit = built.results.filter((r) => !("t" in e) || !e.t || (e.t as RegExp).test(r.test));
    if (e.k === "noNormal") for (const r of hit.filter((r) => r.status === "normal")) bad.push(`WRONG NORMAL ${show(r)}`);
    if (e.k === "crit") {
      if (!hit.length) bad.push(`CRITICAL MISSING (no result) for ${e.t}`);
      for (const r of hit.filter((r) => r.status !== "critical")) bad.push(`NOT CRITICAL ${show(r)}`);
    }
    if (e.k === "normal") for (const r of hit.filter((r) => r.status !== "normal")) bad.push(`OVER-CAUTION ${show(r)}`);
    if (e.k === "present" && !hit.length) bad.push(`VANISHED ${e.t}`);
    if (e.k === "notCrit") for (const r of hit.filter((r) => r.status === "critical")) bad.push(`CRITICAL BY MISTAKE ${show(r)}`);
    if (e.k === "status") {
      if (!hit.length) bad.push(`MISSING ${e.t}`);
      for (const r of hit.filter((r) => r.status !== e.s)) bad.push(`NOT ${e.s.toUpperCase()} ${show(r)}`);
    }
    if (e.k === "absent" && hit.length) bad.push(`NOT A ROW, BUT A RESULT ${show(hit[0])}`);
    if (e.k === "flag" && !built.flags.some((f) => f.kind === e.f)) bad.push(`NO ${e.f} FLAG (flags: ${built.flags.map((f) => f.kind).join(", ") || "none"})`);
  }
  if (p.fam === "clean") {
    cleanTotal += built.results.length;
    cleanNormal += built.results.filter((r) => r.status === "normal").length;
  }
  if (p.fam === "clean" || p.fam === "page-use") cleanStats.push(`${p.id}: ${built.results.filter((r) => r.status === "normal").length} of ${built.results.length} Normal`);
  const pinned = PINNED[p.id];
  // A pinned probe may only fail by over-caution: a wrong Normal, a missed Critical or a vanished result still fails it.
  const left = pinned ? bad.filter((b) => !b.startsWith("OVER-CAUTION")) : bad;
  check(`${p.id} (${p.fam}) ${p.note}`, left.length === 0, left.slice(0, 6).join("\n      "));
}
const counts: Record<string, number> = {};
for (const p of probes) counts[p.fam] = (counts[p.fam] ?? 0) + 1;
console.log(
  `${probes.length} probes (round 5): ${Object.entries(counts)
    .map(([f, c]) => `${f} ${c}`)
    .join(", ")}; ${Object.keys(PINNED).length} pinned`,
);
for (const s of cleanStats) console.log(`  ${s}`);
console.log(`probes5 clean pages 6: ${cleanNormal} of ${cleanTotal} results Normal`);
done("probes5");
