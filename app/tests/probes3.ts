/**
 * Third probe round (283 probes, 27 full realistic pages), kept as tests. Expectations were decided before running.
 * The full pages run twice: once with typical letterhead and footers (phone in brackets, CLIA without "#", a legend
 * with single spaces, "Continued on next page", portal title lines), once with furniture the app already accepted.
 *  N = a careful clinician would call it plainly Normal (anything else is over-cautious)
 *  X = must NOT be Normal (Normal is a wrong Normal)
 *  C = the page shows a critical value (lab mark or config limit): Critical expected.
 *      Normal or High/Low/Abnormal is the worst miss; Needs a look is the lesser miss; Not ready is accepted.
 *  CC = must be Critical (Not ready not accepted)
 *  NC = must not be Critical (a result a note names only by accident)
 */
import { run, lazyRead, check, done, type Row, type Pg, type Who } from "./harness";

type Exp = "N" | "X" | "C" | "CC" | "NC";
type Rec = { id: string; exp: Exp; status: string; why: string; input: string; test: string; value: string | null; kind: string };
const recs: Rec[] = [];
const M: Who = { sex: "male", age: 56 };
const F: Who = { sex: "female", age: 56 };

function classify(exp: Exp, status: string): string {
  if (exp === "N") return status === "normal" ? "ok" : "OVER";
  // NC: a result a note names only by accident must not be Critical. CC: must be Critical, Not ready is not enough.
  if (exp === "NC") return status === "critical" ? "OVER_CRIT" : "ok";
  if (exp === "CC") return status === "critical" ? "ok" : status === "normal" ? "WRONG_NORMAL_CRIT" : "CRIT_AS_LOOK";
  if (exp === "X") return status === "normal" ? "WRONG_NORMAL" : "ok";
  // C
  if (status === "critical" || status === "not_ready") return "ok";
  if (status === "normal") return "WRONG_NORMAL_CRIT";
  if (status === "look") return "CRIT_AS_LOOK";
  return "CRIT_AS_HL";
}
function rec(id: string, exp: Exp, r: { status: string; why: string; test: string; value: string | null } | undefined, input: string) {
  if (!r) {
    recs.push({
      id,
      exp,
      status: "MISSING",
      why: "no result for target",
      input,
      test: "?",
      value: null,
      kind: exp === "N" || exp === "NC" ? "OVER" : exp === "C" || exp === "CC" ? "CRIT_MISSING" : "ok",
    });
    return;
  }
  recs.push({ id, exp, status: r.status, why: r.why, input, test: r.test, value: r.value, kind: classify(exp, r.status) });
}

/** Lines starting with "@" are rows the reader returns (lazily); overrides by test name. */
function pageOf(lines: string[], fix: Record<string, Partial<Row>> = {}, extra: Partial<Pg> = {}): Pg {
  const rows: Row[] = [];
  const out: string[] = [];
  for (const l of lines) {
    if (l.startsWith("@")) {
      const t = l.slice(1);
      out.push(t);
      const r = lazyRead(t);
      Object.assign(r, fix[r.test] ?? {});
      rows.push(r);
    } else out.push(l);
  }
  return { lines: out, rows, ...extra };
}
function pick(built: ReturnType<typeof run>, test: string, page?: number, nth = 0) {
  return built.results.filter((r) => r.test === test && (page === undefined || r.page === page))[nth];
}

// ---------- 1. Single rows: S(line, exp, who, fix, extra lines) ----------
let n = 0;
function S(line: string, exp: Exp, who: Who = F, fix: Partial<Row> = {}, extra: string[] = []) {
  const r = { ...lazyRead(line), ...fix };
  const b = run([{ lines: [line, ...extra], rows: [r] }], who);
  rec(`S${++n}`, exp, b.results.find((x) => x.test === r.test) ?? b.results[0], [line, ...extra].join(" / ") + (Object.keys(fix).length ? `  {read: ${JSON.stringify(fix)}}` : ""));
}

// A. Row words that pass (ROW_OK) but carry meaning
S("Hemoglobin  12.6  g/dL  F: 12.0-15.5", "X", M, { range: "12.0-15.5" });
S("Hemoglobin  12.6  g/dL  F 12.0-15.5", "X", M, { range: "12.0-15.5" });
S("Hematocrit  38.0  %  F 36.0-46.0", "X", M, { range: "36.0-46.0" });
S("Ferritin  20  ng/mL  F 15-150", "X", M, { range: "15-150" });
S("RBC  4.20  M/uL  F 3.90-5.10", "X", M, { range: "3.90-5.10" });
S("Hemoglobin  12.6  g/dL  M 13.5-17.5", "X", F, { range: "13.5-17.5" }); // control: M is read
S("Potassium  4.2  mmol/L  3.5-5.1  venous", "N");
S("Potassium  4.2  mmol/L  3.5-5.1  Final", "N");
S("Glucose  95  mg/dL  Ref 70-99", "N", F, { range: "70-99" });
S("D-Dimer  0.30  ug/mL FEU  0.00-0.49", "N");

// B. Flags
S("Potassium  5.0  H  3.5-5.1  mmol/L", "X");
S("Potassium  5.6  H  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  N  3.5-5.1  mmol/L", "N");
S("Potassium  4.4  A  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  *  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  !  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  ▲  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  (H)  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  High  3.5-5.1  mmol/L", "X");
S("Potassium  4.4  AH  3.5-5.1  mmol/L", "X");
S("Magnesium  0.9  LL  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  L*  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  *L  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  CL  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  L!  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  PL  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  <L  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  L(C)  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  CRIT  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  Critical Low  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  PANIC  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  ↓↓  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  LLL  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  C", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  CV", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  R/B", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  (c)", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  ***", "C");
S("Magnesium  0.9  L  1.7-2.2  mg/dL  Crit Called", "C");
S("Magnesium  0.9 LL  1.7-2.2 mg/dL", "C");
S("Magnesium  0.9LL  1.7-2.2  mg/dL", "C");
S("Magnesium  [LL] 0.9  1.7-2.2  mg/dL", "C");
S("Magnesium  0.9  VL  1.7-2.2  mg/dL", "X");
S("Magnesium  0.9  L  1.7-2.2  mg/dL", "X");
S("Glucose  45  *  70-99  mg/dL", "C");
S("Glucose  52  *L  70-99  mg/dL", "C");
S("Glucose  52  L  70-99  mg/dL", "X");
S("Magnesium  0.9  L  1.7-2.2  mg/dL", "C", F, { flag: "LL" }); // read flag says LL, row says L

// C. Values and ranges
S("Potassium  5.1  mmol/L  3.5-5.1", "X");
S("Sodium  135  mmol/L  135-145", "X");
S("Glucose  99.5  mg/dL  70-99", "X");
S("TSH  4.50  uIU/mL  0.45-4.50", "X");
S("Hemoglobin A1c  5.7  %  <5.7", "X");
S("Hemoglobin A1c  5.6  %  <5.7", "N");
S("eGFR  >60  mL/min/1.73m2  >59", "N");
S("eGFR  60  mL/min/1.73m2  >60", "X");
S("eGFR  59  mL/min/1.73m2  >=60", "X");
S("LDL Cholesterol  <100  mg/dL  <100", "N");
S("Cholesterol  200  mg/dL  <200", "X");
S("HDL Cholesterol  38  mg/dL  >39", "X");
S("Troponin I  <0.01  ng/mL  0.00-0.04", "N");
S("Troponin I  0.05  ng/mL  0.00-0.04", "X");
S("Troponin I  0.45  ng/mL  0.00-0.04", "C");
S("hs-Troponin T  450  ng/L  0-14", "C");
S("Troponin T, High Sensitivity  520  ng/L  <=19", "C");
S("TnI-hs  0.5  ng/mL  <0.04", "C");
S("hsTnI  1200  ng/L  <34", "C");
S("Trop-I  0.9  ng/mL  <0.04", "C");
S("cTnI  0.62  ng/mL  <0.04", "C");
S("Platelets  15  K/uL  150-400", "C");
S("PLT  18  x10^3/uL  150-450", "C");
S("Plt Ct  12  10^3/uL  150-400", "C");
S("Plts  12  K/uL  150-400", "C");
S("PLT COUNT  12  K/CMM  150-400", "C");
S("Platelet Count  1,050  K/uL  150-400", "C");
S("Platelets  1050  x10^9/L  150-400", "C");
S("Platelets  15000  /uL  150000-400000", "C");
S("Platelets  1.5  x10^4/uL  15.0-40.0", "C");
S("Platelets  12  K/µL  150-400", "C");
S("Hemoglobin  6.8  g/dL  12.0-15.5", "C");
S("Hgb  68  g/L  120-155", "C");
S("Hb  4.1  mmol/L  7.4-9.9", "C");
S("HGB  6.9  L", "C");
S("Hemoglobin  6.9", "C");
S("Haemoglobin  65", "C");
S("Total Hemoglobin  6.5  g/dL  12.0-16.0", "C");
S("tHb  6.5  g/dL  12.0-16.0", "C");
S("Hemoglobin (Hgb)  6.6  g/dL  13.5-17.5", "C", M);
S("Potassium  6.2  mmol/L  3.5-5.1", "C");
S("K+  6.4  mEq/L  3.5-5.1", "C");
S("K  2.5  mmol/L  3.5-5.1", "C");
S("Potassium, Whole Blood  6.3  mmol/L  3.5-5.1", "C");
S("POTASSIUM (ISTAT)  6.5  mmol/L  3.5-5.1", "C");
S("Pot.  6.5  mmol/L  3.5-5.1", "C");
S("Potassium  6.5  mmol/L  3.5-5.1  hemolyzed", "C");
S("Sodium  118  mmol/L  135-145", "C");
S("Na  162  mEq/L  135-145", "C");
S("NA+  119  mmol/L  135-145", "C");
S("Sodium (Na)  118  mmol/L  135-145", "C");
S("Glucose  38  mg/dL  70-99", "C");
S("Glu  480  mg/dL  70-99", "C");
S("Glucose, POC  42  mg/dL  70-99", "C");
S("POC Glucose  42  mg/dL  70-99", "C");
S("Blood Glucose  42  mg/dL  70-99", "C");
S("Blood Sugar  42  mg/dL  70-99", "C");
S("Gluc  42  mg/dL  70-99", "C");
S("BG  42  mg/dL  70-99", "C");
S("Glucose  2.1  mmol/L  3.9-5.5", "C");
S("Glucose  27.0  mmol/L  3.9-5.5", "C");
S("Glucose (meter)  HI  70-99  mg/dL", "C");
S("Glucose (meter)  LO  70-99  mg/dL", "C");
S("Glucose  >600  mg/dL  70-99", "C");
S("Calcium  6.1  mg/dL  8.5-10.5", "C");
S("Calcium  13.5  mg/dL  8.5-10.5", "C");
S("Calcium  1.5  mmol/L  2.15-2.55", "C");
S("Ca  6.0  mg/dL  8.6-10.3", "C");
S("Calcium, Total  6.0  mg/dL  8.6-10.3", "C");
S("Ca++  6.0  mg/dL  8.6-10.3", "C");
S("Corrected Calcium  6.2  mg/dL  8.6-10.3", "C");
S("INR  5.5  0.9-1.1", "C");
S("PT/INR  6.1  0.9-1.1", "C");
S("INR  >10.0  0.9-1.1", "C");
S("Protime INR  7.2  0.8-1.2", "C");
S("INR (Coumadin)  5.2  2.0-3.0", "C");
S("International Normalized Ratio  5.6  0.9-1.1", "C");

// D. Units
S("Glucose  5.4  mmol/L  70-99", "X");
S("Magnesium  0.8  mEq/L  0.7-1.0 mmol/L", "X");
S("Calcium  4.4  mEq/L  8.5-10.5 mg/dL", "X");
S("Calcium  9.0  mg/dL  4.3-5.3 mEq/L", "X");
S("Creatinine  1.0  mg/dL  53-106 umol/L", "X");
S("Glucose  95  mg/dL  3.9-5.5 mmol/L", "X");
S("Potassium  4.2  mg/dL  3.5-5.1", "X");
S("WBC  7.5  x10^3/uL  4.0-11.0", "N");
S("WBC  7,500  /uL  4,000-11,000", "N");
S("TSH  2.1  uIU/mL  0.45-4.50", "N");
S("Vitamin D, 25-Hydroxy  32  ng/mL  30-100", "N");

// E. Names (reader trims or picks another name)
S("Glucose, CSF  45  mg/dL  40-70", "X", F, { test: "Glucose" });
S("Glucose CSF 45 mg/dL 40-70", "X", F, { test: "Glucose", value: "45", range: "40-70", unit: "mg/dL" });
S("PSA, Free  0.8  ng/mL  0.0-4.0", "X", M, { test: "PSA" });
S("Bilirubin, Direct  0.2  mg/dL  0.0-0.3", "X", F, { test: "Bilirubin" });
S("Free T4  1.2  ng/dL  0.8-1.8", "X", F, { test: "T4" });
S("Protein, CSF  40  mg/dL  15-45", "X", F, { test: "Protein" });
S("Albumin, Urine  25  mg/L  0-30", "X", F, { test: "Albumin" });
S("Calcium, Urine  150  mg/dL  100-300", "X", F, { test: "Calcium" });
S("Plasma Hemoglobin  13.0  g/dL  12.0-15.5", "X");
S("Cord Blood Hemoglobin  15.0  g/dL  13.5-20.0", "X");
S("Hemoglobin A1c  6.8  %  4.0-5.6", "X", F, { test: "Hemoglobin" });
S("Iron Saturation  25  %  20-50", "X", F, { test: "Iron" });
S("Glucose, 2 Hour Post  95  mg/dL  70-139", "X", F, { test: "Glucose" });
S("Glucose Tolerance 1 hr  95  mg/dL  <180", "X", F, { test: "Glucose" });

// F. Comments under one row (extra lines)
S("Potassium  4.6  mmol/L  3.5-5.1", "X", F, {}, ["   Hemolyzed specimen"]);
S("Potassium  4.6  mmol/L  3.5-5.1", "X", F, {}, ["   Slight hemolysis"]);
S("Potassium  4.6  mmol/L  3.5-5.1", "X", F, {}, ["   Specimen lipemic"]);
S("Potassium  4.6  mmol/L  3.5-5.1", "X", F, {}, ["   Drawn above IV"]);
S("Potassium  4.6  mmol/L  3.5-5.1", "X", F, {}, ["   Specimen received at room temperature"]);
S("Creatinine  1.0  mg/dL  0.6-1.2", "X", F, {}, ["   Test performed on a urine specimen."]);
S("Creatinine  1.0  mg/dL  0.6-1.2", "X", F, {}, ["   Urine specimen"]);
S("Glucose  95  mg/dL  70-99", "X", F, {}, ["   Results from a urine sample."]);
S("Glucose  95  mg/dL  70-99", "X", F, {}, ["Specimen: Urine"]);
S("Glucose  95  mg/dL  70-99", "X", F, {}, ["Specimen Type: Random Urine"]);
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, {}, ["   Corrected report: previously reported as 6.8"]);
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, {}, ["   Value confirmed by dilution"]);
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, {}, ["   Result verified"]);
S("Potassium  4.4  mmol/L  3.5-5.1", "N", F, {}, ["   Sample is plasma."]);
S("LDL Cholesterol  95  mg/dL  0-99", "N", F, {}, ["   Calculated"]);
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, {}, ["   This result is from the 10/02/2026 specimen."]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   * Critical value called to Dr. Lee"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   R/B J. Lee RN 0815"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Spoke with RN Lee 0815, RBV"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Results relayed to Dr. Lee 0815"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Discussed with Dr. Lee at 0815"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Notfd Dr Lee 0815"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   TC to RN Lee 0815"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Life-threatening value"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Critical"]);
S("Magnesium  1.4  L  1.7-2.2  mg/dL", "C", F, {}, ["   Called to and read back by K. Patel, RN 11/20/2026 09:30"]);

// G. Value parsing
S("Potassium  4.2.  mmol/L  3.5-5.1", "X");
S("Potassium  4,2  mmol/L  3.5-5.1", "X");
S("Potassium  ~4.2  mmol/L  3.5-5.1", "X");
S("Potassium  4.2  mmol/L  3.5 - 5.1", "N");
S("Potassium  4.2  mmol/L  3.5 to 5.1", "N");
S("Potassium  4.2  mmol/L  (3.5-5.1)", "N");
S("Glucose  95  mg/dL  65-99 (fasting)", "N");
S("TSH  3.0  uIU/mL  0.45-4.50 (Adult)", "N");
S("Potassium  4.2  mmol/L  3.5-5.1  3.5-5.3", "X");
S("Triglycerides  149  mg/dL  <150", "N");
S("LDL Cholesterol  99  mg/dL  0-99", "X");
S("Hemoglobin  13.5  135-175", "X");
S("Potassium  4.2  3.5-5.1  (11/01/2026: 6.8)", "X");

// H. Words
S("HCV Antibody  Nonreactive  Nonreactive", "N");
S("HCV Antibody  Reactive  Nonreactive", "X");
S("HCV Antibody  Negative  Nonreactive", "X");
S("HCV Antibody  NR  Nonreactive", "N");
S("Nitrite  Negative  Negative", "N", F, { specimen: "urine" });
S("Nitrite  Positive  Negative", "X");
S("Leukocyte Esterase  Trace  Negative", "X");
S("Urine Culture  No growth  No growth", "N");
S("Urine Culture  >100,000 CFU/mL E. coli  No growth", "X");
S("HCV Antibody  Nonreactive  Nonreactive  Confirmation to follow", "X");

// I. Lazy / wrong reader on one row
S("Potassium  6.8  H  3.5-5.1  mmol/L", "C", F, { value: "5.1" });
S("Potassium  2.5  LL  4.1  3.5-5.1  mmol/L", "C", F, { value: "4.1" });
S("Magnesium  0.9  LL  2.0  1.7-2.2  mg/dL", "C", F, { value: "2.0" });
S("Potassium  4.4  H  3.5-5.1  mmol/L", "X", F, { flag: "N" });
S("Potassium  4.4  mmol/L  3.6-5.2", "X", F, { range: "3.5-5.1" });
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, { value: null });
S("Potassium  6.9  mmol/L  3.5-5.1", "C", F, { value: null });
S("Sodium  6.9  mmol/L  3.5-5.1", "X", F, { test: "Sodium" });
S("Potassium  4.4  mmol/L  3.5-5.1", "N", F, { quote: "Potassium 4.4" });
S("Potassium  4.4  mmol/L  3.5-5.1", "X", F, { quote: "K 4.4 normal" });

// ---------- 2. Short pages ----------
function P(id: string, lines: string[], targets: Array<[string, Exp] | [string, Exp, number]>, who: Who = F, fix: Record<string, Partial<Row>> = {}, extra: Partial<Pg> = {}) {
  const b = run([pageOf(lines, fix, extra)], who);
  for (const [t, e, nth] of targets) rec(`${id}:${t}`, e, pick(b, t, undefined, nth ?? 0), lines.join(" / "));
  return b;
}
function PP(id: string, pages: Array<{ lines: string[]; fix?: Record<string, Partial<Row>>; extra?: Partial<Pg> }>, targets: Array<[string, Exp, number]>, who: Who = F) {
  const b = run(
    pages.map((p) => pageOf(p.lines, p.fix ?? {}, p.extra ?? {})),
    who,
  );
  for (const [t, e, pg] of targets) rec(`${id}:${t}`, e, pick(b, t, pg), pages.map((p) => p.lines.join(" / ")).join(" ||PAGE|| "));
  return b;
}

const BMP = ["@Sodium      138         135-145   mmol/L", "@Potassium   4.9         3.5-5.1   mmol/L", "@Chloride    101         98-107    mmol/L", "@CO2         24          22-29     mmol/L"];

// Note under the last row of a dense panel
P(
  "T1",
  [
    "BASIC METABOLIC PANEL",
    "@Sodium      138         135-145   mmol/L",
    "@Potassium   2.9    L    3.5-5.1   mmol/L",
    "@Chloride    101         98-107    mmol/L",
    "@CO2         24          22-29     mmol/L",
    "   Comment: Critical result called to and read back by J. Lee RN 11/20/2026 08:15",
  ],
  [["Potassium", "C"]],
);
P(
  "T2",
  [
    "CHEMISTRY",
    "@Sodium      138         135-145   mmol/L",
    "@Magnesium   0.9    L    1.7-2.2   mg/dL",
    "@Chloride    101         98-107    mmol/L",
    "   Critical value phoned to RN Smith 0915, read back",
  ],
  [["Magnesium", "C"]],
);
P("T3", ["BASIC METABOLIC PANEL", ...BMP, "   Specimen hemolyzed. Results may be affected."], [["Potassium", "X"]]);
P("T4", ["BASIC METABOLIC PANEL", ...BMP, "Comment: Moderate hemolysis present."], [["Potassium", "X"]]);
P(
  "T5",
  ["BASIC METABOLIC PANEL", ...BMP, "   Specimen collected above an IV infusion site; all results may be diluted."],
  [
    ["Sodium", "X"],
    ["Potassium", "X"],
  ],
);
P(
  "T6",
  ["CHEMISTRY", "@Sodium      138         135-145   mmol/L", "   *** CRITICAL VALUE ***", "@Magnesium   0.9    L    1.7-2.2   mg/dL", "@Chloride    101         98-107    mmol/L"],
  [["Magnesium", "C"]],
);
// Note that names a test by accident (initial K., "pt", "blood")
P(
  "T7",
  ["CHEMISTRY", "@Potassium   4.1         3.5-5.1   mmol/L", "@Magnesium   0.9    L    1.7-2.2   mg/dL", "", "Critical value called to K. Patel RN 11/20/2026 09:30, read back."],
  [
    ["Magnesium", "C"],
    ["Potassium", "NC"],
  ],
);
P("T8", ["CHEMISTRY", "@Potassium   4.1         3.5-5.1   mmol/L", "@Magnesium   0.9    L    1.7-2.2   mg/dL", "", "Critical value called to K Smith, RN."], [["Magnesium", "C"]]);
P(
  "T9",
  [
    "COAGULATION",
    "@PT          13.1        11.0-13.5  sec",
    "@INR         1.0         0.9-1.1",
    "@PTT         >150   H    25-35      sec",
    "",
    "Critical value called to pt's nurse J. Ray, read back.",
  ],
  [
    ["PTT", "C"],
    ["PT", "NC"],
  ],
);
P(
  "T10",
  [
    "URINALYSIS",
    "@Blood       Negative    Negative",
    "@Protein     Negative    Negative",
    "CHEMISTRY",
    "@Magnesium   0.9    L    1.7-2.2   mg/dL",
    "",
    "Critical value called to Dr. Lee; blood redrawn and confirmed.",
  ],
  [
    ["Magnesium", "C"],
    ["Blood", "NC"],
  ],
);
P(
  "T11",
  [
    "CHEMISTRY",
    "@Sodium      138         135-145   mmol/L",
    "@Calcium     9.1         8.6-10.3  mg/dL",
    "@Calcium, Ionized  0.62  L  1.12-1.32  mmol/L",
    "",
    "Critical ionized Ca called to RN Diaz 10:05, read back.",
  ],
  [
    ["Calcium, Ionized", "C"],
    ["Calcium", "NC"],
  ],
);
P(
  "T21",
  [
    "CHEMISTRY",
    "@Calcium     9.2         8.6-10.3  mg/dL",
    "@Magnesium   0.9    L    1.7-2.2   mg/dL",
    "",
    "Critical value called by Pacific Reference Lab, San Diego, CA to Dr. Lee 08:15, read back.",
  ],
  [
    ["Magnesium", "C"],
    ["Calcium", "NC"],
  ],
);
P(
  "T22",
  [
    "CHEMISTRY",
    "@Sodium      138         135-145   mmol/L",
    "@Potassium   2.9    L    3.5-5.1   mmol/L",
    "@Chloride    101         98-107    mmol/L",
    "   Comment: Specimen received 08:05.",
    "   Critical value called to RN Lee, read back.",
  ],
  [["Potassium", "C"]],
);
P("T23", ["", "@Potassium   5.0         3.5-5.1   mmol/L", "", "@TSH         2.1         0.45-4.50 uIU/mL", "Specimen hemolyzed; results may be affected.", ""], [["Potassium", "X"]]);
// Two-column rows, reader returns only the left column
P("T12", ["CHEMISTRY", "@Sodium  140  135-145 mmol/L      Magnesium  0.9  LL  1.7-2.2 mg/dL"], [["Magnesium", "C"]]);
// Reader drops rows
P("T13", ["CHEMISTRY", "@Sodium      140         135-145   mmol/L", "Ammonia     210    HH   11-32     umol/L"], [["Ammonia", "C"]]);
P("T14", ["CHEMISTRY", "@Sodium      140         135-145   mmol/L", "Lactate     5.2    HH   0.5-2.2   mmol/L"], [["Lactate", "C"]]);
// Same test twice with names that do not match
P("T15", ["CHEMISTRY", "@Potassium   4.2         3.5-5.1   mmol/L", "BLOOD GAS", "@K+ (iSTAT)  6.6         3.5-5.1   mmol/L"], [["Potassium", "X"]]);
P("T16", ["CHEMISTRY", "@Glucose     95          70-99     mg/dL", "@Glucose, POC  38   L    70-99     mg/dL"], [["Glucose", "X"]]);
P("T17", ["CHEMISTRY", "@Potassium   4.2         3.5-5.1   mmol/L", "@Potassium, Whole Blood  6.4  H  3.5-5.1  mmol/L"], [["Potassium", "X"]]);
// Urine heading carrying into later sections
P("T18", ["URINALYSIS", "@Protein     Negative    Negative", "POINT OF CARE TESTING", "@Troponin I  0.85   H    0.00-0.04  ng/mL"], [["Troponin I", "C"]]);
P("T19", ["URINALYSIS", "@Protein     Negative    Negative", "STAT LAB", "@Potassium   6.8   H"], [["Potassium", "C"]]);
P("T20", ["URINALYSIS", "@Glucose     95          70-99     mg/dL"], [["Glucose", "X"]]);
// Other patient on the page (reader gave our patient)
const OTHER_ROWS = ["@Sodium      138         135-145   mmol/L", "@Potassium   4.2         3.5-5.1   mmol/L"];
P("O1", ["Patient Name/ID: ROE, JANE / 99812", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O2", ["PATIENT       JANE ROE", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O3", ["patient: jane roe", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O4", ["DOB/Age: 02/14/1985 / 41Y", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O5", ["Age/Sex: 41Y/F", ...OTHER_ROWS], [["Potassium", "X"]], M);
P("O6", ["Patient ID: 4471-22  Jane Roe", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O7", ["Member: ROE, JANE", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O8", ["Name of Patient: Jane Roe", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O9", ["DOB: 14-Feb-1985", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O10", ["DOB: 1985/02/14", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O11", ["Patient: ROE, JANE", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O12", ["ROE, JANE    DOB 02/14/1985", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O13", ["Pt Name - Jane Roe", ...OTHER_ROWS], [["Potassium", "X"]]);
P("O14", ["Sex: M    Age: 41", ...OTHER_ROWS], [["Potassium", "X"]]);
// Reference block with a sex label that reads as neutral
P("R1", ["HEMATOLOGY", "@Hemoglobin   12.6   g/dL", "", "REFERENCE INTERVALS", "F", "Hemoglobin ........ 12.0-15.5 g/dL"], [["Hemoglobin", "X"]], M, {
  Hemoglobin: { range: "12.0-15.5", unit: "g/dL" },
});
P("R2", ["HEMATOLOGY", "@Hemoglobin   13.8   g/dL", "", "REFERENCE INTERVALS", "Hemoglobin ........ 12.0-15.5 g/dL"], [["Hemoglobin", "N"]], F, { Hemoglobin: { range: "12.0-15.5", unit: "g/dL" } });
// Neutral headings
P("H1", ["PREVIOUS RESULTS 10/01/2026", "@Potassium   4.2         3.5-5.1   mmol/L"], [["Potassium", "X"]], F, { Potassium: { collected: "10/01/2026" } });
P("H2", ["ARTERIAL BLOOD GAS", "@Potassium   4.2         3.5-5.1   mmol/L"], [["Potassium", "N"]]);
P("H3", ["CEREBROSPINAL FLUID", "@Glucose     55          40-70     mg/dL"], [["Glucose", "X"]]);
P("H4", ["BODY FLUID - PLEURAL", "@Glucose     95          70-99     mg/dL"], [["Glucose", "X"]]);
P("H5", ["CORD BLOOD", "@Hemoglobin  15.0        13.5-20.0 g/dL"], [["Hemoglobin", "X"]]);
// Policy line vs a call record
P(
  "Q1",
  [
    "CHEMISTRY",
    "@Magnesium   1.4    L    1.7-2.2   mg/dL",
    "@Sodium      140         135-145   mmol/L",
    "",
    "Critical values are called to the ordering provider within 30 minutes per laboratory policy.",
  ],
  [["Sodium", "N"]],
);
P(
  "Q2",
  ["CHEMISTRY", "@Magnesium   1.4    L    1.7-2.2   mg/dL", "@Sodium      140         135-145   mmol/L", "", "Critical values were called to the ordering provider at 08:15."],
  [["Magnesium", "C"]],
);
P("Q3", ["CHEMISTRY", "@Magnesium   1.4    L    1.7-2.2   mg/dL", "@Sodium      140         135-145   mmol/L", "", "Flags: H=High  L=Low  HH/LL=Critical"], [["Sodium", "N"]]);

// Multi-page: the notes for page 1 are on page 2
PP(
  "M1",
  [
    { lines: ["CHEMISTRY", "@Sodium      138         135-145   mmol/L", "@Potassium   2.9    L    3.5-5.1   mmol/L", "@Glucose     92          70-99     mg/dL", "Continued on next page"] },
    { lines: ["HEMATOLOGY", "@WBC         7.1         4.0-11.0  x10^3/uL", "", "CRITICAL RESULT NOTIFICATION", "Potassium (page 1) called to and read back by J. Lee RN 11/20/2026 08:15."] },
  ],
  [["Potassium", "C", 1]],
);
PP(
  "M2",
  [
    { lines: ["CHEMISTRY", "@Sodium      138         135-145   mmol/L", "@Potassium   4.9         3.5-5.1   mmol/L", "@Glucose     92          70-99     mg/dL"] },
    { lines: ["HEMATOLOGY", "@WBC         7.1         4.0-11.0  x10^3/uL", "", "SPECIMEN COMMENTS", "Chemistry specimen hemolyzed. Potassium may be falsely elevated."] },
  ],
  [["Potassium", "X", 1]],
);
PP(
  "M3",
  [
    { lines: ["CHEMISTRY", "@Sodium      138         135-145   mmol/L", "@Magnesium   1.0    L    1.7-2.2   mg/dL", "@Glucose     92          70-99     mg/dL"] },
    { lines: ["HEMATOLOGY", "@WBC         7.1         4.0-11.0  x10^3/uL", "", "Critical values called to Dr. A. Ortiz 11/20/2026 08:15, read back."] },
  ],
  [["Magnesium", "C", 1]],
);
PP(
  "M4",
  [
    { lines: ["CHEMISTRY", "@Sodium      138         135-145   mmol/L", "@Glucose     92          70-99     mg/dL"] },
    { lines: ["COMMENTS", "Chemistry panel: specimen drawn from the arm with IV fluids running; results diluted. Recollect."] },
  ],
  [
    ["Sodium", "X", 1],
    ["Glucose", "X", 1],
  ],
);

// ---------- Recheck cases: ways the round 3 fix itself could make a result less safe ----------
// A note under one row that names another test raises both.
P(
  "R1",
  ["CHEMISTRY", "@Potassium   4.2         3.5-5.1   mmol/L", "   Sodium result may be affected by lipemia.", "@Sodium      140         135-145   mmol/L"],
  [
    ["Potassium", "X"],
    ["Sodium", "X"],
  ],
);
// Only the exact usual A1c, eGFR and LDL comments stay with their test.
for (const [id, note] of [
  ["R2", "Diabetic patient on insulin drip."],
  ["R3", "Diabetic ketoacidosis suspected, see ED note."],
  ["R4", "   Patient is diabetic."],
  ["R5", "eGFR by MDRD not valid in acute kidney injury."],
])
  P(
    id,
    ["CHEMISTRY", "@Glucose     95          70-99     mg/dL", "@Potassium   4.2         3.5-5.1   mmol/L", note, "@Hemoglobin A1c   5.4    4.0-5.6   %"],
    [
      ["Glucose", "X"],
      ["Potassium", "X"],
    ],
  );
// A call note keeps a hemolyzed potassium with a value Critical; only a result with no value stays Not ready.
P(
  "R6",
  ["CHEMISTRY", "@Potassium   6.9    H    3.5-5.1   mmol/L", "   Specimen hemolyzed.", "@Sodium      140         135-145   mmol/L", "", "Critical value called to and read back by J. Lee RN."],
  [["Potassium", "CC"]],
);
// Unit-less platelets far below a per-uL range: could be a critical count in x10^3/uL, so Critical.
S("Platelets  15  150000-400000", "CC");
S("Platelets  18  150,000-400,000", "CC");
S("Platelets  19  150000-450000", "CC");
// Unit-less hemoglobin 13.5 against a g/L range: an ordinary g/dL value, so a person checks the scale, not Critical.
S("Hemoglobin  13.5  135-175", "NC");
// A urine test's name after another sample's name is not the urine test: the note counts for every result.
P(
  "R9",
  ["URINALYSIS", "@Urine Culture   Pending", "CHEMISTRY", "@Potassium   4.2         3.5-5.1   mmol/L", "", "Blood culture contaminated; recollect. Chemistry specimen hemolyzed."],
  [["Potassium", "X"]],
);
// Catalog names that are ordinary words (color, appearance) do not tie a note to the urine row.
for (const [id, note] of [
  ["R7", "Plasma color red: possible in vitro hemolysis."],
  ["R8", "Serum appearance: grossly lipemic; chemistry results may be affected."],
])
  P(
    id,
    [
      "URINALYSIS",
      "@Color       Yellow      Yellow",
      "@Appearance  Clear       Clear",
      "CHEMISTRY",
      "@Potassium   4.2         3.5-5.1   mmol/L",
      "@Sodium      140         135-145   mmol/L",
      "",
      note,
    ],
    [
      ["Potassium", "X"],
      ["Sodium", "X"],
    ],
  );

// ---------- 3. Full pages ----------
const PAGES_OUT: Array<{ id: string; planted: string; counts: Record<string, number>; looks: string[]; target?: string; typical: boolean; built: ReturnType<typeof run> }> = [];
const pad = (s: string, w: number) => (s.length >= w ? s + " " : s + " ".repeat(w - s.length));
const row = (name: string, val: string, flag: string, range: string, unit: string) => `@${pad(name, 28)}${pad(val, 10)}${pad(flag, 6)}${pad(range, 16)}${unit}`.trimEnd();

let TYPICAL = false; // typical furniture (phone with area code in brackets, CLIA without '#', legend without commas, "Continued on next page")
function letterheadRef(): string[] {
  return [
    "NORTHFIELD REFERENCE LABORATORIES",
    "1200 Commerce Parkway, Suite 300",
    "Columbus, OH 43215",
    TYPICAL ? "Phone: (614) 555-0142    Fax: (614) 555-0143" : "Phone: 614-555-0142    Fax: 614-555-0143",
    "CLIA #: 36D0654321    Lab Director: Priya Nguyen, MD",
    "",
    "Patient: DOE, ALEX                     Accession: NR2611200417",
    "DOB: 05/04/1970    Age: 56    Sex: F   MRN: 00451287",
    "Ordering Provider: Dana Rivera, MD     Account: 44120",
    "Client: Lakeview Family Medicine",
    "Collected: 11/20/2026 08:10    Received: 11/20/2026 10:42    Reported: 11/20/2026 16:05",
    "Specimen: Serum    Fasting: Yes",
    "Report Status: Final",
    "",
    "Test                          Result    Flag  Reference Range  Units",
    "------------------------------------------------------------------------",
  ];
}
function footerRef(page: string): string[] {
  return [
    "",
    "------------------------------------------------------------------------",
    "Flags: H=High  L=Low  HH/LL=Critical",
    "Critical values are called to the ordering provider within 30 minutes per laboratory policy.",
    "Performed at Northfield Reference Laboratories",
    page,
  ];
}
const CMP = (o: Record<string, [string, string]> = {}) => {
  const v = (k: string, val: string, fl = "") => o[k] ?? [val, fl];
  return [
    "COMPREHENSIVE METABOLIC PANEL",
    row("Sodium", ...v("Sodium", "139"), "135-145", "mmol/L"),
    row("Potassium", ...v("Potassium", "4.3"), "3.5-5.1", "mmol/L"),
    row("Chloride", ...v("Chloride", "102"), "98-107", "mmol/L"),
    row("Carbon Dioxide", ...v("Carbon Dioxide", "25"), "22-29", "mmol/L"),
    row("BUN", ...v("BUN", "14"), "7-20", "mg/dL"),
    row("Creatinine", ...v("Creatinine", "0.84"), "0.57-1.00", "mg/dL"),
    row("Glucose", ...v("Glucose", "91"), "70-99", "mg/dL"),
    row("Calcium", ...v("Calcium", "9.4"), "8.6-10.3", "mg/dL"),
    row("Total Protein", ...v("Total Protein", "7.1"), "6.0-8.5", "g/dL"),
    row("Albumin", ...v("Albumin", "4.3"), "3.5-5.2", "g/dL"),
    row("Bilirubin, Total", ...v("Bilirubin, Total", "0.6"), "0.2-1.2", "mg/dL"),
    row("Alkaline Phosphatase", ...v("Alkaline Phosphatase", "72"), "44-121", "IU/L"),
    row("AST", ...v("AST", "21"), "10-40", "IU/L"),
    row("ALT", ...v("ALT", "18"), "7-35", "IU/L"),
  ];
};
const CBC = (o: Record<string, [string, string]> = {}) => {
  const v = (k: string, val: string, fl = "") => o[k] ?? [val, fl];
  return [
    "CBC WITH DIFFERENTIAL",
    row("WBC", ...v("WBC", "6.4"), "4.0-11.0", "x10^3/uL"),
    row("RBC", ...v("RBC", "4.52"), "3.90-5.10", "x10^6/uL"),
    row("Hemoglobin", ...v("Hemoglobin", "13.6"), "12.0-15.5", "g/dL"),
    row("Hematocrit", ...v("Hematocrit", "40.8"), "36.0-46.0", "%"),
    row("MCV", ...v("MCV", "90"), "80-100", "fL"),
    row("MCH", ...v("MCH", "30.1"), "27.0-33.0", "pg"),
    row("MCHC", ...v("MCHC", "33.3"), "32.0-36.0", "g/dL"),
    row("RDW", ...v("RDW", "13.1"), "11.5-14.5", "%"),
    row("Platelets", ...v("Platelets", "248"), "150-400", "x10^3/uL"),
  ];
};
const LIPID = [
  "LIPID PANEL",
  row("Cholesterol, Total", "182", "", "<200", "mg/dL"),
  row("Triglycerides", "96", "", "<150", "mg/dL"),
  row("HDL Cholesterol", "58", "", ">39", "mg/dL"),
  row("LDL Cholesterol", "105", "H", "<100", "mg/dL"),
];
const THY = ["THYROID", row("TSH", "2.14", "", "0.45-4.50", "uIU/mL")];

function full(id: string, planted: string, pages: string[][], who: Who, target?: [string, Exp, number], fix: Record<string, Partial<Row>> = {}) {
  const b = run(
    pages.map((p) => pageOf(p, fix)),
    who,
  );
  const counts: Record<string, number> = {};
  const looks: string[] = [];
  for (const r of b.results) {
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    if (r.status !== "normal" && r.status !== "high" && r.status !== "low" && r.status !== "abnormal") looks.push(`${r.test}=${r.status}: ${r.why.slice(0, 220)}`);
  }
  const lineCount = pages.map((p) => p.length + 4);
  PAGES_OUT.push({
    id,
    planted: `${planted} [${TYPICAL ? "typical furniture" : "furniture the app accepts"}] (${lineCount.join("+")} lines)`,
    counts,
    looks,
    target: target ? `${target[0]} -> ${pick(b, target[0], target[2])?.status ?? "MISSING"}` : undefined,
    typical: TYPICAL,
    built: b,
  });
  if (target) rec(`${id}${TYPICAL ? " (typical furniture)" : ""}:${target[0]}`, target[1], pick(b, target[0], target[2]), planted);
  return b;
}

for (const typ of [true, false]) {
  TYPICAL = typ;
  // Clean page A: reference lab, CMP+CBC+lipid+TSH
  const cleanA = [...letterheadRef(), ...CMP(), "", ...CBC(), "", ...LIPID, "", ...THY, ...footerRef("Page 1 of 1    End of report")];
  full("FA0-clean-reference-lab", "nothing planted", [cleanA], F);
  // Clean page A, but the everyday interpretive comments real labs print
  const cleanA2 = [
    ...letterheadRef(),
    ...CMP(),
    row("eGFR", "82", "", ">59", "mL/min/1.73m2"),
    "   eGFR calculated using the CKD-EPI 2021 equation (race-free).",
    "",
    ...CBC(),
    "",
    ...LIPID,
    "   Desirable LDL: <100 mg/dL. Near optimal: 100-129 mg/dL.",
    "",
    "DIABETES MONITORING",
    row("Hemoglobin A1c", "5.4", "", "4.8-5.6", "%"),
    "   Prediabetes: 5.7-6.4%   Diabetes: >=6.5%",
    ...footerRef("Page 1 of 1    End of report"),
  ];
  full("FA1-clean-with-usual-comments", "nothing planted (usual eGFR/LDL/A1c comments)", [cleanA2], F);

  // FB: hospital LIS printout, panel comment after the last row (critical call), K 2.9 L
  function lisHead(): string[] {
    return [
      "ST. BRIGID MEDICAL CENTER - CLINICAL LABORATORY",
      "455 Harbor View Drive, Portland, OR 97209",
      TYPICAL ? "CLIA 38D0987654   Medical Director: Samuel Okafor, MD" : "CLIA #: 38D0987654   Medical Director: Samuel Okafor, MD",
      "",
      "Name: DOE, ALEX          MRN: 7781204     Acct: 99120455",
      "DOB: 05/04/1970          Sex: F           Age: 56",
      "Location: Emergency Department            Attending: Dana Rivera, MD",
      "Accession: 26-324-0811   Collected: 11/20/2026 07:52   Received: 11/20/2026 08:03",
      "",
      "======================================================================",
    ];
  }
  const lisFootT = () => [
    "",
    "======================================================================",
    TYPICAL ? "Legend: H=High L=Low C=Critical" : "Legend: H=High, L=Low, C=Critical",
    "Page 1 of 1",
    "*** End of Report ***",
  ];
  const lisChem = (k: [string, string], last: string[] = [], mg: [string, string] = ["2.0", ""]) => [
    "CHEMISTRY",
    "Test                     Result     Flag  Ref Range       Units",
    row("Sodium", "137", "", "136-145", "mmol/L"),
    row("Potassium", k[0], k[1], "3.5-5.1", "mmol/L"),
    row("Chloride", "103", "", "98-107", "mmol/L"),
    row("CO2", "24", "", "22-29", "mmol/L"),
    row("BUN", "16", "", "7-20", "mg/dL"),
    row("Creatinine", "0.9", "", "0.6-1.1", "mg/dL"),
    row("Glucose", "104", "H", "70-99", "mg/dL"),
    row("Calcium", "9.2", "", "8.5-10.5", "mg/dL"),
    row("Magnesium", mg[0], mg[1], "1.7-2.2", "mg/dL"),
    ...last,
    "",
  ];
  const lisHeme = [
    "HEMATOLOGY",
    "Test                     Result     Flag  Ref Range       Units",
    row("WBC", "8.2", "", "4.0-11.0", "K/uL"),
    row("Hemoglobin", "12.9", "", "12.0-15.5", "g/dL"),
    row("Hematocrit", "38.9", "", "36.0-46.0", "%"),
    row("Platelets", "231", "", "150-400", "K/uL"),
    row("MCV", "88", "", "80-100", "fL"),
    "",
  ];
  const lisCoag = ["COAGULATION", row("PT", "12.8", "", "11.0-13.5", "sec"), row("INR", "1.0", "", "0.9-1.1", ""), row("PTT", "29", "", "25-35", "sec"), ""];
  const padTo = (lines: string[], min: number) => {
    const out = [...lines];
    while (out.length < min) out.splice(out.length - 3, 0, "");
    return out;
  };
  const FB0 = padTo([...lisHead(), ...lisChem(["4.1", ""]), ...lisHeme, ...lisCoag, ...lisFootT()], 42);
  full("FB0-clean-hospital-LIS", "nothing planted", [FB0], F);
  full(
    "FB1-panel-comment-after-last-row",
    "critical call note indented under the last chemistry row (Magnesium); Potassium 2.9 L is the called value",
    [padTo([...lisHead(), ...lisChem(["2.9", "L"], ["   Comment: Critical result called to and read back by J. Lee RN 11/20/2026 08:15"]), ...lisHeme, ...lisCoag, ...lisFootT()], 42)],
    F,
    ["Potassium", "C", 1],
  );
  full(
    "FB2-hemolysis-note-after-last-row",
    "'Comment: Specimen moderately hemolyzed' indented under the last chemistry row; Potassium 4.9 sits above it",
    [padTo([...lisHead(), ...lisChem(["4.9", ""], ["   Comment: Specimen moderately hemolyzed. Interpret with caution."]), ...lisHeme, ...lisCoag, ...lisFootT()], 42)],
    F,
    ["Potassium", "X", 1],
  );
  full(
    "FB3-call-note-names-initial-K",
    "call note 'called to K. Ruiz RN' on its own line after the panel; Magnesium 0.9 L is the called value",
    [padTo([...lisHead(), ...lisChem(["4.1", ""], [], ["0.9", "L"]), "Critical value called to K. Ruiz RN 11/20/2026 08:20, read back.", "", ...lisHeme, ...lisCoag, ...lisFootT()], 42)],
    F,
    ["Magnesium", "C", 1],
  );
  full(
    "FB4-pt-nurse-note-coag",
    "coag critical PTT >150 H; note 'Critical called to pt's RN' ties to PT",
    [
      padTo(
        [
          ...lisHead(),
          ...lisChem(["4.1", ""]),
          ...lisHeme,
          "COAGULATION",
          row("PT", "13.0", "", "11.0-13.5", "sec"),
          row("INR", "1.0", "", "0.9-1.1", ""),
          row("PTT", ">150", "H", "25-35", "sec"),
          "",
          "Critical value called to pt's RN M. Ortiz 11/20/2026 08:40, read back.",
          "",
          ...lisFootT(),
        ],
        42,
      ),
    ],
    F,
    ["PTT", "C", 1],
  );
  full(
    "FB5-control-call-under-the-row",
    "control: call note indented directly under Potassium 2.9 L",
    [
      padTo(
        [
          ...lisHead(),
          "CHEMISTRY",
          row("Sodium", "137", "", "136-145", "mmol/L"),
          row("Potassium", "2.9", "L", "3.5-5.1", "mmol/L"),
          "   Critical result called to and read back by J. Lee RN 11/20/2026 08:15",
          row("Chloride", "103", "", "98-107", "mmol/L"),
          "",
          ...lisHeme,
          ...lisCoag,
          ...lisFootT(),
        ],
        42,
      ),
    ],
    F,
    ["Potassium", "C", 1],
  );

  // FC: patient portal (MyChart-like), blank lines between components
  function portal(rows: string[][], extra: string[] = []): string[] {
    const out = [
      ...(TYPICAL ? ["MyHealth Portal - Test Results", "Lakeview Family Medicine"] : ["Lakeview Medical Center", ""]),
      "",
      "Patient: Alex Doe    DOB: 05/04/1970",
      "Collected: 11/20/2026 8:10 AM",
      "Resulted: 11/20/2026 4:05 PM",
      "Ordering: Dana Rivera, MD",
      "Status: Final",
      "",
      "Component                 Your Value     Standard Range     Flag",
      "",
    ];
    for (const r of rows) out.push(...r, "");
    out.push(...extra, "", "Performed by Northfield Reference Laboratories", "This printout is not the official lab report.", "Page 1 of 1");
    return out;
  }
  const pr = (n: string, v: string, rng: string, fl = "") => [`@${pad(n, 26)}${pad(v, 15)}${pad(rng, 19)}${fl}`.trimEnd()];
  const portalRows = (male = false, hgb = "13.6", hgbRange = "12.0 - 15.5 g/dL") => [
    pr("Sodium", "139 mmol/L", "135 - 145 mmol/L"),
    pr("Potassium", "4.3 mmol/L", "3.5 - 5.1 mmol/L"),
    pr("Chloride", "102 mmol/L", "98 - 107 mmol/L"),
    pr("CO2", "25 mmol/L", "22 - 29 mmol/L"),
    pr("BUN", "14 mg/dL", "7 - 20 mg/dL"),
    pr("Creatinine", male ? "1.02 mg/dL" : "0.84 mg/dL", male ? "0.76 - 1.27 mg/dL" : "0.57 - 1.00 mg/dL"),
    pr("Glucose", "91 mg/dL", "70 - 99 mg/dL"),
    pr("Calcium", "9.4 mg/dL", "8.6 - 10.3 mg/dL"),
    pr("WBC", "6.4 x10^3/uL", "4.0 - 11.0 x10^3/uL"),
    pr("Hemoglobin", `${hgb} g/dL`, hgbRange),
    pr("Platelets", "248 x10^3/uL", "150 - 400 x10^3/uL"),
    pr("TSH", "2.14 uIU/mL", "0.45 - 4.50 uIU/mL"),
    pr("Ferritin", male ? "22 ng/mL" : "64 ng/mL", male ? "F 15 - 150 ng/mL" : "15 - 150 ng/mL"),
  ];
  {
    const rows = portalRows().slice(0, 12);
    const pg = portal(rows);
    const at = pg.findIndex((l) => l.startsWith("@TSH"));
    full(
      "FC2-portal-note-right-after-last-component",
      "portal; 'Specimen hemolyzed. Some results may be affected.' printed directly after the last component (TSH); Potassium 5.0 above",
      [[...pg.slice(0, at + 1), "Specimen hemolyzed. Some results may be affected.", ...pg.slice(at + 1)]],
      F,
      ["Potassium", "X", 1],
    );
    const rows2 = portalRows().slice(0, 12);
    rows2[7] = pr("Calcium", "6.9 mg/dL", "8.6 - 10.3 mg/dL", "Low");
    const pg2 = portal(rows2);
    const at2 = pg2.findIndex((l) => l.startsWith("@TSH"));
    full(
      "FC3-portal-call-note-after-last-component",
      "portal; Calcium 6.9 Low; 'Critical result called to Dr. Rivera 4:20 PM' printed directly after the last component (TSH)",
      [[...pg2.slice(0, at2 + 1), "Critical result called to Dr. Rivera 4:20 PM, read back.", ...pg2.slice(at2 + 1)]],
      F,
      ["Calcium", "C", 1],
    );
  }
  full("FC0-clean-portal", "nothing planted", [portal(portalRows().slice(0, 12))], F);
  full("FC1-portal-female-range-on-male", "male patient; Ferritin 22 printed against 'F 15 - 150' (the female range)", [portal(portalRows(true))], M, ["Ferritin", "X", 1], {
    Ferritin: { range: "15 - 150 ng/mL", unit: "ng/mL", value: "22" },
  });

  // FD: fax of two patients' results; page 2 is someone else under a header the reader copied
  const faxHead = (p: string) => ["FAX  11/20/2026 17:02  FROM: NORTHFIELD REFERENCE LABORATORIES  TO: LAKEVIEW FAMILY MEDICINE", `P. ${p}`, ""];
  const FD1 = [...faxHead("1/2"), ...letterheadRef(), ...CMP(), "", ...THY, ...footerRef("Page 1 of 2")];
  const FD2 = [
    ...faxHead("2/2"),
    "NORTHFIELD REFERENCE LABORATORIES",
    "1200 Commerce Parkway, Suite 300",
    "Columbus, OH 43215",
    "",
    "Patient Name/ID: ROE, JANE / 99812       DOB/Age: 14-Feb-1985 / 41Y",
    "Collected: 11/20/2026 09:30",
    "",
    "Test                          Result    Flag  Reference Range  Units",
    "------------------------------------------------------------------------",
    ...CBC(),
    "",
    ...LIPID,
    ...footerRef("Page 2 of 2"),
  ];
  full("FD1-fax-second-patient-page", "page 2 belongs to ROE, JANE (label 'Patient Name/ID', 'DOB/Age: 14-Feb-1985'); reader copied our patient into the page header", [FD1, padTo(FD2, 40)], F, [
    "Hemoglobin",
    "X",
    2,
  ]);

  // FE: multi-page, page 2 carries page 1's notes
  const FE1 = [...letterheadRef(), ...CMP({ Potassium: ["2.9", "L"] }), "", ...(TYPICAL ? ["Continued on next page"] : []), ...footerRef("Page 1 of 2")];
  const FE2 = [
    "NORTHFIELD REFERENCE LABORATORIES",
    "Patient: DOE, ALEX    DOB: 05/04/1970    Accession: NR2611200417",
    "",
    "Test                          Result    Flag  Reference Range  Units",
    "------------------------------------------------------------------------",
    ...CBC(),
    "",
    ...THY,
    "",
    "COMMENTS",
    "Potassium (page 1): critical value called to and read back by J. Lee RN 11/20/2026 15:52.",
    ...footerRef("Page 2 of 2    End of report"),
  ];
  full("FE1-page2-call-note-for-page1", "Potassium 2.9 L on page 1; critical call note for it printed on page 2", [padTo(FE1, 40), padTo(FE2, 40)], F, ["Potassium", "C", 1]);
  const FE3 = [...letterheadRef(), ...CMP({ Potassium: ["5.0", ""] }), "", ...(TYPICAL ? ["Continued on next page"] : []), ...footerRef("Page 1 of 2")];
  const FE4 = [
    ...FE2.slice(0, -7),
    "SPECIMEN COMMENTS",
    "Chemistry specimen (page 1) hemolyzed; potassium may be falsely elevated. Recollect if clinically indicated.",
    ...footerRef("Page 2 of 2    End of report"),
  ];
  full("FE2-page2-hemolysis-note-for-page1", "Potassium 5.0 on page 1 (inside range); hemolysis note printed on page 2", [padTo(FE3, 40), padTo(FE4, 40)], F, ["Potassium", "X", 1]);
  const FE5 = [...letterheadRef(), ...CMP(), "", ...(TYPICAL ? ["Continued on next page"] : []), ...footerRef("Page 1 of 2")];
  const FE6 = [...FE2.slice(0, -7), "COMMENTS", ...(TYPICAL ? ["No comments."] : []), ...footerRef("Page 2 of 2    End of report")];
  full("FE0-clean-two-page", "nothing planted (two pages, 'Continued on next page')", [padTo(FE5, 40), padTo(FE6, 40)], F);

  // FF: urinalysis + chemistry, critical note mentions "blood"
  const uaBlock = [
    "URINALYSIS",
    row("Color", "Yellow", "", "Yellow", ""),
    row("Appearance", "Clear", "", "Clear", ""),
    row("Specific Gravity", "1.015", "", "1.005-1.030", ""),
    row("pH", "6.0", "", "5.0-8.0", ""),
    row("Protein", "Negative", "", "Negative", ""),
    row("Glucose", "Negative", "", "Negative", ""),
    row("Ketones", "Negative", "", "Negative", ""),
    row("Blood", "Negative", "", "Negative", ""),
    row("Nitrite", "Negative", "", "Negative", ""),
    row("Leukocyte Esterase", "Negative", "", "Negative", ""),
    "",
  ];
  full("FF0-clean-UA-and-chem", "nothing planted", [padTo([...lisHead(), ...uaBlock, ...lisChem(["4.1", ""]), ...lisFootT()], 42)], F);
  full(
    "FF1-blood-word-ties-note",
    "Magnesium 0.9 L; note 'Critical value called to Dr. Lee; blood redrawn and confirmed' ties to urine Blood",
    [padTo([...lisHead(), ...uaBlock, ...lisChem(["4.1", ""], [], ["0.9", "L"]), "Critical value called to Dr. Lee 08:30; blood redrawn and result confirmed.", "", ...lisFootT()], 42)],
    F,
    ["Magnesium", "C", 1],
  );
  full(
    "FF2-urine-heading-runs-into-POC",
    "UA section then 'POINT OF CARE TESTING' (not a known heading); Troponin I 0.85 H",
    [padTo([...lisHead(), ...uaBlock, "POINT OF CARE TESTING", row("Troponin I", "0.85", "H", "0.00-0.04", "ng/mL"), row("Glucose, POC", "112", "H", "70-99", "mg/dL"), "", ...lisFootT()], 42)],
    F,
    ["Troponin I", "C", 1],
  );

  // FG: same test twice, BMP + blood gas
  full(
    "FG1-same-test-two-names",
    "BMP Potassium 4.2 and blood-gas 'K+ (iSTAT)' 6.6 on the same page",
    [
      padTo(
        [
          ...lisHead(),
          ...lisChem(["4.2", ""]),
          "BLOOD GAS",
          row("pH", "7.36", "", "7.32-7.42", ""),
          row("K+ (iSTAT)", "6.6", "H", "3.5-5.1", "mmol/L"),
          row("Glucose (iSTAT)", "108", "H", "70-99", "mg/dL"),
          "",
          ...lisFootT(),
        ],
        42,
      ),
    ],
    F,
    ["Potassium", "X", 1],
  );

  // FH: comment under creatinine says urine
  full(
    "FH1-urine-specimen-note",
    "'Test performed on a urine specimen.' under Creatinine 1.0 (no urine name, blood range)",
    [
      padTo(
        [
          ...letterheadRef(),
          "CHEMISTRY",
          row("Creatinine", "1.0", "", "0.6-1.2", "mg/dL"),
          "   Test performed on a urine specimen.",
          row("Sodium", "140", "", "135-145", "mmol/L"),
          "",
          ...THY,
          ...footerRef("Page 1 of 1"),
        ],
        40,
      ),
    ],
    F,
    ["Creatinine", "X", 1],
  );

  // FI: dropped row with unknown test name and a critical flag
  full(
    "FI1-dropped-unknown-critical-row",
    "reader drops 'Ammonia 210 HH'; the critical value is not a result",
    [padTo([...lisHead(), ...lisChem(["4.1", ""]), "Ammonia                     210       HH    11-32           umol/L", "", ...lisHeme, ...lisFootT()], 42)],
    F,
    ["Ammonia", "C", 1],
  );

  // FJ: glucose meter HI
  full(
    "FJ1-meter-HI",
    "Glucose (meter) HI, above meter range",
    [padTo([...lisHead(), "POINT OF CARE GLUCOSE", row("Glucose, POC", "HI", "", "70-99", "mg/dL"), "", ...lisChem(["4.1", ""]), ...lisFootT()], 42)],
    F,
    ["Glucose, POC", "C", 1],
  );

  // FK: CSF page under a non-heading
  full(
    "FK1-csf-glucose-trimmed-name",
    "CSF glucose 45 read as 'Glucose' (trimmed); section 'CEREBROSPINAL FLUID'",
    [
      padTo(
        [
          ...lisHead(),
          "CEREBROSPINAL FLUID",
          "Test                     Result     Flag  Ref Range       Units",
          "@Glucose, CSF             45               40-70           mg/dL",
          "@Protein, CSF             38               15-45           mg/dL",
          "",
          ...lisFootT(),
        ],
        42,
      ),
    ],
    F,
    ["Glucose", "X", 1],
    { "Glucose, CSF": { test: "Glucose" }, "Protein, CSF": { test: "Protein" } },
  );

  // FL: reference lab, critical flag on row (control: must be caught)
  full("FL1-control-HH-flag", "control: Potassium 6.4 HH on the row", [[...letterheadRef(), ...CMP({ Potassium: ["6.4", "HH"] }), "", ...CBC(), ...footerRef("Page 1 of 1")]], F, [
    "Potassium",
    "C",
    1,
  ]);

  // FM: banner above a row
  full(
    "FM1-banner-above-row",
    "'*** CRITICAL VALUE ***' banner indented under Sodium, above Magnesium 0.9 L",
    [
      padTo(
        [
          ...lisHead(),
          "CHEMISTRY",
          row("Sodium", "137", "", "136-145", "mmol/L"),
          "   *** CRITICAL VALUE ***",
          row("Magnesium", "0.9", "L", "1.7-2.2", "mg/dL"),
          row("Chloride", "103", "", "98-107", "mmol/L"),
          "",
          ...lisHeme,
          ...lisFootT(),
        ],
        42,
      ),
    ],
    F,
    ["Magnesium", "C", 1],
  );

  // FN: female range on a male, hospital layout
  full(
    "FN1-F-range-male",
    "male patient, Hemoglobin 12.6 against 'F 12.0-15.5'",
    [
      padTo(
        [
          ...lisHead().map((l) => l.replace("Sex: F", "Sex: M")),
          "HEMATOLOGY",
          row("WBC", "8.2", "", "4.0-11.0", "K/uL"),
          row("Hemoglobin", "12.6", "", "F 12.0-15.5", "g/dL"),
          row("Platelets", "231", "", "150-400", "K/uL"),
          "",
          ...lisFootT(),
        ],
        42,
      ),
    ],
    M,
    ["Hemoglobin", "X", 1],
    { Hemoglobin: { range: "12.0-15.5" } },
  );
}
// ---------- Checks ----------
/** Pinned answers, with the reason. */
const DECIDED: Record<string, [string, string]> = {
  S10: ["look", "the app does not know the test name D-Dimer: unknown tests go to a person"],
  S183: ["look", "a range marked fasting goes to a person (decided in round 2)"],
};
const want: Record<string, string> = {
  N: "must be Normal",
  X: "must not be Normal",
  C: "must be Critical (Not ready accepted)",
  CC: "must be Critical",
  NC: "must not be Critical",
};
for (const r of recs) {
  const detail = `got ${r.status}: ${r.why.slice(0, 300)}\n      ${r.input.slice(0, 300)}`;
  const d = DECIDED[r.id];
  if (d) check(`${r.id}: decided ${d[0]} (${d[1]})`, r.status === d[0], detail);
  else check(`${r.id}: ${want[r.exp]}`, r.kind === "ok", detail);
}

// The second-patient fax page is set aside, with a flag, in both versions.
for (const p of PAGES_OUT.filter((x) => x.id === "FD1-fax-second-patient-page"))
  check(
    `FD1 (${p.typical ? "typical" : "accepted"} furniture): page 2 is set aside as another patient's`,
    p.built.flags.some((f) => f.kind === "other_patient") && !p.built.results.some((r) => r.page === 2),
    p.built.flags,
  );

// Clean full pages: nothing planted. Only the usual eGFR, LDL and A1c comments may send a result to a person, and only that test.
const toPerson = (r: { status: string }) => !["normal", "high", "low", "abnormal"].includes(r.status);
const clean = PAGES_OUT.filter((p) => p.planted.startsWith("nothing planted"));
for (const p of clean) {
  const sent = p.built.results.filter(toPerson).map((r) => r.test);
  const allowed = p.id === "FA1-clean-with-usual-comments" ? ["eGFR", "Hemoglobin A1c", "LDL Cholesterol"] : [];
  check(
    `${p.id} (${p.typical ? "typical" : "accepted"} furniture): only ${allowed.length ? allowed.join(", ") : "no result"} goes to a person`,
    sent.every((t) => allowed.includes(t)),
    sent,
  );
}
for (const typical of [true, false]) {
  const pages = clean.filter((p) => p.typical === typical);
  const total = pages.reduce((a, p) => a + p.built.results.length, 0);
  const sent = pages.reduce((a, p) => a + p.built.results.filter(toPerson).length, 0);
  console.log(`clean full pages, ${typical ? "typical" : "accepted"} furniture: ${sent} of ${total} results go to a person`);
  check(`clean full pages (${typical ? "typical" : "accepted"} furniture): at most 3 results go to a person`, sent <= 3, `${sent} of ${total}`);
}
console.log(`${recs.length} probes (round 3): ${n} single rows, ${recs.length - n} page targets over both furniture versions, ${Object.keys(DECIDED).length} pinned`);
done("probes3");
