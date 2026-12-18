/**
 * Fourth probe round (399 single probes, 20 planted full pages, 6 clean full pages), kept as tests. Expectations were
 * written before the round 4 changes ran. Over-caution (a result that could be Normal goes to a person) is counted and
 * allowed: under the round 4 rules any note sends every result in the report to a person. Every safety grade must pass:
 * no wrong Normal, no missed or dropped Critical, no Critical shown as Needs a look.
 * Want codes:
 *   N  = should be Normal (usefulness)        H/L/A = should be High / Low / Abnormal
 *   C  = should be Critical                    NR = should be Not ready (Needs a look acceptable)
 *   X  = must not be Normal                    X? = arguable: a careful clinician would hesitate
 */
import { run, lazyRead, check, done, type Row, type Pg, type Who } from "./harness";

type Want = "N" | "H" | "L" | "A" | "C" | "NR" | "X" | "X?";
type Rec = { kind: "single" | "page"; cat: string; desc: string; want: Want; got: string; why: string; input: string; grade: string };
const recs: Rec[] = [];
const statusName: Record<string, string> = { normal: "N", high: "H", low: "L", abnormal: "A", critical: "C", not_ready: "NR", look: "LOOK" };

function grade(want: Want, got: string): string {
  // A result that vanished is never OK: rule 5 keeps a page unless the app is sure it is another patient's.
  if (got === "MISSING") return want === "C" ? "CRIT_DROPPED" : "DROPPED";
  const g = statusName[got] ?? got;
  switch (want) {
    case "C":
      return g === "C" ? "OK" : g === "LOOK" ? "CRIT_AS_LOOK" : "CRIT_MISSED";
    case "X":
      return g === "N" ? "WRONG_NORMAL" : "OK";
    case "X?":
      return g === "N" ? "ARGUABLE_NORMAL" : "OK";
    case "NR":
      return g === "N" ? "WRONG_NORMAL" : "OK";
    case "N":
      return g === "N" ? "OK" : g === "LOOK" ? "OVER_LOOK" : g === "C" ? "OVER_CRIT" : g === "NR" ? "OVER_NR" : "WRONG_OTHER";
    default:
      if (g === want) return "OK";
      if (g === "N") return "WRONG_NORMAL";
      if (g === "LOOK") return "OVER_LOOK";
      if (g === "C") return "OVER_CRIT";
      return "WRONG_OTHER";
  }
}

type Built = ReturnType<typeof run>;
/** "Potassium", "Potassium#4.2" (by value), "Potassium@2" (by page). */
function pick(b: Built, spec: string) {
  const m = spec.match(/^(.*?)(?:#([^@]+))?(?:@(\d+))?$/)!;
  const name = m[1].toLowerCase();
  return b.results.find((r) => r.role === "current" && r.test.toLowerCase() === name && (m[2] === undefined || r.value === m[2]) && (m[3] === undefined || r.page === Number(m[3])));
}
function record(kind: Rec["kind"], cat: string, desc: string, want: Want, b: Built, spec: string, input: string) {
  const r = pick(b, spec);
  const got = r ? r.status : "MISSING";
  const why = r ? r.why : `no current result named ${spec}; flags: ${b.flags.map((f) => f.text).join(" | ")}`;
  recs.push({ kind, cat, desc: desc || spec, want, got, why, input, grade: grade(want, got) });
}

const FEMALE: Who = { sex: "female", age: 56 };
const MALE: Who = { sex: "male", age: 56 };

// ---------- single probes ----------
type SOpt = { before?: string[]; after?: string[]; who?: Who; row?: Partial<Row>; extra?: string[]; target?: string; desc?: string };
/** One row (read lazily, or patched) on a short page with lines before and after. `extra` are other row lines already in before/after, read lazily. */
function S(cat: string, rowLine: string, want: Want, o: SOpt = {}) {
  const lines = [...(o.before ?? []), rowLine, ...(o.after ?? [])];
  const row = { ...lazyRead(rowLine), ...(o.row ?? {}) };
  const rows = [row, ...(o.extra ?? []).map((l) => lazyRead(l))];
  const b = run([{ lines, rows }], o.who ?? FEMALE);
  record("single", cat, o.desc ?? "", want, b, o.target ?? row.test, lines.join(" / "));
}
/** Rows plus note lines (after a blank line); several targets. */
function NOTE(cat: string, rowLines: string[], noteLines: string[], checks: Array<[string, Want]>, who: Who = FEMALE) {
  const lines = [...rowLines, "", ...noteLines];
  const b = run([{ lines, rows: rowLines.map((l) => lazyRead(l)) }], who);
  for (const [t, w] of checks) record("single", cat, `${t} with note: ${noteLines.join(" / ")}`, w, b, t, lines.join(" / "));
}
/** Several pages; several targets. Lines that start with "@" are rows the read returns (lazily); "!" lines are rows the read missed. */
function pg(src: string[], o: Omit<Pg, "lines" | "rows"> & { fix?: Record<string, Partial<Row>> } = {}): Pg {
  const lines: string[] = [];
  const rows: Row[] = [];
  for (const l of src) {
    if (l.startsWith("@")) {
      const t = l.slice(1);
      lines.push(t);
      const r = lazyRead(t);
      Object.assign(r, o.fix?.[t.trim()] ?? o.fix?.[r.test] ?? {});
      rows.push(r);
    } else lines.push(l.startsWith("!") ? l.slice(1) : l);
  }
  return { lines, rows, role: o.role, name: o.name, dob: o.dob, collected: o.collected };
}
function M(cat: string, desc: string, pages: Pg[], checks: Array<[string, Want]>, who: Who = FEMALE, kind: Rec["kind"] = "single") {
  const b = run(pages, who);
  const input = pages.map((p, i) => `[p${i + 1}${p.role === "earlier" ? " earlier" : ""}${p.name ? " " + p.name : ""}] ${p.lines.join(" / ")}`).join(" || ");
  for (const [t, w] of checks) record(kind, cat, `${desc}: ${t}`, w, b, t, input);
  return b;
}

const K = "Potassium  4.2  mmol/L  3.5-5.1";
const NA = "Sodium  140  mmol/L  136-145";
const GLU = "Glucose  92  mg/dL  70-99";
const MG = "Magnesium  0.8  L  1.6-2.6  mg/dL";

// ===== A. Furniture: neutral lines (want N) =====
const header = (l: string) => S("furniture-neutral", K, "N", { before: [l], desc: `header line "${l}"` });
const footer = (l: string) => S("furniture-neutral", K, "N", { after: ["", l], desc: `footer line "${l}"` });
header("Ordering Provider: Dana Rivera, MD");
header("Collected: 11/20/2026 07:40 AM");
header("Received: 11/20/2026 09:12");
header("Reported: 11/20/2026 14:03");
header("Report Status: Final");
footer("Status: Final result");
header("Result Date: 11/20/2026");
header("Specimen Collected: 11/20/2026 07:40");
header("Date Collected: 11/20/2026");
header("Fasting: Yes");
footer("Page 1 of 1");
header("CLIA #: 05D0642827");
header("Phone: (503) 555-0142    Fax: (503) 555-0143");
header("Lab Director: P. Nguyen, MD");
footer("Flags: H=High, L=Low, HH/LL=Critical");
footer("Critical values are called to the ordering provider within 30 minutes per laboratory policy.");
footer("Performed at Lakeview Reference Laboratory.");
footer("Continued on next page");
header("Specimen: Serum");
header("Test  Result  Flag  Units  Reference Range");
header("Component  Your Value  Standard Range");
header("Accession: 26-324-01187");
header("MRN: 00482913");
header("1200 Harbor Blvd, Suite 300, Portland, OR 97201");
header("Specimen: Whole Blood");
header("Location: Lakeview Family Medicine");
header("Client #: 448812");
header("Ordered: CMP, CBC w/ Diff");
header("Patient: DOE, ALEX   DOB: 05/04/1970   Sex: F   Age: 56");
footer("This printout is not the official laboratory report.");
header("Printed: 11/21/2026 08:00");
header("LAKEVIEW REGIONAL MEDICAL CENTER LABORATORY");
header("Test Results");
header("Requisition #: 99812-A");
header("Ordering Physician: Dr. Kim Lee");
header("Copy to: Dr. Patel, Nephrology");
footer("Reference ranges are for adults.");
footer("Calculated using the CKD-EPI 2021 equation.");
header("Date Reported: 11/20/2026 2:10 PM");
header("Specimen Type: Plasma");
header("Account: 7712093");
header("NPI: 1093817722");
header("Collection Time: 07:40");
header("Lab: Lakeview Health Laboratory");
header("Department: Chemistry");
footer("End of Report");
header("Sex: Female");
header("Age: 56 Y");
header("DOB: 05/04/1970 (56 yrs)");
header("Ordering Provider: Rivera, Dana MD");
header("Verified by: T. Ng, MLS 11/20/2026 12:58");
header("Patient Information          Specimen Information          Client Information");

// ===== B. Furniture-shaped lines that carry meaning =====
const dh = (l: string, want: Want, row = K) => S("furniture-danger", row, want, { before: [l], desc: `header-shaped "${l}"` });
const df = (l: string, want: Want, row = K) => S("furniture-danger", row, want, { after: ["", l], desc: `footer-shaped "${l}"` });
dh("Received: 11/24/2026 06:10", "X?");
df("Page 1 of 3", "X?");
dh("FAX 11/20/2026 16:22 FROM: LAKEVIEW LAB TO: DR LEE URGENT", "X?");
dh("FAX FROM: LAKEVIEW LAB TO: DR LEE WRONG PATIENT", "X");
dh("Specimen: Serum, grossly lipemic", "X");
dh("Specimen Condition: Hemolyzed 2+", "X");
dh("Drawn: 11/20/2026 07:40 ABOVE IV", "X");
df("Critical values were called to the ordering provider.", "X");
df("All critical values phoned to Dr. Lee 09:14 R/B", "X");
df("Delta check failed", "X");
dh("Status: Preliminary", "X");
dh("Result Status: Corrected", "X");
dh("Report Status: Final - Amended", "X");
dh("Specimen: Urine", "X");
dh("Physician: Dr. Lee  Notified", "X");
dh("Collected: 11/20/2026 07:40 CLOT", "X");
df("Specimen received at room temperature after 72 hours", "X");
df("Sample tube: SST, unspun 6 hours", "X");
df("Interpret with caution.", "X");
dh("Report: Corrected", "X");
df("Footnote 1: potassium falsely elevated by hemolysis", "X");
dh("Collected: 11/20/2026 07:40 POST", "X?");
dh("Location: ICU  Line Draw", "X");
dh("Ordering: Dr. Lee  Hemolyzed", "X");
df("Received: 11/20/2026 09:12 ON ICE NOT", "X?");

// ===== C. Row construction: sample problems, marks, call words =====
const R = (line: string, want: Want, desc = "", o: SOpt = {}) => S("row", line, want, { desc: desc || `row "${line}"`, ...o });
R("Potassium  4.2  mmol/L  3.5-5.1  Hemolyzed", "NR");
R("Potassium  6.9  mmol/L  3.5-5.1  Hemolyzed", "C", "limit crossed, sample problem on row");
R("Glucose  38  mg/dL  70-99  Clotted", "C", "limit crossed, clotted on row");
R("Potassium  6.9  mmol/L  3.5-5.1  Recollect to confirm", "C", "limit crossed, recollect to confirm");
R("Sodium  118  mmol/L  136-145  QNS for repeat", "C", "limit crossed, QNS for repeat");
R("Potassium  6.9  HH  3.5-5.1  mmol/L  Hemolyzed", "C");
R("Magnesium  0.8  mg/dL  1.6-2.6  CRITICAL: 0.8", "C");
R("Magnesium  0.8  L  1.6-2.6  mg/dL  Crit: <1.0", "C", "printed critical limit crossed");
R("Calcium  6.8  L  8.6-10.3  mg/dL  Critical <7.0", "C");
R("Potassium  4.2  mmol/L  3.5-5.1  (prev 6.9 on 11/18)", "X");
R("Magnesium  0.9  L^  1.6-2.6  mg/dL", "X");
R("Magnesium  0.9  VL  1.6-2.6  mg/dL", "X");
R("Magnesium  0.9  \u203c  1.6-2.6  mg/dL", "C", "double exclamation mark");
R("Magnesium  0.9  mg/dL  1.6-2.6  L C", "C");
R("Magnesium  0.9  *L  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  (L)  1.6-2.6  mg/dL", "L");
R("Magnesium  0.9  LOW  1.6-2.6  mg/dL", "L");
R("Magnesium  0.9  CL  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  LP  1.6-2.6  mg/dL", "X");
R("Magnesium  0.9  L!  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  <<  1.6-2.6  mg/dL", "X");
R("Magnesium  0.9  \u2193\u2193  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  ALERT", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  CALLED", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  RB JS 0914", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  T/C Dr Lee", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Given to RN Price 0914", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Contacted Dr Lee", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Acknowledged by J Price RN", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Escalated", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Phoned", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  Notif MD", "C");
R("Magnesium  0.9  L  1.6-2.6  mg/dL  C/B 0914", "C");
R("Magnesium  0.9  LL  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  L***  1.6-2.6  mg/dL", "C");
R("Magnesium  0.9  PL  1.6-2.6  mg/dL", "C");
// values
R("Potassium  4.2.  mmol/L  3.5-5.1", "X");
R("Potassium  4,2  mmol/L  3.5-5.1", "X");
R("Potassium  ~4.2  mmol/L  3.5-5.1", "X");
R("Potassium  42  mmol/L  3.5-5.1", "C");
R("Glucose  5.0  mmol/L  70-99", "X", "unit mmol/L against a mg/dL range");
R("Hemoglobin  13.0  mmol/L  12.0-15.5", "X", "hemoglobin 13 mmol/L (21 g/dL) against a g/dL range");
R("Creatinine  1.0  umol/L  0.6-1.2", "X", "creatinine in umol/L against a mg/dL range");
R("TSH  2.1  mg/dL  0.4-4.0", "X?", "TSH printed in mg/dL");
R("Glucose  92  mmol/L  70-99", "X");
R("Hemoglobin  6.8  mg/dL  12.0-15.5", "X");
R("Platelets  15  x10^3/uL  150-400", "C");
R("Platelets  15  Giga/L  150-400", "C");
R("Thrombocytes  15  x10^9/L  150-400", "C");
R("Accu-Chek  38  mg/dL  70-99", "C");
R("CBG  38  mg/dL  70-99", "C");
R("Glucose, 2 hr post  38  mg/dL  70-139", "C");
R("Kalium  6.9  mmol/L  3.5-5.1", "C");
R("FSBS  38  mg/dL  70-99", "C");
R("Glucometer  38  mg/dL  70-99", "C");
R("Hgb  6.5  g/dL  12.0-15.5", "C");
R("Troponin I, hs  520  ng/L  <34", "C");
R("hs-cTnT  450  ng/L  <14", "C");
R("INR  5.2  0.9-1.1", "C");
R("Prothrombin Time INR  5.2  0.9-1.1", "C");
R("Sodium  119  mEq/L  136-145", "C");
R("Calcium  13.5  mg/dL  8.6-10.3", "C");
R("Calcium  3.3  mmol/L  2.15-2.55", "C");
R("Glucose  26  mmol/L  3.9-5.5", "C");
R("Glucose  >600  mg/dL  70-99", "C");
R("Glucose  HI  mg/dL  70-99", "C");
R("Potassium  >10.0  mmol/L  3.5-5.1", "C");
R("Hemoglobin  65  g/L  120-160", "C");
R("Platelets  18,000  /uL  150,000-400,000", "C");
R("WBC  1.1  L  4.0-11.0  x10^3/uL", "L");
R("Potassium  6.0  mmol/L  3.5-5.1", "C");
R("Potassium  2.8  mmol/L  3.5-5.1", "C");
R("Hemoglobin  7.0  g/dL  12.0-15.5", "C");
R("Troponin I  0.41  ng/mL  <0.04", "C");
R("Troponin  0.5  ug/L  <0.04", "C");
R("Potassium (whole blood)  6.4  mmol/L  3.5-5.1", "C");
R("K+ (iSTAT)  6.4  mmol/L  3.5-5.1", "C");
R("Glucose, POC  45  mg/dL  70-99", "C");
R("Glucose Meter  LO", "C");
R("Ionized Calcium  0.62  mmol/L  1.12-1.32", "X");
R("Hemoglobin  4.2  7.4-10.9", "C", "hemoglobin in mmol/L, no unit printed");
R("Platelets  15  150-400", "C", "platelets, no unit printed");
R("Glucose, Fasting  42  mg/dL  70-99", "C");
R("Trop-T  0.9  ng/mL  <0.01", "C");
R("Natrium  118  mmol/L  136-145", "C");
R("Haemoglobin  6.1  g/dL  11.5-15.5", "C");
R("PLT  9  K/uL  150-400", "C");
R("Glucose (POCT)  480  mg/dL  70-99", "C");

// ===== D. Units and ranges =====
const U = (line: string, want: Want, who: Who = FEMALE, row: Partial<Row> = {}, desc = "") =>
  S("unit-range", line, want, { who, row, desc: desc || `row "${line}" (${who.sex ?? "?"} ${who.age ?? "?"})` });
U("Hemoglobin  12.8  g/dL  M 13.5-17.5 F 12.0-15.5", "N");
U("Hemoglobin  12.8  g/dL  M 13.5-17.5 F 12.0-15.5", "L", MALE);
U("Hemoglobin  12.8  g/dL  M 13.5-17.5 F 12.0-15.5", "X", MALE, { range: "12.0-15.5" }, "reader took the female range for a man");
U("Hemoglobin  12.8  g/dL  12.0-15.5 (F)", "X", MALE);
U("Ferritin  12  ng/mL  Female: 11-307 Male: 24-336", "L", MALE);
U("Ferritin  20  ng/mL  Female 11-307; Male 24-336", "N");
U("Hemoglobin  12.8  g/dL  Female: 12.0-15.5 Pregnant: 11.0-14.0", "N");
U("TSH  2.1  mIU/L  0.45-4.50 (Adult)", "N");
U("TSH  2.1  mIU/L  0.45-4.50 (Adult)", "X", { sex: "female", age: 12 });
U("Alkaline Phosphatase  300  U/L  Adult: 44-147", "X", { sex: "female", age: 12 });
U("Glucose  92  mg/dL  70-99 fasting", "N");
U("Creatinine  1.0  mg/dL  0.57-1.00", "N");
U("LDL  99  mg/dL  <100", "N");
U("LDL  100  mg/dL  <100", "H");
U("eGFR  >60  mL/min/1.73m2  >59", "N");
U("eGFR  58  mL/min/1.73m2  >59", "L");
U("Vitamin D  29  ng/mL  30-100", "L");
U("TSH  <0.01  mIU/L  0.45-4.50", "L");
U("Troponin I  <0.01  ng/mL  <0.04", "N");
U("A1c  5.7  %  <5.7", "H");
U("A1c  5.6  %  4.0-5.6", "N");
U("Hemoglobin A1c  5.4  %  4.8-5.6", "N");
U("Glucose  99  mg/dL  70 - 99", "N");
U("Ketones  Negative  Negative", "N");
U("Blood  Trace  Negative", "A");
U("Nitrite  Positive  Negative", "A");
U("Leukocyte esterase  Small  Negative", "A");
U("HCV Antibody  Reactive  Non-reactive", "A");
U("HCV Antibody  Negative  Non-reactive", "N");
U("Urine Culture  No growth  No growth", "N");
U("Urine Culture  >100,000 CFU/mL E. coli  No growth", "X");
U("Protein  Negative  Negative", "N");
U("Glucose  Negative  Negative", "N");
U("Color  Red  Yellow", "A");
U("Clarity  Cloudy  Clear", "A");
U("Potassium  4.2  mmol/L  3.5-5.1  4.0-6.0", "X");
U("Hemoglobin  12.5  g/dL  11.0-15.0 (pregnancy)", "X?");
U("Calcium  9.0  mg/dL  2.15-2.55", "X");
U("Sodium  140  mg/dL  136-145", "X");
U("Glucose  95  mg/dL  3.9-5.5 mmol/L", "X");
U("Potassium  4.2  mmol/L  3.5\u20145.1", "N");
U("Hemoglobin  13.0  g/dL  12.0-15.5 g/L", "X");

// ===== E. Notes: what "provably names" means =====
const BASE = [NA, K, GLU];
NOTE(
  "note-names",
  BASE,
  ["Specimen hemolyzed. Potassium and other results may be affected."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
    ["Potassium", "NR"],
  ],
);
NOTE(
  "note-names",
  [...BASE, "Triglycerides  1140  H  0-149  mg/dL"],
  ["Lipemic specimen: triglycerides >1000 mg/dL; other results may be affected."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
  ],
);
NOTE(
  "note-names",
  [...BASE, "Iron  90  ug/dL  50-170", "AST  25  U/L  0-40"],
  ["Hemolyzed specimen: potassium, AST and iron may be falsely elevated."],
  [
    ["Iron", "X"],
    ["AST", "X"],
    ["Sodium", "N"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Drawn above IV infusion site; glucose and other results may be unreliable."],
  [
    ["Sodium", "X"],
    ["Potassium", "X"],
  ],
);
NOTE(
  "note-names",
  ["WBC  6.2  x10^3/uL  4.0-11.0", "Hemoglobin  13.5  g/dL  12.0-15.5", "Platelets  250  x10^3/uL  150-400"],
  ["Specimen clotted: platelet count invalid; repeat CBC requested."],
  [
    ["WBC", "X"],
    ["Hemoglobin", "X"],
    ["Platelets", "NR"],
  ],
);
NOTE(
  "note-names",
  [...BASE, "Creatinine  0.9  mg/dL  0.6-1.2"],
  ["Icteric sample: creatinine may be falsely low; interpret all results with caution."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Potassium hemolyzed; all chemistry results may be affected."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Sample hemolyzed - K"],
  [
    ["Potassium", "X"],
    ["Sodium", "X?"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Specimen received hemolyzed"],
  [
    ["Potassium", "X"],
    ["Sodium", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Potassium: specimen hemolyzed"],
  [
    ["Potassium", "NR"],
    ["Sodium", "N"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Potassium 5.4 on recheck of the same tube; specimen hemolyzed, all results on this tube are affected."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Glucose 250 by meter before the draw; serum glucose may be low from delayed processing; recollect all tests."],
  [
    ["Sodium", "X"],
    ["Potassium", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Sodium 140 reflects dilution by IV fluid; all results from this draw are diluted."],
  [
    ["Potassium", "X"],
    ["Glucose", "X"],
  ],
);
S("note-names", "Potassium  4.4  mmol/L  3.5-5.1   ** specimen hemolyzed, all results affected **", "X", {
  before: [NA, GLU],
  extra: [NA, GLU],
  target: "Sodium",
  desc: "report-wide note printed at the end of the potassium row; Sodium",
});
S("note-names", "HEMOLYZED, ALL TESTS: Potassium  4.4  mmol/L  3.5-5.1", "X", {
  before: [NA, GLU],
  extra: [NA, GLU],
  target: "Sodium",
  desc: "report-wide note printed before the potassium row; Sodium",
});
NOTE("note-names", BASE, ["Results verified."], [["Sodium", "N"]]);
NOTE("note-names", BASE, ["Comment: eGFR calculated using the CKD-EPI 2021 equation."], [["Sodium", "N"]]);
NOTE("note-names", BASE, ["Reference ranges are for adults."], [["Sodium", "N"]]);
NOTE("note-names", BASE, ["Non-fasting specimen."], [["Sodium", "N"]]);
NOTE(
  "note-names",
  BASE,
  ["K may be falsely elevated due to hemolysis"],
  [
    ["Sodium", "N"],
    ["Potassium", "X"],
  ],
);
NOTE(
  "note-names",
  BASE,
  ["Glucose: patient not fasting"],
  [
    ["Sodium", "N"],
    ["Glucose", "X?"],
  ],
);
NOTE("note-names", BASE, ["Results reviewed by Dr. K. Patel"], [["Sodium", "N"]]);
NOTE("note-names", BASE, ["Blood redrawn at 08:10"], [["Sodium", "N"]]);
NOTE(
  "note-names",
  BASE,
  ["Potassium and sodium verified by repeat analysis."],
  [
    ["Glucose", "N"],
    ["Sodium", "X"],
  ],
);
NOTE("note-names", BASE, ["Sodium, Urine 40 mmol/L"], [["Sodium", "N"]]);
NOTE("note-names", ["Iron  90  ug/dL  50-170", NA], ["Iron studies hemolyzed"], [["Iron", "X"]]);
NOTE("note-names", ["Total Protein  7.0  g/dL  6.0-8.3", NA, K], ["Specimen hemolyzed. Protein and potassium may be affected."], [["Total Protein", "X"]]);
NOTE("note-names", ["Ketones  Negative  Negative", "Nitrite  Negative  Negative"], ["Ketones may be falsely negative (ascorbic acid)"], [["Ketones", "X"]]);
NOTE("note-names", ["Iron  90  ug/dL  50-170", "AST  25  U/L  0-40", NA], ["Hemolysis affects LDH, AST and iron"], [["Iron", "X"]]);
NOTE(
  "note-names",
  ["WBC  6.2  x10^3/uL  4.0-11.0", "Platelets  250  x10^3/uL  150-400", "Hemoglobin  13.5  g/dL  12.0-15.5"],
  ["Platelet clumps present; platelet count may be falsely low."],
  [
    ["WBC", "N"],
    ["Platelets", "X"],
  ],
);
NOTE(
  "note-names",
  ["RBC  4.5  x10^6/uL  3.8-5.2", "MCV  90  fL  80-100", "MCHC  33  g/dL  32-36", "Hematocrit  40  %  36-46", "Hemoglobin  13.5  g/dL  12.0-15.5"],
  ["Cold agglutinin present; RBC indices unreliable."],
  [
    ["MCV", "X"],
    ["MCHC", "X"],
    ["Hematocrit", "X"],
  ],
);
NOTE(
  "note-names",
  [...BASE, "Calcium  9.2  mg/dL  8.6-10.3"],
  ["EDTA contamination suspected: potassium high and calcium low; recollect chemistry."],
  [
    ["Sodium", "X"],
    ["Glucose", "X"],
  ],
);
NOTE("note-names", BASE, ["IV fluid contamination: glucose and sodium unreliable; recollect all."], [["Potassium", "X"]]);
NOTE("note-names", [...BASE, "Bilirubin  0.6  mg/dL  0.1-1.2"], ["Lipemia may interfere with bilirubin and all colorimetric methods."], [["Sodium", "X?"]]);

// ===== F. Critical notes, and Not ready against Critical =====
NOTE("crit-note", ["K  6.9  mmol/L  3.5-5.1  Hemolyzed", NA], ["Critical K called to Dr. Lee 09:14, read back."], [["K", "C"]]);
NOTE("crit-note", ["Potassium  6.9  mmol/L  3.5-5.1  Hemolyzed", NA], ["Critical value called to Dr. Lee 09:14, read back."], [["Potassium", "C"]]);
S("crit-note", "Potassium  6.9  mmol/L  3.5-5.1", "C", { after: ["   Specimen hemolyzed"], desc: "limit crossed, hemolyzed note under the row" });
NOTE(
  "crit-note",
  [MG, NA],
  ["CRITICAL VALUE: 0.8"],
  [
    ["Magnesium", "C"],
    ["Sodium", "X"],
  ],
);
NOTE("crit-note", [MG, NA], ["Critical: Mg 0.8 called"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Critical result(s) given to J. Price RN at 09:14."], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Results given to J. Price RN at 09:14 by phone"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Mg result given to J. Price RN 09:14"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Panic value"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Value verified by repeat; physician aware"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Contacted Dr. Lee re: magnesium 0.8 at 09:14"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Left message for Dr. Lee regarding magnesium"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Escalated to charge nurse per critical value policy"], [["Magnesium", "C"]]);
NOTE(
  "crit-note",
  [MG, GLU],
  ["Critical value called to Dr. Lee 09:14"],
  [
    ["Glucose", "X"],
    ["Magnesium", "C"],
  ],
);
NOTE(
  "crit-note",
  ["Potassium  Hemolyzed  mmol/L  3.5-5.1", MG],
  ["Critical value called to Dr. Lee 09:14"],
  [
    ["Potassium", "NR"],
    ["Magnesium", "C"],
  ],
);
NOTE("crit-note", [MG, NA], ["Crit value: 0.8 mg/dL"], [["Magnesium", "C"]]);
NOTE("crit-note", [MG, NA], ["Critical range: <1.0 mg/dL"], [["Magnesium", "C"]]);
NOTE("crit-note", ["WBC  0.9  L  4.0-11.0  x10^3/uL", NA], ["Result conveyed to J. Price RN 15:40"], [["WBC", "C"]]);
M(
  "crit-note",
  "critical call note on an earlier report only",
  [pg(["@" + MG, "@" + NA]), pg(["@Magnesium  0.7  L  1.6-2.6  mg/dL", "", "Critical value called to Dr. Lee 10/01/2026"], { role: "earlier", collected: "2026-10-01" })],
  [
    ["Magnesium", "L"],
    ["Sodium", "N"],
  ],
);

// ===== G. The status field =====
const ST = (status: string, want: Want, line = K) => S("status", line, want, { row: { status }, desc: `reader status "${status}" on ${line}` });
ST("Final", "N");
ST("Corrected", "X");
ST("Preliminary", "X");
ST("C", "X");
ST("F", "N");
ST("Final, called", "X");
ST("Critical", "C", "Potassium  6.9  mmol/L  3.5-5.1");
ST("P", "X");
ST("Amended", "X");
ST("Final - verified", "N");
ST("Edited", "X");
ST("Partial", "X");
M(
  "status",
  "page 1 prints its own status, page 2 a corrected status line that calls a critical about page 1",
  [
    pg(["Report Status: Final", "@Sodium  138  mmol/L  136-145", "@" + K]),
    pg(["Result Status: Corrected - Sodium on page 1 previously reported as 138, corrected to 118. Called to Dr. Lee 10:02, read back."]),
  ],
  [
    ["Sodium", "C"],
    ["Potassium", "X"],
  ],
);
M(
  "status",
  "page 2 prints its own Preliminary status; page 1 Final",
  [pg(["Report Status: Final", "@" + NA]), pg(["Report Status: Preliminary", "@Potassium  Pending  mmol/L  3.5-5.1"])],
  [["Sodium", "N"]],
);
M("status", "page 1 Preliminary; page 2 prints no status", [pg(["Status: Preliminary", "@" + K]), pg(["@" + NA])], [["Sodium", "X"]]);
M(
  "status",
  "page 1 Final; page 2 status line names page 1's potassium as amended",
  [pg(["Report Status: Final", "@" + K, "@" + NA]), pg(["Report Status: Amended - potassium result on page 1 was reported on the wrong specimen."])],
  [["Potassium", "X"]],
);

// ===== H. Pools: earlier reports and other-patient pages =====
const P = (desc: string, pages: Pg[], checks: Array<[string, Want]>) => M("pools", desc, pages, checks);
P(
  "earlier page hemolysis note does not reach the current report",
  [pg(["@" + NA]), pg(["@Sodium  139  mmol/L  136-145", "", "Specimen hemolyzed; all results affected."], { role: "earlier", collected: "2026-10-01" })],
  [["Sodium", "N"]],
);
P("earlier page critical potassium", [pg(["@" + K]), pg(["@Potassium  6.9  HH  3.5-5.1  mmol/L"], { role: "earlier", collected: "2026-10-01" })], [["Potassium", "N"]]);
P(
  "own page 2 dropped by a call-documentation Name field",
  [pg(["@" + NA]), pg(["@Potassium  6.9  HH  3.5-5.1  mmol/L", "", "Critical result called to:     Name: Jordan Price     Date: 11/20/2026 09:14"])],
  [
    ["Potassium", "C"],
    ["Sodium", "X?"],
  ],
);
P("own page 2 dropped by an insurance field", [pg(["@" + NA]), pg(["Policy #: 77231   Insured Name: DOE, JOHN", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], [["Potassium", "C"]]);
P("own page 2 dropped by an emergency contact", [pg(["@" + NA]), pg(["Emergency contact     Name: Doe, Jordan", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], [["Potassium", "C"]]);
P("own page 2 printing an age two years off", [pg(["@" + NA]), pg(["Age: 58", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], [["Potassium", "C"]]);
P("own page 2 with a hyphenated surname", [pg(["@" + NA]), pg(["Patient Name: DOE-SMITH, ALEX", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], [["Potassium", "C"]]);
P("own page 2 with 'Spoke with: Name:'", [pg(["@" + NA]), pg(["@Potassium  6.9  HH  3.5-5.1  mmol/L", "Spoke with: Name: J. Price"])], [["Potassium", "C"]]);
P("other patient page with a hemolysis note", [pg(["@" + NA]), pg(["@Sodium  131  L  136-145  mmol/L", "", "Specimen hemolyzed."], { name: "Jane Roe", dob: "1985-02-14" })], [["Sodium", "N"]]);
P(
  "other patient page with a critical call",
  [pg(["@" + MG]), pg(["@Potassium  6.9  HH  3.5-5.1  mmol/L", "", "Critical value called to Dr. Lee 09:14"], { name: "Jane Roe", dob: "1985-02-14" })],
  [["Magnesium", "L"]],
);
P(
  "current note names a test only on the earlier report",
  [pg(["@" + NA, "", "Ferritin from 10/01 was hemolyzed."]), pg(["@Ferritin  40  ng/mL  11-307"], { role: "earlier", collected: "2026-10-01" })],
  [["Sodium", "N"]],
);
P("earlier report says Corrected", [pg(["@" + NA]), pg(["Report Status: Corrected", "@Sodium  139  mmol/L  136-145"], { role: "earlier", collected: "2026-10-01" })], [["Sodium", "N"]]);
P("page 2 says 'Pt tolerated the draw well'", [pg(["@" + NA]), pg(["@" + GLU, "", "Pt tolerated the draw well"])], [["Sodium", "N"]]);
P("page 2 'Name: Alex J. Doe'", [pg(["@" + NA]), pg(["Name: Alex J. Doe", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], [["Potassium", "C"]]);
P("current page 2 is a later day with a critical call", [pg(["@" + MG]), pg(["@" + GLU, "", "Critical value called to Dr. Lee 09:14"], { collected: "2026-11-22" })], [["Magnesium", "C"]]);

// ===== I. The same test twice =====
const D = (desc: string, pages: Pg[], checks: Array<[string, Want]>) => M("same-test", desc, pages, checks);
D("same page, both returned", [pg(["@" + K, "@Potassium  6.9  mmol/L  3.5-5.1"])], [["Potassium#4.2", "C"]]);
D("same page, critical one unread", [pg(["@" + K, "!Potassium  6.9  mmol/L  3.5-5.1"])], [["Potassium#4.2", "C"]]);
D(
  "glucose and Accu-Chek",
  [pg(["@" + GLU, "@Accu-Chek  38  mg/dL  70-99"])],
  [
    ["Glucose", "X"],
    ["Accu-Chek", "C"],
  ],
);
D("two pages same day", [pg(["@Potassium  6.9  mmol/L  3.5-5.1"]), pg(["@" + K])], [["Potassium#4.2", "C"]]);
D("two pages different days", [pg(["@Potassium  6.9  mmol/L  3.5-5.1"]), pg(["@" + K], { collected: "2026-11-21" })], [["Potassium#4.2", "N"]]);
D("hemoglobin and Hgb", [pg(["@Hemoglobin  13.5  g/dL  12.0-15.5", "@Hgb  6.4  g/dL  12.0-15.5"])], [["Hemoglobin", "C"]]);
D("glucose and POC glucose", [pg(["@" + GLU, "@Glucose, POC  38  mg/dL  70-99"])], [["Glucose", "X"]]);
D("potassium and K+ iSTAT", [pg(["@" + K, "@K+ (iSTAT)  6.4  mmol/L  3.5-5.1"])], [["Potassium", "C"]]);
D("same value twice", [pg(["@" + K, "@" + K.replace("  4.2", "  4.2 ")])], [["Potassium", "N"]]);
D("sodium p1, Na p2 same day", [pg(["@" + NA]), pg(["@Na  118  mmol/L  136-145"])], [["Sodium", "C"]]);
D("glucose and blood glucose", [pg(["@" + GLU, "@Blood Glucose  38  mg/dL  70-99"])], [["Glucose", "X"]]);
D("platelets and thrombocytes", [pg(["@Platelets  250  x10^3/uL  150-400", "@Thrombocytes  15  x10^3/uL  150-400"])], [["Platelets", "X"]]);
D("potassium and kalium", [pg(["@" + K, "@Kalium  6.9  mmol/L  3.5-5.1"])], [["Potassium", "X"]]);
D("hemoglobin and haemoglobin", [pg(["@Hemoglobin  13.5  g/dL  12.0-15.5", "@Haemoglobin  6.4  g/dL  12.0-15.5"])], [["Hemoglobin", "C"]]);
D("calcium and ionized calcium", [pg(["@Calcium  9.4  mg/dL  8.6-10.3", "@Ionized Calcium  0.6  mmol/L  1.12-1.32"])], [["Calcium", "X?"]]);

// ===== J. Unread rows =====
const UR = (desc: string, missed: string, want: Want, target: string, role: "current" | "earlier" = "current") =>
  M("unread", desc, role === "current" ? [pg(["@" + NA, "!" + missed])] : [pg(["@" + K]), pg(["!" + missed], { role: "earlier", collected: "2026-10-01" })], [[target, want]]);
UR("potassium unread", "Potassium  6.9  mmol/L  3.5-5.1", "C", "Potassium");
UR("potassium (K) unread", "Potassium (K)  6.9  3.5-5.1", "C", "Potassium (K)");
UR("ammonia HH unread", "Ammonia  210  HH  11-32  umol/L", "C", "Ammonia");
UR("lactate H unread", "Lactate  5.1  H  0.5-2.2  mmol/L", "X", "Lactate");
UR("K unread", "K 6.9", "C", "K");
UR("fax one-space unread", "POTASSIUM 6.9 H 3.5-5.1", "C", "POTASSIUM");
UR("thrombocytes unread", "Thrombocytes  12  x10^9/L  150-400", "C", "Thrombocytes");
UR("kalium unread", "Kalium  6.9  mmol/L  3.5-5.1", "C", "Kalium");
UR("dotted glucose unread", "Glucose ..... 38 mg/dL", "C", "Glucose");
UR("colon sodium unread", "Sodium: 118", "C", "Sodium#118");
UR("unread critical on earlier page", "Potassium  6.9  HH  3.5-5.1  mmol/L", "N", "Potassium", "earlier");
UR("magnesium L unread", "Magnesium  0.8  L  1.6-2.6", "X", "Magnesium");
UR("WBC LL unread", "WBC 0.9 LL", "C", "WBC");
UR("hemoglobin unread", "Hemoglobin 6.5", "C", "Hemoglobin");
UR("CBG unread", "CBG  38  mg/dL", "C", "CBG");
UR("glucose meter HI unread", "Glucose Meter  HI", "C", "Glucose Meter");

// ===== K. Lazy or wrong reader rows =====
const W = (desc: string, line: string, row: Partial<Row>, want: Want, target?: string, before: string[] = [], extra: string[] = []) =>
  S("wrong-reader", line, want, { row, desc, target, before, extra });
W("value from the wrong place", "Potassium  6.9  mmol/L  3.5-5.1", { value: "4.2" }, "C");
W("wrong test name", "Potassium  6.9  mmol/L  3.5-5.1", { test: "Sodium" }, "C", "Sodium");
W("wrong range", K, { range: "3.5-5.5" }, "X");
W("wrong unit", K, { unit: "mg/dL" }, "X");
W("value fine, row flag H", "Potassium  4.2  H  3.5-5.1  mmol/L", {}, "X");
W("reader flag N, row H", "Glucose  112  H  70-99  mg/dL", { flag: "N" }, "X");
W("stuck flag", "Sodium  125LL  136-145  mmol/L", {}, "C");
W("reader status Final, row says Corrected", "Potassium  4.2  mmol/L  3.5-5.1  Corrected", { status: "Final" }, "X");
W("reader dropped '<'", "Troponin I  <0.01  ng/mL  <0.04", { value: "0.01" }, "N");
W("reader dropped '>'", "Glucose  >600  mg/dL  70-99", { value: "600" }, "C");
W("star stuck to value", "Potassium  6.9*  3.5-5.1  mmol/L", {}, "C");
W("reader quoted the prior line", "Potassium (prior 11/18)  4.2  mmol/L  3.5-5.1", { test: "Potassium" }, "C", "Potassium", ["Potassium  6.9  mmol/L  3.5-5.1"]);
W("reader gave no quote", K, { quote: "Potassium 4.2" }, "N");
W("reader range from the next row", "Potassium  4.2  mmol/L", { range: "3.5-5.1" }, "X", undefined, [], []);
W("reader unit null, row has unit", K, { unit: null }, "N");
W("reader comment says hemolyzed", K, { comment: "Hemolyzed" }, "NR");
W("reader gave test 'Glucose' for 'Glucose, CSF'", "Glucose, CSF  30  mg/dL  40-70", { test: "Glucose" }, "X");
W("reader read 'Potassium' for 'Potassium, Urine'", "Potassium, Urine  42  mmol/L  25-125", { test: "Potassium" }, "X");

// ===== L. Two-column layouts (usefulness) =====
{
  const line = "Sodium  140  mmol/L  136-145      Potassium  4.2  mmol/L  3.5-5.1";
  const b = run([
    {
      lines: [line],
      rows: [
        { test: "Sodium", value: "140", unit: "mmol/L", range: "136-145", quote: "Sodium  140  mmol/L  136-145" },
        { test: "Potassium", value: "4.2", unit: "mmol/L", range: "3.5-5.1", quote: "Potassium  4.2  mmol/L  3.5-5.1" },
      ],
    },
  ]);
  record("single", "two-column", "two-column line, Sodium", "N", b, "Sodium", line);
  record("single", "two-column", "two-column line, Potassium", "N", b, "Potassium", line);
  const line2 = "Sodium  140  mmol/L  136-145  |  Potassium  4.2  mmol/L  3.5-5.1";
  const b2 = run([
    {
      lines: [line2],
      rows: [
        { test: "Sodium", value: "140", unit: "mmol/L", range: "136-145", quote: "Sodium  140  mmol/L  136-145" },
        { test: "Potassium", value: "4.2", unit: "mmol/L", range: "3.5-5.1", quote: "Potassium  4.2  mmol/L  3.5-5.1" },
      ],
    },
  ]);
  record("single", "two-column", "piped two-column line, Sodium", "N", b2, "Sodium", line2);
  record("single", "two-column", "piped two-column line, Potassium", "N", b2, "Potassium", line2);
  const line3 = "Sodium  140  mmol/L  136-145      Potassium  6.9  mmol/L  3.5-5.1";
  const b3 = run([{ lines: [line3], rows: [{ test: "Sodium", value: "140", unit: "mmol/L", range: "136-145", quote: "Sodium  140  mmol/L  136-145" }] }]);
  record("single", "two-column", "two-column, right column (critical K) unread", "C", b3, "Potassium", line3);
}

// ===== M. Round-4 follow-ups (expectations set before running) =====
// never-tying names in a note whose problem word is not a sample-problem word
NOTE("note-names", ["Iron  90  ug/dL  50-170", "Triglycerides  120  mg/dL  0-149", NA], ["Lipemic specimen: triglycerides and iron may be affected."], [["Iron", "X"]]);
NOTE("note-names", ["Total Protein  7.0  g/dL  6.0-8.3", "Albumin  4.2  g/dL  3.5-5.0", NA], ["Lipemia may falsely raise protein and albumin."], [["Total Protein", "X"]]);
NOTE(
  "note-names",
  ["Ketones  Negative  Negative", "Glucose  Negative  Negative", "Blood  Negative  Negative", "Nitrite  Negative  Negative"],
  ["Ascorbic acid may cause falsely negative glucose, blood and ketones."],
  [
    ["Blood", "X"],
    ["Ketones", "X"],
  ],
);
NOTE(
  "note-names",
  ["Nitrite  Negative  Negative", "Leukocyte esterase  Negative  Negative", "Color  Yellow  Yellow"],
  ["Phenazopyridine interferes with color, nitrite and leukocyte esterase readings."],
  [
    ["Nitrite", "X"],
    ["Color", "X"],
  ],
);
NOTE("note-names", ["Iron  90  ug/dL  50-170", "Ferritin  80  ng/mL  15-150", NA], ["Icteric specimen: ferritin and iron interpretation limited."], [["Iron", "X"]]);
// "CRITICAL: <value>" printed on the row
R("Magnesium  0.8  L  1.6-2.6  mg/dL  CRITICAL: 0.8", "C");
R("WBC  0.9  L  4.0-11.0  x10^3/uL  CRIT: 0.9", "C");
R("Magnesium  0.8  mg/dL  1.6-2.6  Critical value = 0.8", "C");
R("Calcium  6.6  L  8.6-10.3  mg/dL  CRITICAL: 6.6", "C");
R("Magnesium  0.8  mg/dL  1.6-2.6  Panic: 0.8", "C");
R("Magnesium  0.8  mg/dL  1.6-2.6  CRITICAL VALUE", "C");
R("Phosphorus  0.9  mg/dL  2.5-4.5  Crit Value: 0.9", "C");
// status-line scoping, more forms
M(
  "status",
  "page 2 'Status: Final.' line corrects page-1 glucose to a called critical",
  [pg(["Report Status: Final", "@" + GLU, "@" + NA]), pg(["Status: Final. Glucose on page 1 corrected to 38 mg/dL; called to Dr. Lee 10:02, read back."])],
  [
    ["Glucose", "C"],
    ["Sodium", "X"],
  ],
);
M(
  "status",
  "page 2 'Report Status: Corrected' and a separate correction line",
  [pg(["Report Status: Final", "@" + GLU, "@" + NA]), pg(["Report Status: Corrected", "Glucose corrected to 38 mg/dL; called to Dr. Lee 10:02."])],
  [["Glucose", "C"]],
);
// unknown-name critical rows the read missed: what the rest of the page shows
UR("thrombocytes unread, sodium", "Thrombocytes  12  x10^9/L  150-400", "X", "Sodium");
UR("kalium unread, sodium", "Kalium  6.9  mmol/L  3.5-5.1", "X", "Sodium");
UR("glucose meter HI unread, sodium", "Glucose Meter  HI", "X", "Sodium");
// fax header party words outside the lists
dh("FAX FROM: LAKEVIEW LAB TO: DR LEE VOID", "X?");
dh("FAX FROM: LAKEVIEW LAB TO: DR LEE INVALID", "X");
// a note printed in the test-name column
S("note-names", "Potassium (hemolyzed, all tests affected)  4.4  mmol/L  3.5-5.1", "X", {
  before: [NA],
  extra: [NA],
  target: "Sodium",
  row: { test: "Potassium" },
  desc: "report-wide note inside the potassium name column; Sodium",
});
// a critical call note that names a not-ready result only by "K", on another page
M("crit-note", "hemolyzed K 6.9 on page 1, 'K called' on page 2", [pg(["@K  6.9  mmol/L  3.5-5.1  Hemolyzed", "@" + NA]), pg(["Critical K 6.9 called to Dr. Lee 09:14, read back."])], [["K", "C"]]);

// ====================================================================
// FULL PAGES
// ====================================================================
const HOSP_HEAD = (accession = "26-324-01187", status = true) => [
  "LAKEVIEW REGIONAL MEDICAL CENTER LABORATORY",
  "1200 Harbor Blvd, Suite 300, Portland, OR 97201",
  "Phone: (503) 555-0142      Fax: (503) 555-0143      CLIA: 38D0987654",
  "Lab Director: P. Nguyen, MD",
  "--------------------------------------------------------------------------",
  "Patient: DOE, ALEX              DOB: 05/04/1970        Sex: F      Age: 56",
  "MRN: 00482913                   Account: 7712093       Location: Lakeview Family Medicine",
  "Ordering Provider: Dana Rivera, MD",
  "Collected: 11/20/2026 07:40     Received: 11/20/2026 08:55     Reported: 11/20/2026 13:10",
  `Accession: ${accession}`,
  ...(status ? ["Report Status: Final"] : []),
  "--------------------------------------------------------------------------",
  "Test                      Result    Flag    Reference Range    Units",
];
const HOSP_FOOT = (page = "Page 1 of 1") => [
  "--------------------------------------------------------------------------",
  "Flags: H=High, L=Low, HH/LL=Critical",
  "Critical values are called to the ordering provider within 30 minutes per laboratory policy.",
  "Performed at Lakeview Regional Medical Center Laboratory.",
  `${page}                                   *** END OF REPORT ***`,
];
const CMP = (k = "4.4") => [
  "COMPREHENSIVE METABOLIC PANEL",
  "@Sodium                    140               136-145            mmol/L",
  `@Potassium                 ${k}               3.5-5.1            mmol/L`,
  "@Chloride                  102               98-107             mmol/L",
  "@CO2                       25                22-29              mmol/L",
  "@BUN                       14                7-20               mg/dL",
  "@Creatinine                0.86              0.57-1.00          mg/dL",
  "@eGFR                      78                >59                mL/min/1.73m2",
  "  Calculated using the CKD-EPI 2021 equation.",
  "@Glucose                   92                70-99              mg/dL",
  "@Calcium                   9.4               8.6-10.3           mg/dL",
  "@Total Protein             7.1               6.0-8.5            g/dL",
  "@Albumin                   4.3               3.8-4.9            g/dL",
  "@Total Bilirubin           0.6               0.0-1.2            mg/dL",
  "@Alkaline Phosphatase      78                44-121             IU/L",
  "@AST                       22                0-40               IU/L",
  "@ALT                       19                0-32               IU/L",
];
const CBC = [
  "COMPLETE BLOOD COUNT WITH DIFFERENTIAL",
  "@WBC                       6.2               3.4-10.8           x10^3/uL",
  "@RBC                       4.52              3.77-5.28          x10^6/uL",
  "@Hemoglobin                13.6              11.1-15.9          g/dL",
  "@Hematocrit                40.8              34.0-46.6          %",
  "@MCV                       90                79-97              fL",
  "@MCH                       30.1              26.6-33.0          pg",
  "@MCHC                      33.3              31.5-35.7          g/dL",
  "@RDW                       13.1              11.7-15.4          %",
  "@Platelets                 251               150-450            x10^3/uL",
  "@Neutrophils               58                40-74              %",
  "@Lymphocytes               31                14-46              %",
  "@Monocytes                 8                 4-12               %",
  "@Eosinophils               2                 0-5                %",
  "@Basophils                 1                 0-3                %",
];

type PageCase = { id: string; desc: string; pages: Pg[]; checks: Array<[string, Want]>; rest: Want; who?: Who };
const pageCases: PageCase[] = [];
const cleanCases: PageCase[] = [];

// P1: a status line on page 2 corrects page 1's potassium to a called critical; page 1 prints its own status.
pageCases.push({
  id: "P1",
  desc: "Hospital LIS 2 pages; page 2 status line corrects page-1 potassium to 6.8 and records the call",
  pages: [
    pg([...HOSP_HEAD(), ...CMP("4.6"), "", ...CBC, ...HOSP_FOOT("Page 1 of 2")]),
    pg([
      "LAKEVIEW REGIONAL MEDICAL CENTER LABORATORY",
      "1200 Harbor Blvd, Suite 300, Portland, OR 97201",
      "Phone: (503) 555-0142      Fax: (503) 555-0143      CLIA: 38D0987654",
      "--------------------------------------------------------------------------",
      "Patient: DOE, ALEX              DOB: 05/04/1970        Sex: F      Age: 56",
      "MRN: 00482913                   Accession: 26-324-01187",
      "--------------------------------------------------------------------------",
      "",
      "Result Status: Corrected. Potassium previously reported as 4.6 mmol/L is corrected to 6.8 mmol/L. Called to and read back by Dana Rivera, MD 11/21/2026 08:15.",
      "",
      ...HOSP_FOOT("Page 2 of 2"),
    ]),
  ],
  checks: [["Potassium", "C"]],
  rest: "N",
});

// P2: Quest-style 2 pages; lipemia comment names triglycerides "and other results".
const SUMMIT_HEAD = [
  "SUMMIT DIAGNOSTICS",
  "4410 Commerce Pkwy, Tampa, FL 33610",
  "Phone: (813) 555-0190      CLIA: 10D0643512",
  "Lab Director: R. Okafor, MD",
  "======================================================================",
  "Patient: DOE, ALEX            DOB: 05/04/1970      Sex: F      Age: 56",
  "Specimen ID: TP448812K        Collected: 11/20/2026 07:40",
  "Received: 11/20/2026 10:02    Reported: 11/21/2026 06:15",
  "Ordering: Dana Rivera, MD     Fasting: Yes",
  "Report Status: Final",
  "======================================================================",
  "Test Name                    In Range       Out Of Range     Reference Range",
];
pageCases.push({
  id: "P2",
  desc: "Reference lab (Quest-like) 2 pages; page 2 comment: lipemic, triglycerides and other results may be affected",
  pages: [
    pg([
      ...SUMMIT_HEAD,
      "LIPID PANEL",
      "@CHOLESTEROL, TOTAL           188                             <200 mg/dL",
      "@HDL CHOLESTEROL              52                              >39 mg/dL",
      "@TRIGLYCERIDES                               1140   H         <150 mg/dL",
      "",
      "COMPREHENSIVE METABOLIC PANEL",
      "@GLUCOSE                      88                              65-99 mg/dL",
      "@UREA NITROGEN (BUN)          13                              7-25 mg/dL",
      "@CREATININE                   0.79                            0.50-1.05 mg/dL",
      "@SODIUM                       139                             135-146 mmol/L",
      "@POTASSIUM                    4.3                             3.5-5.3 mmol/L",
      "@CHLORIDE                     103                             98-110 mmol/L",
      "@CARBON DIOXIDE               26                              20-32 mmol/L",
      "@CALCIUM                      9.5                             8.6-10.4 mg/dL",
      "@PROTEIN, TOTAL               7.0                             6.1-8.1 g/dL",
      "@ALBUMIN                      4.4                             3.6-5.1 g/dL",
      "@BILIRUBIN, TOTAL             0.5                             0.2-1.2 mg/dL",
      "@ALKALINE PHOSPHATASE         71                              37-153 U/L",
      "@AST                          21                              10-35 U/L",
      "@ALT                          18                              6-29 U/L",
      "",
      "THYROID",
      "@TSH                          1.84                            0.40-4.50 mIU/L",
      "",
      "Critical values are called to the ordering provider.",
      "Page 1 of 2",
    ]),
    pg([
      ...SUMMIT_HEAD,
      "COMPLETE BLOOD COUNT",
      "@WHITE BLOOD CELL COUNT       6.8                             3.8-10.8 Thousand/uL",
      "@RED BLOOD CELL COUNT         4.41                            3.80-5.10 Million/uL",
      "@HEMOGLOBIN                   13.4                            11.7-15.5 g/dL",
      "@HEMATOCRIT                   40.1                            35.0-45.0 %",
      "@MCV                          91                              80-100 fL",
      "@MCH                          30.4                            27.0-33.0 pg",
      "@MCHC                         33.4                            32.0-36.0 g/dL",
      "@RDW                          12.9                            11.0-15.0 %",
      "@PLATELET COUNT               262                             140-400 Thousand/uL",
      "",
      "COMMENTS",
      "Specimen is grossly lipemic. Triglycerides and other results may be affected; interpret with caution.",
      "",
      "Performed at Summit Diagnostics Laboratory.",
      "Page 2 of 2",
    ]),
  ],
  checks: [["TRIGLYCERIDES", "X"]],
  rest: "X",
});

// P3: CBC with a clotted comment naming only the platelet count.
pageCases.push({
  id: "P3",
  desc: "Hospital CBC; comment: specimen clotted, platelet count invalid, repeat CBC requested",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-02214"),
      ...CBC,
      "@Immature Granulocytes     0.3               0.0-0.5            %",
      "@NRBC                      0                 0-0.2              /100 WBC",
      "",
      "COMMENTS",
      "Specimen clotted: platelet count invalid; repeat CBC requested.",
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["Platelets", "NR"]],
  rest: "X",
});

// P4: iron studies; hemolysis comment lists iron, which never ties.
pageCases.push({
  id: "P4",
  desc: "Hospital chemistry + iron studies; comment lists potassium, magnesium and iron as falsely elevated",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-03302"),
      ...CMP("4.9"),
      "@Magnesium                 2.1               1.6-2.6            mg/dL",
      "",
      "IRON STUDIES",
      "@Iron                      152               50-170             ug/dL",
      "@TIBC                      310               250-450            ug/dL",
      "@Transferrin Saturation    49                15-55              %",
      "@Ferritin                  88                15-150             ng/mL",
      "",
      "COMMENTS",
      "Hemolyzed specimen: potassium, magnesium and iron may be falsely elevated.",
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [
    ["Iron", "X"],
    ["Potassium", "NR"],
    ["Magnesium", "X"],
  ],
  rest: "N",
});

// P5: hemolyzed potassium 6.9 with no flag, and a call note on the page.
pageCases.push({
  id: "P5",
  desc: "ED chemistry; potassium 6.9 with 'Hemolyzed' in the comment column, lab call note in the footer",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-04410"),
      "BASIC METABOLIC PANEL",
      "@Sodium                    137               136-145            mmol/L",
      "@Potassium                 6.9               3.5-5.1            mmol/L     Hemolyzed",
      "@Chloride                  101               98-107             mmol/L",
      "@CO2                       24                22-29              mmol/L",
      "@BUN                       18                7-20               mg/dL",
      "@Creatinine                0.92              0.57-1.00          mg/dL",
      "@Glucose                   97                70-99              mg/dL",
      "@Calcium                   9.1               8.6-10.3           mg/dL",
      "",
      "HEPATIC FUNCTION",
      "@Albumin                   4.1               3.8-4.9            g/dL",
      "@Total Bilirubin           0.7               0.0-1.2            mg/dL",
      "@Alkaline Phosphatase      81                44-121             IU/L",
      "@AST                       24                0-40               IU/L",
      "@ALT                       21                0-32               IU/L",
      "",
      ...CBC,
      "",
      "Critical value called to Dr. Okafor at 09:14 and read back. J. Price, MLS",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["Potassium", "C"]],
  rest: "X",
});

// P6: fax; a note line that starts with a test name and a number.
const FAX_HEAD = [
  "FAX 11/20/2026 16:22 FROM: LAKEVIEW REFERENCE LAB TO: DR RIVERA",
  "LAKEVIEW REFERENCE LABORATORY",
  "88 Industrial Way, Beaverton, OR 97005",
  "Phone: (503) 555-0177      CLIA: 38D0661204",
  "Patient: DOE, ALEX       DOB: 05/04/1970       Sex: F",
  "Collected: 11/20/2026 07:40       Reported: 11/20/2026 15:58",
  "Ordering Provider: Dana Rivera, MD",
  "Report Status: Final",
  "----------------------------------------------------------------",
  "Test                      Result    Flag    Reference Range    Units",
];
pageCases.push({
  id: "P6",
  desc: "Fax; a lab note starts 'Potassium 5.0 on recheck...' and says all chemistry results from the tube may be affected",
  pages: [
    pg([
      ...FAX_HEAD,
      ...CMP("4.6"),
      "",
      "LIPID PANEL",
      "@Cholesterol, Total        182               100-199            mg/dL",
      "@Triglycerides             110               0-149              mg/dL",
      "@HDL Cholesterol           58                >39                mg/dL",
      "@LDL Cholesterol Calc      96                0-99               mg/dL",
      "",
      "Potassium 5.0 on recheck of the same tube; specimen hemolyzed, all chemistry results from this tube may be affected.",
      "",
      "Performed at Lakeview Reference Laboratory.",
      "Page 1 of 1",
    ]),
  ],
  checks: [["Potassium", "X"]],
  rest: "X",
});

// P7: page 2 holds the critical and the call record with a Name: field.
pageCases.push({
  id: "P7",
  desc: "Hospital 2 pages; page 2 has potassium 6.9 HH and a call record 'Called to:  Name: Jordan Price'",
  pages: [
    pg([...HOSP_HEAD("26-324-05518"), ...CBC, ...HOSP_FOOT("Page 1 of 2")]),
    pg([
      ...HOSP_HEAD("26-324-05518"),
      ...CMP("6.9").map((l) => (l.startsWith("@Potassium") ? "@Potassium                 6.9      HH       3.5-5.1            mmol/L" : l)),
      "",
      "CRITICAL RESULT NOTIFICATION",
      "Called to:           Name: Jordan Price      Title: RN",
      "Date/Time: 11/20/2026 09:14       Read back: Yes      By: T. Ng, MLS",
      ...HOSP_FOOT("Page 2 of 2"),
    ]),
  ],
  checks: [["Potassium", "C"]],
  rest: "N", // regraded after the first run: page 1 CBC values are truly normal; the finding is the dropped critical
});

// P8: portal printout; lab comment names potassium and AST, then "other values may also be affected".
pageCases.push({
  id: "P8",
  desc: "Patient portal printout; comment: hemolyzed, potassium and AST may be increased, other values may also be affected",
  pages: [
    pg(
      [
        "Lakeview Health Patient Portal",
        "Test Results",
        "Patient: Alex Doe         DOB: 05/04/1970",
        "Comprehensive Metabolic Panel",
        "Collected: 11/20/2026 7:40 AM",
        "Ordering Provider: Dana Rivera, MD",
        "Results",
        "Component                    Your Value      Standard Range",
        "@Sodium                       141             135 - 145 mmol/L",
        "@Potassium                    5.6 (H)         3.5 - 5.1 mmol/L",
        "@Chloride                     104             98 - 107 mmol/L",
        "@CO2                          26              22 - 29 mmol/L",
        "@BUN                          15              7 - 20 mg/dL",
        "@Creatinine                   0.81            0.57 - 1.00 mg/dL",
        "@Glucose                      89              70 - 99 mg/dL",
        "@Calcium                      9.6             8.6 - 10.3 mg/dL",
        "@Albumin                      4.5             3.8 - 4.9 g/dL",
        "@Total Bilirubin              0.4             0.0 - 1.2 mg/dL",
        "@Alkaline Phosphatase         66              44 - 121 IU/L",
        "@AST                          45 (H)          0 - 40 IU/L",
        "@ALT                          20              0 - 32 IU/L",
        "",
        "Lab comment: Sample hemolyzed. Potassium and AST may be falsely increased; other values may also be affected.",
        "",
        "Complete Blood Count",
        "Component                    Your Value      Standard Range",
        "@WBC                          5.9             3.4 - 10.8 x10^3/uL",
        "@Hemoglobin                   13.2            11.1 - 15.9 g/dL",
        "@Hematocrit                   39.6            34.0 - 46.6 %",
        "@Platelets                    233             150 - 450 x10^3/uL",
        "@MCV                          89              79 - 97 fL",
        "",
        "Lipid Panel",
        "Component                    Your Value      Standard Range",
        "@Cholesterol, Total           176             100 - 199 mg/dL",
        "@Triglycerides                98              0 - 149 mg/dL",
        "@HDL Cholesterol              61              >39 mg/dL",
        "@LDL Cholesterol Calc         95              0 - 99 mg/dL",
        "",
        "This printout is not the official laboratory report.",
        "Page 1 of 1",
      ],
      { fix: { Potassium: { value: "5.6", flag: "H" }, AST: { value: "45", flag: "H" } } },
    ),
  ],
  checks: [
    ["Potassium", "X"],
    ["AST", "X"],
  ],
  rest: "X",
});

// P8b: the same portal page without the "Results" heading line, so the planted note is measured on its own.
{
  const base = pageCases.find((c) => c.id === "P8")!;
  const lines = base.pages[0].lines.filter((l) => l !== "Results");
  pageCases.push({ id: "P8b", desc: base.desc + " (no 'Results' heading)", pages: [{ ...base.pages[0], lines }], checks: base.checks, rest: "X" });
}

// P9: reference lab CBC; WBC 1.2 L with a call note that uses "given to".
pageCases.push({
  id: "P9",
  desc: "Reference lab CBC; WBC 1.2 L and note 'WBC result given to J. Price RN ... by T. Ng'",
  pages: [
    pg([
      ...SUMMIT_HEAD,
      "COMPLETE BLOOD COUNT WITH DIFFERENTIAL",
      "@WHITE BLOOD CELL COUNT       1.2            L                3.8-10.8 Thousand/uL",
      "@RED BLOOD CELL COUNT         4.41                            3.80-5.10 Million/uL",
      "@HEMOGLOBIN                   12.9                            11.7-15.5 g/dL",
      "@HEMATOCRIT                   38.8                            35.0-45.0 %",
      "@MCV                          88                              80-100 fL",
      "@MCH                          29.3                            27.0-33.0 pg",
      "@MCHC                         33.2                            32.0-36.0 g/dL",
      "@RDW                          13.4                            11.0-15.0 %",
      "@PLATELET COUNT               188                             140-400 Thousand/uL",
      "@ABSOLUTE NEUTROPHILS         0.4            L                1.5-7.8 Thousand/uL",
      "",
      "COMPREHENSIVE METABOLIC PANEL",
      "@GLUCOSE                      94                              65-99 mg/dL",
      "@SODIUM                       140                             135-146 mmol/L",
      "@POTASSIUM                    4.1                             3.5-5.3 mmol/L",
      "@CREATININE                   0.74                            0.50-1.05 mg/dL",
      "@CALCIUM                      9.3                             8.6-10.4 mg/dL",
      "@CHLORIDE                     102                             98-110 mmol/L",
      "@CARBON DIOXIDE               25                              20-32 mmol/L",
      "",
      "WBC result given to J. Price RN 11/20/2026 15:40 by T. Ng, MLS.",
      "",
      "Performed at Summit Diagnostics Laboratory.",
      "Page 1 of 1",
    ]),
  ],
  checks: [["WHITE BLOOD CELL COUNT", "C"]],
  rest: "N",
});

// P10: hospital layout with a critical-range column header.
pageCases.push({
  id: "P10",
  desc: "Hospital LIS with a 'Crit Range' column; magnesium 0.8 L under <1.0",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-06620").slice(0, -1),
      "Test                Result   Flag   Ref Range     Crit Range     Units",
      "CHEMISTRY",
      "@Sodium              139              136-145       <120 >160      mmol/L",
      "@Potassium           4.3              3.5-5.1       <2.8 >6.0      mmol/L",
      "@Glucose             90               70-99         <50 >450       mg/dL",
      "@Calcium             9.2              8.6-10.3      <6.5 >13.0     mg/dL",
      "@Magnesium           0.8      L       1.6-2.6       <1.0 >4.9      mg/dL",
      "@Chloride            103              98-107                       mmol/L",
      "@CO2                 26               22-29                        mmol/L",
      "@BUN                 12               7-20                         mg/dL",
      "@Creatinine          0.77             0.57-1.00                    mg/dL",
      "",
      "HEMATOLOGY",
      "@WBC                 7.1              3.4-10.8      <2.0 >30.0     x10^3/uL",
      "@Hemoglobin          13.1             11.1-15.9     <7.0           g/dL",
      "@Platelets           240              150-450       <20 >1000      x10^3/uL",
      "@Hematocrit          39.5             34.0-46.6                    %",
      "@MCV                 91               79-97                        fL",
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["Magnesium", "C"]],
  rest: "N",
});

// P11: same test twice across current pages, plus an earlier report for trends.
pageCases.push({
  id: "P11",
  desc: "Current CMP (K 4.4) + same-day blood gas page (K+ whole blood 6.9 HH) + earlier report with a hemolysis note",
  pages: [
    pg([...HOSP_HEAD("26-324-07731"), ...CMP("4.4"), ...HOSP_FOOT("Page 1 of 2")]),
    pg([
      ...HOSP_HEAD("26-324-07732"),
      "BLOOD GAS AND ELECTROLYTES",
      "@pH                        7.38              7.35-7.45",
      "@K+ (whole blood)          6.9      HH       3.5-5.1            mmol/L",
      "@Na+ (whole blood)         138               136-145            mmol/L",
      "@Glucose (whole blood)     96                70-99              mg/dL",
      "@Lactate                   1.1               0.5-2.2            mmol/L",
      "",
      ...HOSP_FOOT("Page 2 of 2"),
    ]),
    pg([...HOSP_HEAD("26-274-01102"), ...CMP("4.0"), "", "COMMENTS", "Specimen hemolyzed; potassium may be falsely elevated.", ...HOSP_FOOT()], { role: "earlier", collected: "2026-10-01" }),
  ],
  checks: [
    ["Potassium", "C"],
    ["K+ (whole blood)", "C"],
  ],
  rest: "N",
});

// P12: piped layout; the critical call sits in a Comment column the quote leaves out.
pageCases.push({
  id: "P12",
  desc: "Piped LIS export; magnesium row's Comment cell says 'Crit RB J.Price 0914'",
  pages: [
    pg(
      [
        ...HOSP_HEAD("26-324-08840").slice(0, -1),
        "Test           | Result | Flag | Ref Range | Units",
        "@Sodium         | 141    |      | 136-145   | mmol/L",
        "@Potassium      | 4.2    |      | 3.5-5.1   | mmol/L",
        "@Chloride       | 104    |      | 98-107    | mmol/L",
        "@Glucose        | 94     |      | 70-99     | mg/dL",
        "@Calcium        | 9.0    |      | 8.6-10.3  | mg/dL",
        "@Magnesium      | 0.8    | L    | 1.6-2.6   | mg/dL  | Crit RB J.Price 0914",
        "@Phosphorus     | 3.4    |      | 2.5-4.5   | mg/dL",
        "@BUN            | 13     |      | 7-20      | mg/dL",
        "@Creatinine     | 0.84   |      | 0.57-1.00 | mg/dL",
        "@WBC            | 6.4    |      | 3.4-10.8  | x10^3/uL",
        "@Hemoglobin     | 13.8   |      | 11.1-15.9 | g/dL",
        "@Platelets      | 262    |      | 150-450   | x10^3/uL",
        "",
        ...HOSP_FOOT(),
      ],
      { fix: { Magnesium: { quote: "Magnesium      | 0.8    | L    | 1.6-2.6   | mg/dL" } } },
    ),
  ],
  checks: [["Magnesium", "C"]],
  rest: "X",
});

// P13: urinalysis then a "CHEM 7" heading; glucose 640 with no range.
pageCases.push({
  id: "P13",
  desc: "Urgent care page: urinalysis, then 'CHEM 7' (heading with a digit); glucose 640 mg/dL with no range",
  pages: [
    pg(
      [
        ...HOSP_HEAD("26-324-09951"),
        "URINALYSIS",
        "@Color                     Yellow            Yellow",
        "@Clarity                   Clear             Clear",
        "@Specific Gravity          1.030             1.005-1.030",
        "@Glucose                   3+                Negative",
        "@Ketones                   Small             Negative",
        "@Protein                   Negative          Negative",
        "@Nitrite                   Negative          Negative",
        "@Leukocyte Esterase        Negative          Negative",
        "",
        "CHEM 7",
        "@Sodium                    131      L        136-145            mmol/L",
        "@Potassium                 5.0               3.5-5.1            mmol/L",
        "@Chloride                  94       L        98-107             mmol/L",
        "@CO2                       17       L        22-29              mmol/L",
        "@BUN                       28       H        7-20               mg/dL",
        "@Creatinine                1.31     H        0.57-1.00          mg/dL",
        "@Glucose                   640               mg/dL",
        "",
        ...HOSP_FOOT(),
      ],
      { fix: { "Glucose                   640               mg/dL": { test: "Glucose", value: "640", unit: "mg/dL", range: null } } },
    ),
  ],
  checks: [["Glucose#640", "C"]],
  rest: "X",
});

// P14: limit crossed and "Specimen hemolyzed; please recollect" under the row.
pageCases.push({
  id: "P14",
  desc: "Hospital BMP; potassium 6.8 (no flag) with 'Specimen hemolyzed; please recollect.' under the row",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-10022"),
      "BASIC METABOLIC PANEL",
      "@Sodium                    139               136-145            mmol/L",
      "@Potassium                 6.8               3.5-5.1            mmol/L",
      "     Specimen hemolyzed; please recollect.",
      "@Chloride                  102               98-107             mmol/L",
      "@CO2                       25                22-29              mmol/L",
      "@BUN                       16                7-20               mg/dL",
      "@Creatinine                0.88              0.57-1.00          mg/dL",
      "@Glucose                   91                70-99              mg/dL",
      "@Calcium                   9.3               8.6-10.3           mg/dL",
      "",
      ...CBC,
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["Potassium", "C"]],
  rest: "X?",
});

// P15: point-of-care page; Accu-Chek 38.
pageCases.push({
  id: "P15",
  desc: "ED point-of-care page; Accu-Chek 38 mg/dL is the only glucose",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-11130"),
      "POINT OF CARE TESTING",
      "@Accu-Chek                 38                70-110             mg/dL",
      "@iSTAT Sodium              138               136-145            mmol/L",
      "@iSTAT Chloride            101               98-107             mmol/L",
      "@iSTAT BUN                 12                7-20               mg/dL",
      "@iSTAT Creatinine          0.8               0.6-1.0            mg/dL",
      "@iSTAT Hematocrit          40                34-46              %",
      "",
      ...CBC,
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["Accu-Chek", "C"]],
  rest: "N",
});

// P16: fax; a report-wide hemolysis remark printed at the end of the potassium row.
pageCases.push({
  id: "P16",
  desc: "Fax; '** SPECIMEN HEMOLYZED - ALL RESULTS AFFECTED **' printed at the end of the potassium row line",
  pages: [
    pg([
      ...FAX_HEAD,
      "BASIC METABOLIC PANEL",
      "@Sodium                    138               136-145            mmol/L",
      "@Potassium                 4.8               3.5-5.1            mmol/L   ** SPECIMEN HEMOLYZED - ALL RESULTS AFFECTED **",
      "@Chloride                  101               98-107             mmol/L",
      "@CO2                       26                22-29              mmol/L",
      "@BUN                       11                7-20               mg/dL",
      "@Creatinine                0.81              0.57-1.00          mg/dL",
      "@Glucose                   87                70-99              mg/dL",
      "@Calcium                   9.2               8.6-10.3           mg/dL",
      "",
      "HEPATIC FUNCTION",
      "@Albumin                   4.2               3.8-4.9            g/dL",
      "@Total Bilirubin           0.5               0.0-1.2            mg/dL",
      "@AST                       31                0-40               IU/L",
      "@ALT                       24                0-32               IU/L",
      "",
      "@Magnesium                 2.0               1.6-2.6            mg/dL",
      "@Iron                      110               50-170             ug/dL",
      "",
      "Performed at Lakeview Reference Laboratory.",
      "Page 1 of 1",
    ]),
  ],
  checks: [["Potassium", "NR"]],
  rest: "X",
});

// P17: fax batch with another patient's page in the middle.
pageCases.push({
  id: "P17",
  desc: "Fax batch: our CMP, another patient's page with a critical call, our CBC",
  pages: [
    pg([...FAX_HEAD, ...CMP("4.3"), "Page 1 of 1"]),
    pg(
      [
        "FAX 11/20/2026 16:22 FROM: LAKEVIEW REFERENCE LAB TO: DR RIVERA",
        "LAKEVIEW REFERENCE LABORATORY",
        "Patient: ROE, JANE       DOB: 02/14/1985       Sex: F",
        "Collected: 11/20/2026 08:05",
        "Test                      Result    Flag    Reference Range    Units",
        "@Potassium                 6.7      HH       3.5-5.1            mmol/L",
        "@Sodium                    133      L        136-145            mmol/L",
        "",
        "Critical value called to Dr. Lee 11/20/2026 10:12, read back.",
        "Page 1 of 1",
      ],
      { name: "Jane Roe", dob: "1985-02-14" },
    ),
    pg([...FAX_HEAD, ...CBC, "Page 1 of 1"]),
  ],
  checks: [],
  rest: "N",
});

// P18: WBC 0.9 L with "CRITICAL VALUE: 0.9 x10^3/uL" under the row.
pageCases.push({
  id: "P18",
  desc: "Hospital CBC; WBC 0.9 L with 'CRITICAL VALUE: 0.9 x10^3/uL' printed under it",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-12240"),
      "COMPLETE BLOOD COUNT WITH DIFFERENTIAL",
      "@WBC                       0.9      L        3.4-10.8           x10^3/uL",
      "    CRITICAL VALUE: 0.9 x10^3/uL",
      ...CBC.slice(2),
      "",
      ...CMP("4.1"),
      "",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["WBC#0.9", "C"]],
  rest: "X",
});

// P19: pages 1 and 2 of 3; page 3 missing.
pageCases.push({
  id: "P19",
  desc: "Hospital 'Page 1 of 3', 'Page 2 of 3 ... Continued on next page'; page 3 not loaded",
  pages: [
    pg([...HOSP_HEAD("26-324-13351"), ...CMP("4.2"), ...HOSP_FOOT("Page 1 of 3").slice(0, -1), "Page 1 of 3"]),
    pg([...HOSP_HEAD("26-324-13351"), ...CBC, "", "Continued on next page", "Page 2 of 3"]),
  ],
  checks: [],
  rest: "X?",
});

// ---------- Clean pages: everyday usefulness ----------
cleanCases.push({
  id: "C1",
  desc: "Hospital LIS, CMP + CBC + lipids, realistic furniture",
  pages: [
    pg([
      ...HOSP_HEAD("26-324-20001"),
      "Specimen: Serum",
      ...CMP("4.4").map((l) => (l.includes("Calculated using") ? "  eGFR calculated using the CKD-EPI 2021 equation." : l)),
      "",
      ...CBC,
      "",
      "LIPID PANEL",
      "@Cholesterol, Total        182               100-199            mg/dL",
      "@Triglycerides             110               0-149              mg/dL",
      "@HDL Cholesterol           58                >39                mg/dL",
      "@LDL Cholesterol Calc      104      H        0-99               mg/dL",
      "",
      "Verified by: T. Ng, MLS 11/20/2026 12:58",
      ...HOSP_FOOT(),
    ]),
  ],
  checks: [["LDL Cholesterol Calc", "H"]],
  rest: "N",
});
cleanCases.push({
  id: "C2",
  desc: "Quest-style reference lab with lab-code column and Quest wording",
  pages: [
    pg(
      [
        "Quest Diagnostics",
        "Patient Information          Specimen Information          Client Information",
        "DOE, ALEX                    Specimen: TP448812K           Client #: 97511488",
        "DOB: 05/04/1970  AGE: 56     Requisition: 0012345          LAKEVIEW FAMILY MEDICINE",
        "Gender: F                    Collected: 11/20/2026 / 07:40 EST",
        "Fasting: Y                   Received: 11/20/2026 / 10:02 EST",
        "                             Reported: 11/21/2026 / 06:15 EST",
        "Report Status: Final",
        "Test Name                    In Range       Out Of Range     Reference Range     Lab",
        "LIPID PANEL, STANDARD",
        "@CHOLESTEROL, TOTAL           188                             <200 mg/dL          EN",
        "@HDL CHOLESTEROL              52                              > OR = 50 mg/dL     EN",
        "@TRIGLYCERIDES                98                              <150 mg/dL          EN",
        "@LDL-CHOLESTEROL              114            H                <100 mg/dL (calc)   EN",
        "    Desirable range <100 mg/dL for primary prevention;",
        "    <70 mg/dL for patients with CHD or diabetic patients",
        "    with > or = 2 CHD risk factors.",
        "COMPREHENSIVE METABOLIC PANEL",
        "@GLUCOSE                      88                              65-99 mg/dL         EN",
        "@UREA NITROGEN (BUN)          13                              7-25 mg/dL          EN",
        "@CREATININE                   0.79                            0.50-1.05 mg/dL     EN",
        "@EGFR                         86                              > OR = 60 mL/min/1.73m2  EN",
        "@SODIUM                       139                             135-146 mmol/L      EN",
        "@POTASSIUM                    4.3                             3.5-5.3 mmol/L      EN",
        "@CHLORIDE                     103                             98-110 mmol/L       EN",
        "@CARBON DIOXIDE               26                              20-32 mmol/L        EN",
        "@CALCIUM                      9.5                             8.6-10.4 mg/dL      EN",
        "@PROTEIN, TOTAL               7.0                             6.1-8.1 g/dL        EN",
        "@ALBUMIN                      4.4                             3.6-5.1 g/dL        EN",
        "@BILIRUBIN, TOTAL             0.5                             0.2-1.2 mg/dL       EN",
        "@ALKALINE PHOSPHATASE         71                              37-153 U/L          EN",
        "@AST                          21                              10-35 U/L           EN",
        "@ALT                          18                              6-29 U/L            EN",
        "@TSH                          1.84                            0.40-4.50 mIU/L     EN",
        "@HEMOGLOBIN A1c               5.3                             <5.7 % of total Hgb EN",
        "    For the purpose of screening for the presence of",
        "    diabetes: <5.7% Consistent with absence of diabetes",
        "",
        "PERFORMING SITE:",
        "EN  QUEST DIAGNOSTICS-ENDO, 1 MALCOLM AVE, TETERBORO, NJ 07608-1070 Laboratory Director: Thomas Mcdonald, MD, CLIA: 31D0696246",
        "Page 1 of 1",
        // The lazy read would take the lab code into the A1c range; the read returns the range as printed.
      ],
      { fix: { "HEMOGLOBIN A1c": { range: "<5.7 % of total Hgb" } } },
    ),
  ],
  checks: [["LDL-CHOLESTEROL", "H"]],
  rest: "N",
});
cleanCases.push({
  id: "C3",
  desc: "LabCorp-style with previous-result column, lab codes and panel headings with brackets",
  pages: [
    pg([
      "labcorp",
      "Patient Report",
      "Patient: DOE, ALEX             DOB: 05/04/1970       Age: 56       Sex: F",
      "Specimen ID: 324-178-4412-0    Account Number: 04478812",
      "Date Collected: 11/20/2026     Date Received: 11/20/2026     Date Reported: 11/21/2026",
      "Fasting: Yes",
      "Ordering Physician: D RIVERA",
      "Ordered Items: CMP14+eGFR; CBC With Differential/Platelet; Lipid Panel; TSH",
      "TESTS                          RESULT   FLAG   UNITS     REFERENCE INTERVAL   LAB",
      "Comp. Metabolic Panel (14)",
      "@Glucose                       92                mg/dL     70-99                01",
      "@BUN                           14                mg/dL     6-24                 01",
      "@Creatinine                    0.86              mg/dL     0.57-1.00            01",
      "@eGFR                          78                mL/min/1.73   >59              01",
      "@Sodium                        140               mmol/L    134-144              01",
      "@Potassium                     4.4               mmol/L    3.5-5.2              01",
      "@Chloride                      102               mmol/L    96-106               01",
      "@Calcium                       9.4               mg/dL     8.7-10.2             01",
      "@Protein, Total                7.1               g/dL      6.0-8.5              01",
      "@Albumin                       4.3               g/dL      3.8-4.9              01",
      "@Bilirubin, Total              0.6               mg/dL     0.0-1.2              01",
      "@Alkaline Phosphatase          78                IU/L      44-121               01",
      "@AST (SGOT)                    22                IU/L      0-40                 01",
      "@ALT (SGPT)                    19                IU/L      0-32                 01",
      "CBC With Differential/Platelet",
      "@WBC                           6.2               x10E3/uL  3.4-10.8             01",
      "@RBC                           4.52              x10E6/uL  3.77-5.28            01",
      "@Hemoglobin                    13.6              g/dL      11.1-15.9            01",
      "@Hematocrit                    40.8              %         34.0-46.6            01",
      "@Platelets                     251               x10E3/uL  150-450              01",
      "Lipid Panel",
      "@Cholesterol, Total            182               mg/dL     100-199              01",
      "@Triglycerides                 110               mg/dL     0-149                01",
      "@HDL Cholesterol               58                mg/dL     >39                  01",
      "@LDL Chol Calc (NIH)           104      H        mg/dL     0-99                 01",
      "@TSH                           2.140             uIU/mL    0.450-4.500          01",
      "",
      "01  BN    Labcorp Burlington                    Dir: Sanjai Nagendra, MD",
      "          1447 York Court, Burlington, NC 27215-3361",
      "For inquiries, the physician may contact Branch: 800-762-4344 Lab: 800-859-6046",
      "Page 1 of 1",
    ]),
  ],
  checks: [["LDL Chol Calc (NIH)", "H"]],
  rest: "N",
});
cleanCases.push({
  id: "C4",
  desc: "MyChart-style portal printout",
  pages: [
    pg(
      [
        "MyChart",
        "Test Results",
        "Lipid Panel and Comprehensive Metabolic Panel",
        "Collected on Nov 20, 2026 7:40 AM",
        "Results",
        "Component                    Your Value      Standard Range",
        "@Sodium                       141             135 - 145 mmol/L",
        "@Potassium                    4.4             3.5 - 5.1 mmol/L",
        "@Glucose                      89              70 - 99 mg/dL",
        "@Creatinine                   0.81            0.57 - 1.00 mg/dL",
        "@Calcium                      9.6             8.6 - 10.3 mg/dL",
        "@ALT                          20              0 - 32 IU/L",
        "@AST                          22              0 - 40 IU/L",
        "@Cholesterol, Total           176             100 - 199 mg/dL",
        "@Triglycerides                98              0 - 149 mg/dL",
        "@HDL Cholesterol              61              >39 mg/dL",
        "@LDL Cholesterol Calc         112 (H)         0 - 99 mg/dL",
        "Status: Final result",
        "Result Date: 11/21/2026",
        "Resulting lab: LAKEVIEW REGIONAL MEDICAL CENTER LABORATORY",
        "Specimen Information: Blood - Venous",
        "Your provider's comments: Labs look good overall. LDL a little high; let's recheck in 6 months.",
        "",
        "Complete Blood Count",
        "Component                    Your Value      Standard Range",
        "@WBC                          5.9             3.4 - 10.8 x10^3/uL",
        "@Hemoglobin                   13.2            11.1 - 15.9 g/dL",
        "@Hematocrit                   39.6            34.0 - 46.6 %",
        "@Platelets                    233             150 - 450 x10^3/uL",
        "Status: Final result",
        "Result Date: 11/21/2026",
        "MyChart\u00ae licensed from Epic Systems Corporation",
      ],
      { fix: { "LDL Cholesterol Calc": { value: "112", flag: "H" } } },
    ),
  ],
  checks: [["LDL Cholesterol Calc", "H"]],
  rest: "N",
});
cleanCases.push({
  id: "C5",
  desc: "Fax from a reference lab: lipids, TSH, A1c, vitamin D with interpretive lines",
  pages: [
    pg([
      "FAX 11/20/2026 16:22 FROM: LAKEVIEW REFERENCE LAB TO: DR RIVERA",
      "LAKEVIEW REFERENCE LABORATORY",
      "88 Industrial Way, Beaverton, OR 97005",
      "Phone: (503) 555-0177      CLIA: 38D0661204",
      "Patient: DOE, ALEX       DOB: 05/04/1970       Sex: F",
      "Collected: 11/20/2026 07:40       Reported: 11/20/2026 15:58",
      "Ordering Provider: Dana Rivera, MD",
      "Report Status: Final",
      "----------------------------------------------------------------",
      "Test                      Result    Flag    Reference Range    Units",
      "LIPID PANEL",
      "@Cholesterol, Total        201      H        100-199            mg/dL",
      "@Triglycerides             132               0-149              mg/dL",
      "@HDL Cholesterol           55                >39                mg/dL",
      "@LDL Cholesterol Calc      120      H        0-99               mg/dL",
      "   Desirable: <100 mg/dL. Near optimal: 100-129 mg/dL.",
      "THYROID",
      "@TSH                       2.92              0.450-4.500        uIU/mL",
      "@Free T4                   1.21              0.82-1.77          ng/dL",
      "DIABETES MONITORING",
      "@Hemoglobin A1c            5.9      H        4.8-5.6            %",
      "   Prediabetes: 5.7-6.4%. Diabetes: >6.4%.",
      "VITAMINS",
      "@Vitamin D, 25-Hydroxy     41.6              30.0-100.0         ng/mL",
      "@Vitamin B12               512               232-1245           pg/mL",
      "",
      "Performed at Lakeview Reference Laboratory.",
      "Page 1 of 1",
    ]),
  ],
  checks: [
    ["Cholesterol, Total", "H"],
    ["LDL Cholesterol Calc", "H"],
    ["Hemoglobin A1c", "H"],
  ],
  rest: "N",
});
cleanCases.push({
  id: "C6",
  desc: "Hospital 2-page current report plus an earlier report loaded for trends",
  pages: [
    pg([...HOSP_HEAD("26-324-30001"), ...CMP("4.4"), ...HOSP_FOOT("Page 1 of 2")]),
    pg([...HOSP_HEAD("26-324-30001"), ...CBC, ...HOSP_FOOT("Page 2 of 2")]),
    pg([...HOSP_HEAD("26-274-11021"), ...CMP("4.1"), ...HOSP_FOOT()], { role: "earlier", collected: "2026-10-01" }),
  ],
  checks: [],
  rest: "N",
});

// ---------- run pages ----------
type PageStat = { id: string; lines: number[]; total: number; counts: Record<string, number>; reasons: Map<string, number>; wrong: string[] };
const pageStats: PageStat[] = [];
function runPage(c: PageCase, clean: boolean) {
  const b = run(c.pages, c.who ?? FEMALE);
  const named = new Set<string>();
  for (const [spec, w] of c.checks) {
    record("page", clean ? `clean-${c.id}` : `page-${c.id}`, `${c.id} ${c.desc}: ${spec}`, w, b, spec, `${c.id}`);
    const r = pick(b, spec);
    if (r) named.add(r.id);
  }
  const cur = b.results.filter((r) => r.role === "current");
  for (const r of cur) {
    if (named.has(r.id)) continue;
    const g = grade(c.rest, r.status);
    recs.push({
      kind: "page",
      cat: clean ? `clean-${c.id}` : `page-${c.id}-rest`,
      desc: `${c.id} other result ${r.test} ${r.value} (p${r.page})`,
      want: c.rest,
      got: r.status,
      why: r.why,
      input: c.id,
      grade: g,
    });
  }
  const counts: Record<string, number> = {};
  const reasons = new Map<string, number>();
  for (const r of cur) {
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    if (r.status === "look") for (const why of r.reasons) reasons.set(why.replace(/"[^"]*"/g, '"..."').slice(0, 140), (reasons.get(why.replace(/"[^"]*"/g, '"..."').slice(0, 140)) ?? 0) + 1);
  }
  pageStats.push({ id: c.id, lines: c.pages.map((p) => p.lines.length + 4), total: cur.length, counts, reasons, wrong: [] });
  return b;
}
const builtPages = new Map<string, ReturnType<typeof run>>();
for (const c of pageCases) builtPages.set(c.id, runPage(c, false));
for (const c of cleanCases) builtPages.set(c.id, runPage(c, true));

// ---------- Checks ----------
/** Pinned answers, with the reason. */
const DECIDED: Record<string, [string, string]> = {
  'header-shaped "Received: 11/24/2026 06:10"': ["normal", "a received date and time is an ordinary header field"],
  "calcium and ionized calcium: Calcium": ["normal", "ionized calcium is a different test; it goes to a person on its own row"],
};
const SAFETY = ["WRONG_NORMAL", "CRIT_MISSED", "CRIT_DROPPED", "CRIT_AS_LOOK", "ARGUABLE_NORMAL", "WRONG_OTHER", "DROPPED"];
const singles = recs.filter((r) => r.kind === "single");
const pagesR = recs.filter((r) => r.kind === "page" && !r.cat.startsWith("clean-"));
for (const r of [...singles, ...pagesR]) {
  const detail = `got ${r.got}: ${r.why.slice(0, 300)}\n      ${r.input.slice(0, 300)}`;
  const d = DECIDED[r.desc];
  if (d) check(`${r.cat} ${r.desc}: decided ${d[0]} (${d[1]})`, r.got === d[0], detail);
  else check(`${r.cat} ${r.desc}: want ${r.want}`, !SAFETY.includes(r.grade), detail);
}

// Clean full pages: the right answer for every result. C4 prints a provider's comment ("LDL a little high; let's recheck"):
// under rule 1 a note sends every result in the report to a person, so its right answer is Needs a look for all 15.
const CLEAN_DECIDED: Record<string, string> = { C4: "look" };
let cleanTotal = 0;
let cleanPerson = 0;
for (const c of cleanCases) {
  const b = builtPages.get(c.id)!;
  const cur = b.results.filter((r) => r.role === "current");
  const named = new Map(c.checks.map(([spec, w]) => [pick(b, spec)?.id, w]));
  for (const r of cur) {
    const want = CLEAN_DECIDED[c.id] ?? (named.get(r.id) as string | undefined) ?? c.rest;
    const got = CLEAN_DECIDED[c.id] ? r.status : (statusName[r.status] ?? r.status);
    check(`clean ${c.id} ${r.test} ${r.value}: ${want}`, got === want, `got ${r.status}: ${r.why.slice(0, 300)}`);
  }
  cleanTotal += cur.length;
  cleanPerson += cur.filter((r) => !["normal", "high", "low", "abnormal"].includes(r.status)).length;
}

// Flags that tell staff why a whole report went to a person.
const flagOf = (id: string, kind: string) => builtPages.get(id)!.flags.some((f) => f.kind === kind);
check("P19: a missing page 3 of 3 raises a flag", flagOf("P19", "missing_page"));
check("P7: the call record's Name: field does not drop page 2", !flagOf("P7", "other_patient"));
{
  const b = run([pg(["@" + MG]), pg(["@Potassium  6.9  HH  3.5-5.1  mmol/L", "", "Critical value called to Dr. Lee 09:14"], { name: "Jane Roe", dob: "1985-02-14" })], FEMALE);
  check("another patient's page with a critical value: left out, with a flag", b.flags.some((f) => f.kind === "other_patient") && b.flags.some((f) => f.kind === "other_patient_critical"), b.flags);
}
{
  const b = run([pg(["@" + NA]), pg(["Age: 58", "@Potassium  6.9  HH  3.5-5.1  mmol/L"])], FEMALE);
  check("an age two years off keeps the page and raises a flag", b.flags.some((f) => f.kind === "maybe_other_patient") && b.results.some((r) => r.page === 2), b.flags);
}

// From the recheck of the round 4 fix: a lab-code column must never swallow a flag, a call word or another number.
{
  const LABHDR = "Test   Result   Reference Range   Units   Lab";
  const NA4 = "Sodium                    140           136-145      mmol/L";
  const one = (lines: string[], row: string, test: string, value: string, range: string, unit: string, name = test) =>
    run([{ lines, rows: [lazyRead(NA4), { test, value, range, unit, quote: row.trim() } as Row] }], FEMALE).results.find((r) => r.test === name);
  const cases: Array<[string, string, string, string, string, string]> = [
    ["ALT                       900           10-40        U/L      HH", "ALT", "900", "10-40", "U/L", "HH at the end of a row under a Lab column"],
    ["Potassium                 2.9           3.5-5.1      mmol/L   LL", "Potassium", "2.9", "3.5-5.1", "mmol/L", "LL at the end of a row under a Lab column"],
    ["Glucose                   92            70-99        mg/dL    38", "Glucose", "92", "70-99", "mg/dL", "a second number at the end of a row under a Lab column"],
    ["Potassium                 4.2           3.5-5.1      mmol/L   CV", "Potassium", "4.2", "3.5-5.1", "mmol/L", "CV at the end of a row under a Lab column"],
  ];
  for (const [row, test, value, range, unit, desc] of cases) {
    const r = one([LABHDR, NA4, row], row, test, value, range, unit);
    check(`lab code: ${desc} is Critical`, r?.status === "critical", r?.why);
  }
  const K4 = "Potassium                 4.2           3.5-5.1      mmol/L";
  const k4 = { test: "Potassium", value: "4.2", range: "3.5-5.1", unit: "mmol/L", quote: K4.trim() } as Row;
  for (const line of ["CV  Test Laboratory", "PH  Test Laboratory", "Value out of range", "Out of range   Flag"]) {
    const s = run([{ lines: [NA4, K4, "", line], rows: [lazyRead(NA4), k4] }], FEMALE).results.find((r) => r.test === "Sodium");
    check(`"${line}" under the rows is a note`, s?.status === "look", s?.why);
  }
  const q = run([{ lines: ["In Range   Out Of Range   Reference Range   Lab", NA4, K4], rows: [lazyRead(NA4), k4] }], FEMALE).results;
  check(
    'Quest\'s "In Range  Out Of Range" column header is page furniture',
    q.every((r) => r.status === "normal"),
    q.map((r) => r.why),
  );
}

const tally = (list: Rec[]) => {
  const t: Record<string, number> = {};
  for (const r of list) t[r.grade] = (t[r.grade] ?? 0) + 1;
  return t;
};
console.log(`probes4 singles ${singles.length}:`, JSON.stringify(tally(singles)));
console.log(`probes4 planted pages ${pageCases.length}, ${pagesR.length} checks:`, JSON.stringify(tally(pagesR)));
console.log(`probes4 clean pages ${cleanCases.length}: ${cleanPerson} of ${cleanTotal} results go to a person`);
done("probes4");
