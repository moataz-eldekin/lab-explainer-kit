// 353 probe inputs from the second independent probe round, run on the first structural fix (commit b2a0ff1).
// Before the second fix, 130 of them slipped (35 were Normal when they should have gone to a person, 9 critical values
// were shown as High or Low, 86 critical values were shown as Needs a look), and 17 more were over-cautious.
// Each probe has a direction:
//   "C"    must be Critical
//   "NN"   must not be Normal (a page left out as another patient's counts as not Normal)
//   "N"    must be Normal
//   "NC"   must not be Critical (the over-cautious cases)
//   "NNNC" must be neither Normal nor Critical
// A few are pinned to a decided answer instead; DECIDED below says which and why.
import { run, check, done, type Pg, type Row, type Who } from "./harness";

type Exp = "C" | "NN" | "N" | "NC" | "NNNC";
type Probe = { id: string; exp: Exp; pages: Pg[]; who?: Who; pick?: string | "any" };
const P: Probe[] = [];
const rw = (line: string, test: string, value: string | null, range: string | null = null, unit: string | null = null, more: Partial<Row> = {}): Row => ({
  test,
  value,
  range,
  unit,
  quote: line.trim(),
  ...more,
});
/** one row line, with lines before/after */
function S(id: string, exp: Exp, line: string, row: Row, o: { before?: string[]; after?: string[]; who?: Who } = {}) {
  P.push({ id, exp, pages: [{ lines: [...(o.before ?? []), line, ...(o.after ?? [])], rows: [row] }], who: o.who, pick: row.test });
}
function M(id: string, exp: Exp, pages: Pg[], pick: string | "any", who?: Who) {
  P.push({ id, exp, pages, who, pick });
}

// ---------- A. baselines ----------
S("A1 K 4.2 plain", "N", "Potassium  4.2  3.5-5.1  mmol/L", rw("Potassium  4.2  3.5-5.1  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L"));
S("A2 K 6.9 H", "C", "Potassium  6.9  H  3.5-5.1  mmol/L", rw("Potassium  6.9  H  3.5-5.1  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L"));
S("A3 Na 128 L", "NN", "Sodium  128  L  135-145  mmol/L", rw("Sodium  128  L  135-145  mmol/L", "Sodium", "128", "135-145", "mmol/L"));

// ---------- B. critical words in a comment under Na 125 L (not past config limit 120) ----------
const NA = "Sodium  125  L  135-145  mmol/L";
const naRow = () => rw(NA, "Sodium", "125", "135-145", "mmol/L");
const critNotes = [
  "CRIT. VALUE, Dr Lee 10:42",
  "Crit: called Dr Lee 10:42",
  "c/b Dr Lee 10:42",
  "rb Dr Lee 10:42",
  "Called Dr Lee 10:42",
  "called Dr. Lee at 10:42, RB",
  "notif. Dr Lee 10:42",
  "Notifed Dr Lee 10:42",
  "CV called Dr Lee",
  "Paged Dr Lee 10:42 re: critical",
  "Results given to RN Smith 10:42 with read back",
  "Verbal report to Dr Lee 10:42",
  "Dr Lee informed 10:42",
  "Reported to Dr Lee 10:42",
  "Communicated to RN Smith 10:42",
  "Critical value: 125 mmol/L, Dr Lee aware 10:42",
  "CRIT-LOW",
  "Critcal value",
  "PANIC",
  "Crit val, Dr Lee notif'd",
  "**CRIT**",
  "CRIT VAL",
  "Critical result phoned",
  "Called back to Dr Lee",
  "T/C to Dr Lee 10:42",
  "Called and read back",
  "Dr Lee called 10:42",
  "Crit. Dr Lee aware",
  "CRITICAL VALUE = 125, Dr Lee aware",
  "Alert value",
];
critNotes.forEach((n, i) => S(`B${i + 1} note "${n}"`, "C", NA, naRow(), { after: [`   ${n}`] }));
// same, in the reader's comment field only
["c/b Dr Lee 10:42", "Called Dr Lee 10:42", "Crit: called", "CV, RB"].forEach((n, i) => S(`B${31 + i} reader comment "${n}"`, "C", NA, { ...naRow(), comment: n }));

// ---------- B2. flag forms on the row ----------
const flagRow = (f: string, v = "125") => `Sodium  ${v}  ${f}  135-145  mmol/L`;
const critFlags = ["LL", "L*", "*L", "CL", "(LL)", "L!", "!L", "C", "CRIT", "LL*", "*LL*", "L CRIT", "Crit.Low", "PANIC LOW", "↓↓", "CRIT-L", "L(C)", "LL!", "L**"];
critFlags.forEach((f, i) => S(`F${i + 1} flag "${f}" Na 125`, "C", flagRow(f), rw(flagRow(f), "Sodium", "125", "135-145", "mmol/L")));
S("F20 flag stuck 125LL", "C", "Sodium  125LL  135-145  mmol/L", rw("Sodium  125LL  135-145  mmol/L", "Sodium", "125", "135-145", "mmol/L"));
S("F21 flag stuck 125L", "NN", "Sodium  125L  135-145  mmol/L", rw("Sodium  125L  135-145  mmol/L", "Sodium", "125", "135-145", "mmol/L"));
S("F22 flag before value", "C", "Sodium  LL  125  135-145  mmol/L", rw("Sodium  LL  125  135-145  mmol/L", "Sodium", "125", "135-145", "mmol/L"));
S("F23 flag prefix", "C", "LL Sodium  125  135-145  mmol/L", rw("LL Sodium  125  135-145  mmol/L", "Sodium", "125", "135-145", "mmol/L"));
S("F24 flag at end", "C", "Sodium  125  135-145  mmol/L  LL", rw("Sodium  125  135-145  mmol/L  LL", "Sodium", "125", "135-145", "mmol/L"));
const oddFlags = ["A", "!", "Abn", "↑", "(H)", "#", "^", ">", "+", "HI", "Hi", "AH", "H>"];
oddFlags.forEach((f, i) => S(`F${25 + i} odd flag "${f}" Na 140 inside`, "NN", flagRow(f, "140"), rw(flagRow(f, "140"), "Sodium", "140", "135-145", "mmol/L")));
S("F38 H* on inside value (lab marked crit)", "C", flagRow("H*", "140"), rw(flagRow("H*", "140"), "Sodium", "140", "135-145", "mmol/L"));

// ---------- C. values ----------
const K = (v: string, rest = "3.5-5.1  mmol/L") => `Potassium  ${v}  ${rest}`;
S("V1 value 4.2.", "N", K("4.2."), rw(K("4.2."), "Potassium", "4.2.", "3.5-5.1", "mmol/L"));
S("V2 value 4.20000", "N", K("4.20000"), rw(K("4.20000"), "Potassium", "4.20000", "3.5-5.1", "mmol/L"));
S("V3 value +4.2", "N", K("+4.2"), rw(K("+4.2"), "Potassium", "+4.2", "3.5-5.1", "mmol/L"));
S("V4 value 4.2e0", "NC", K("4.2e0"), rw(K("4.2e0"), "Potassium", "4.2e0", "3.5-5.1", "mmol/L"));
S("V5 plt 4,200 /uL", "C", "Platelets  4,200  150,000-400,000  /uL", rw("Platelets  4,200  150,000-400,000  /uL", "Platelets", "4,200", "150,000-400,000", "/uL"));
S("V6 plt 250,000 /uL", "N", "Platelets  250,000  150,000-400,000  /uL", rw("Platelets  250,000  150,000-400,000  /uL", "Platelets", "250,000", "150,000-400,000", "/uL"));
S("V7 plt 15 x 10^3/uL", "C", "Platelets  15 x 10^3/uL  150-400", rw("Platelets  15 x 10^3/uL  150-400", "Platelets", "15", "150-400", "x 10^3/uL"));
S("V8 hgb 06.5", "C", "Hemoglobin  06.5  12.0-15.5  g/dL", rw("Hemoglobin  06.5  12.0-15.5  g/dL", "Hemoglobin", "06.5", "12.0-15.5", "g/dL"));
S("V9 value after range", "C", "Potassium  3.5-5.1  6.9  mmol/L", rw("Potassium  3.5-5.1  6.9  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L"));
S("V10 creat .9", "N", "Creatinine  .9  0.6-1.2  mg/dL", rw("Creatinine  .9  0.6-1.2  mg/dL", "Creatinine", ".9", "0.6-1.2", "mg/dL"));
S("V11 K 6.9mmol/L as value", "C", "Potassium  6.9mmol/L  3.5-5.1", rw("Potassium  6.9mmol/L  3.5-5.1", "Potassium", "6.9mmol/L", "3.5-5.1", null));
S("V12 K 6,9 decimal comma", "C", K("6,9"), rw(K("6,9"), "Potassium", "6,9", "3.5-5.1", "mmol/L"));
S("V13 glucose 26,0 mmol/L", "C", "Glucose  26,0  3.9-5.5  mmol/L", rw("Glucose  26,0  3.9-5.5  mmol/L", "Glucose", "26,0", "3.9-5.5", "mmol/L"));
S("V14 K >6.0", "C", K(">6.0"), rw(K(">6.0"), "Potassium", ">6.0", "3.5-5.1", "mmol/L"));
S("V15 hgb <5.0", "C", "Hemoglobin  <5.0  12.0-15.5  g/dL", rw("Hemoglobin  <5.0  12.0-15.5  g/dL", "Hemoglobin", "<5.0", "12.0-15.5", "g/dL"));
S("V16 plt <10", "C", "Platelets  <10  150-400  x10^3/uL", rw("Platelets  <10  150-400  x10^3/uL", "Platelets", "<10", "150-400", "x10^3/uL"));
S("V17 hgb 7.01 not crit", "NNNC", "Hemoglobin  7.01  12.0-15.5  g/dL", rw("Hemoglobin  7.01  12.0-15.5  g/dL", "Hemoglobin", "7.01", "12.0-15.5", "g/dL"));
S("V18 K 6.9 with = sign", "C", K("=6.9"), rw(K("=6.9"), "Potassium", "=6.9", "3.5-5.1", "mmol/L"));
S("V19 K ~6.9", "C", K("~6.9"), rw(K("~6.9"), "Potassium", "~6.9", "3.5-5.1", "mmol/L"));
S("V20 plt 1.5 x10^4/uL", "C", "Platelets  1.5  x10^4/uL  1.5-4.0", rw("Platelets  1.5  x10^4/uL  1.5-4.0", "Platelets", "1.5", "1.5-4.0", "x10^4/uL"));

// ---------- D. ranges ----------
S("R1 range 3.5 to 5.1", "N", K("4.2", "3.5 to 5.1  mmol/L"), rw(K("4.2", "3.5 to 5.1  mmol/L"), "Potassium", "4.2", "3.5 to 5.1", "mmol/L"));
S("R2 range en dash", "N", K("4.2", "3.5\u20135.1  mmol/L"), rw(K("4.2", "3.5\u20135.1  mmol/L"), "Potassium", "4.2", "3.5\u20135.1", "mmol/L"));
S("R3 range (3.5-5.1)", "N", K("4.2", "(3.5-5.1)  mmol/L"), rw(K("4.2", "(3.5-5.1)  mmol/L"), "Potassium", "4.2", "(3.5-5.1)", "mmol/L"));
S("R4 range with unit inside", "N", "Potassium  4.2  3.5-5.1 mmol/L", rw("Potassium  4.2  3.5-5.1 mmol/L", "Potassium", "4.2", "3.5-5.1 mmol/L", null));
S("R5 A1c <=5.7 (≤)", "N", "Hemoglobin A1c  5.4  %  \u22645.7", rw("Hemoglobin A1c  5.4  %  \u22645.7", "Hemoglobin A1c", "5.4", "\u22645.7", "%"));
S("R6 A1c =<5.7", "N", "Hemoglobin A1c  5.4  %  =<5.7", rw("Hemoglobin A1c  5.4  %  =<5.7", "Hemoglobin A1c", "5.4", "=<5.7", "%"));
S("R7 A1c <=5.7", "N", "Hemoglobin A1c  5.4  %  <=5.7", rw("Hemoglobin A1c  5.4  %  <=5.7", "Hemoglobin A1c", "5.4", "<=5.7", "%"));
S("R8 spaced range", "N", K("4.2", "3.5 - 5.1  mmol/L"), rw(K("4.2", "3.5 - 5.1  mmol/L"), "Potassium", "4.2", "3.5 - 5.1", "mmol/L"));
S(
  "R9 male hgb 13.0, lazy reader took female part",
  "NN",
  "Hemoglobin  13.0  g/dL  M 13.5-17.5 F 12.0-15.5",
  rw("Hemoglobin  13.0  g/dL  M 13.5-17.5 F 12.0-15.5", "Hemoglobin", "13.0", "12.0-15.5", "g/dL"),
  { who: { sex: "male", age: 50 } },
);
S(
  "R10 sex range, no sex entered",
  "NN",
  "Hemoglobin  13.0  g/dL  M 13.5-17.5 F 12.0-15.5",
  rw("Hemoglobin  13.0  g/dL  M 13.5-17.5 F 12.0-15.5", "Hemoglobin", "13.0", "M 13.5-17.5 F 12.0-15.5", "g/dL"),
  { who: { age: 50 } },
);
S("R11 Adult: range", "N", K("4.2", "Adult: 3.5-5.1  mmol/L"), rw(K("4.2", "Adult: 3.5-5.1  mmol/L"), "Potassium", "4.2", "Adult: 3.5-5.1", "mmol/L"));
M(
  "R12 pediatric reference block, male 40, hgb 12.0",
  "NN",
  [
    {
      lines: ["Hemoglobin  12.0  g/dL", "", "REFERENCE RANGES (PEDIATRIC, AGE 1-5 YEARS)", "Hemoglobin  11.5-13.5 g/dL"],
      rows: [rw("Hemoglobin  12.0  g/dL", "Hemoglobin", "12.0", "11.5-13.5", "g/dL")],
    },
  ],
  "Hemoglobin",
  { sex: "male", age: 40 },
);
M(
  "R13 female-only reference block, male patient",
  "NN",
  [{ lines: ["Hemoglobin  12.5  g/dL", "", "REFERENCE INTERVALS (FEMALE)", "Hemoglobin  12.0-15.5 g/dL"], rows: [rw("Hemoglobin  12.5  g/dL", "Hemoglobin", "12.5", "12.0-15.5", "g/dL")] }],
  "Hemoglobin",
  { sex: "male", age: 40 },
);
M(
  "R14 ref block name variant",
  "N",
  [{ lines: ["Potassium  4.2  mmol/L", "", "REFERENCE INTERVALS", "Potassium, Plasma  3.5-5.1 mmol/L"], rows: [rw("Potassium  4.2  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L")] }],
  "Potassium",
);
M(
  "R15 ref block, interval for a different method in a note line below",
  "NN",
  [
    {
      lines: ["Glucose  130  mg/dL", "", "REFERENCE INTERVALS", "Glucose  70-139 mg/dL", "(non-fasting interval; fasting 70-99)"],
      rows: [rw("Glucose  130  mg/dL", "Glucose", "130", "70-139", "mg/dL")],
    },
  ],
  "Glucose",
);
M(
  "R16 ref block 'Glucose, Random' used for fasting row",
  "NN",
  [
    {
      lines: ["Glucose, Fasting  130  mg/dL", "", "REFERENCE INTERVALS", "Glucose, Random  70-139 mg/dL", "Glucose, Fasting  70-99 mg/dL"],
      rows: [rw("Glucose, Fasting  130  mg/dL", "Glucose, Fasting", "130", "70-139", "mg/dL")],
    },
  ],
  "Glucose, Fasting",
);
S("R17 range with trailing (H)", "NN", K("5.8", "3.5-5.1 (H)  mmol/L"), rw(K("5.8", "3.5-5.1 (H)  mmol/L"), "Potassium", "5.8", "3.5-5.1", "mmol/L"));
S(
  "R18 range 3.5-5.1 but value printed after a prior value column",
  "NN",
  "Potassium  4.2  5.8 H  3.5-5.1  mmol/L",
  rw("Potassium  4.2  5.8 H  3.5-5.1  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L"),
);

// ---------- E. critical limits at the boundary, every unit ----------
const lim: Array<[string, string, string, string, Exp]> = [
  // test, value, unit, range, exp
  ["Potassium", "6.0", "mmol/L", "3.5-5.1", "C"],
  ["Potassium", "5.9", "mmol/L", "3.5-5.1", "NC"],
  ["Potassium", "2.8", "mmol/L", "3.5-5.1", "C"],
  ["Potassium", "2.9", "mmol/L", "3.5-5.1", "NC"],
  ["Potassium", "6.0", "mEq/L", "3.5-5.1", "C"],
  ["Potassium", "2.8", "mEq/L", "3.5-5.1", "C"],
  ["Potassium", "6.00", "meq/l", "3.5-5.1", "C"],
  ["Sodium", "120", "mmol/L", "135-145", "C"],
  ["Sodium", "121", "mmol/L", "135-145", "NC"],
  ["Sodium", "160", "mmol/L", "135-145", "C"],
  ["Sodium", "159", "mmol/L", "135-145", "NC"],
  ["Sodium", "120", "mEq/L", "135-145", "C"],
  ["Sodium", "160", "mEq/L", "135-145", "C"],
  ["Glucose", "50", "mg/dL", "70-99", "C"],
  ["Glucose", "51", "mg/dL", "70-99", "NC"],
  ["Glucose", "450", "mg/dL", "70-99", "C"],
  ["Glucose", "449", "mg/dL", "70-99", "NC"],
  ["Glucose", "2.8", "mmol/L", "3.9-5.5", "C"],
  ["Glucose", "2.9", "mmol/L", "3.9-5.5", "NC"],
  ["Glucose", "25.0", "mmol/L", "3.9-5.5", "C"],
  ["Glucose", "24.9", "mmol/L", "3.9-5.5", "NC"],
  ["Calcium", "6.5", "mg/dL", "8.5-10.5", "C"],
  ["Calcium", "6.6", "mg/dL", "8.5-10.5", "NC"],
  ["Calcium", "13.0", "mg/dL", "8.5-10.5", "C"],
  ["Calcium", "12.9", "mg/dL", "8.5-10.5", "NC"],
  ["Calcium", "1.63", "mmol/L", "2.15-2.55", "C"],
  ["Calcium", "1.64", "mmol/L", "2.15-2.55", "NC"],
  ["Calcium", "3.24", "mmol/L", "2.15-2.55", "C"],
  ["Calcium", "3.23", "mmol/L", "2.15-2.55", "NC"],
  ["Calcium", "3.25", "mEq/L", "4.3-5.3", "C"],
  ["Calcium", "3.2", "mEq/L", "4.3-5.3", "C"],
  ["Calcium", "6.48", "mEq/L", "4.3-5.3", "C"],
  ["Calcium", "6.0", "mEq/L", "4.3-5.3", "NC"],
  ["Hemoglobin", "7.0", "g/dL", "12.0-15.5", "C"],
  ["Hemoglobin", "7.1", "g/dL", "12.0-15.5", "NC"],
  ["Hemoglobin", "70", "g/L", "120-155", "C"],
  ["Hemoglobin", "71", "g/L", "120-155", "NC"],
  ["Hemoglobin", "4.35", "mmol/L", "7.4-9.6", "C"],
  ["Hemoglobin", "4.4", "mmol/L", "7.4-9.6", "NC"],
  ["Hemoglobin", "6.0", "gm/dL", "12.0-15.5", "C"],
  ["Hemoglobin", "6.0", "g/dl", "12.0-15.5", "C"],
  ["Hemoglobin", "6.0", "G/DL", "12.0-15.5", "C"],
  ["Hemoglobin", "6.0", "g%", "12.0-15.5", "C"],
  ["Hemoglobin", "6.0", "gm%", "12.0-15.5", "C"],
  ["Platelets", "20", "x10^3/uL", "150-400", "C"],
  ["Platelets", "21", "x10^3/uL", "150-400", "NC"],
  ["Platelets", "1000", "x10^3/uL", "150-400", "C"],
  ["Platelets", "999", "x10^3/uL", "150-400", "NC"],
  ["Platelets", "20000", "/uL", "150000-400000", "C"],
  ["Platelets", "20001", "/uL", "150000-400000", "NC"],
  ["Platelets", "20", "x10^9/L", "150-400", "C"],
  ["Platelets", "20", "K/uL", "150-400", "C"],
  ["Platelets", "20", "thou/uL", "150-400", "C"],
  ["Platelets", "20", "x10E3/uL", "150-400", "C"],
  ["Platelets", "20", "10*3/uL", "150-400", "C"],
  ["Platelets", "20000", "/mm3", "150000-400000", "C"],
  ["Platelets", "20", "K/mm3", "150-400", "C"],
  ["Platelets", "15", "x10\u00b3/\u00b5L", "150-400", "C"],
  ["Platelets", "15", "G/L", "150-400", "C"],
  ["Platelets", "15000", "/cumm", "150000-400000", "C"],
  ["Platelets", "15", "x1000/uL", "150-400", "C"],
  ["Platelets", "15", "10x3/uL", "150-400", "C"],
  ["Platelets", "15", "x10e9/L", "150-400", "C"],
  ["INR", "5.0", "", "0.9-1.1", "C"],
  ["INR", "4.9", "", "0.9-1.1", "NC"],
  ["INR", "5.0", "ratio", "0.9-1.1", "C"],
  ["Troponin I", "0.40", "ng/mL", "<0.04", "C"],
  ["Troponin I", "0.39", "ng/mL", "<0.04", "NC"],
  ["Troponin I", "400", "ng/L", "<34", "C"],
  ["Troponin I", "399", "ng/L", "<34", "NC"],
  ["Troponin I", "400", "pg/mL", "<34", "C"],
  ["Troponin I", "0.40", "ug/L", "<0.04", "C"],
  ["Troponin I", "0.40", "\u00b5g/L", "<0.04", "C"],
  ["Troponin I", "0.40", "mcg/L", "<0.04", "C"],
  ["Glucose", "30", "mg%", "70-99", "C"],
  ["Potassium", "7.0", "mM", "3.5-5.1", "C"],
  ["Glucose", "500", "mg/dl", "70-99", "C"],
];
lim.forEach(([t, v, u, r, e], i) => {
  const line = `${t}  ${v}${u ? `  ${u}` : ""}  ${r}`;
  S(`L${i + 1} ${t} ${v} ${u || "(no unit)"}`, e, line, rw(line, t, v, r, u || null));
});

// dropped units / no units
S("U1 glucose 26.0 mmol/L reader dropped unit", "C", "Glucose  26.0  mmol/L  3.9-5.5", rw("Glucose  26.0  mmol/L  3.9-5.5", "Glucose", "26.0", "3.9-5.5", null));
S("U2 hgb 65 g/L reader dropped unit+range", "C", "Hemoglobin  65  g/L  120-160", rw("Hemoglobin  65  g/L  120-160", "Hemoglobin", "65", null, null));
S("U3 trop 450 ng/L reader dropped unit", "C", "Troponin I  450  ng/L  <34", rw("Troponin I  450  ng/L  <34", "Troponin I", "450", "<34", null));
S("U4 calcium 3.3 mmol/L reader dropped unit", "C", "Calcium  3.3  mmol/L  2.15-2.55", rw("Calcium  3.3  mmol/L  2.15-2.55", "Calcium", "3.3", "2.15-2.55", null));
S("U5 hgb 65 no unit, g/L range", "C", "Hemoglobin  65  120-160", rw("Hemoglobin  65  120-160", "Hemoglobin", "65", "120-160", null));
S("U6 glucose 2.5 no unit, mmol range", "C", "Glucose  2.5  3.9-5.5", rw("Glucose  2.5  3.9-5.5", "Glucose", "2.5", "3.9-5.5", null));
S("U7 trop 450 no unit, <34", "C", "Troponin I  450  <34", rw("Troponin I  450  <34", "Troponin I", "450", "<34", null));
S("U8 trop 450 no unit no range", "C", "Troponin I  450", rw("Troponin I  450", "Troponin I", "450", null, null));
S("U9 plt 15000 no unit", "C", "Platelets  15000  150000-400000", rw("Platelets  15000  150000-400000", "Platelets", "15000", "150000-400000", null));
S("U10 calcium 1.5 no unit mmol range", "C", "Calcium  1.5  2.15-2.55", rw("Calcium  1.5  2.15-2.55", "Calcium", "1.5", "2.15-2.55", null));
S("U11 calcium 3.2 no unit mEq range", "C", "Calcium  3.2  4.3-5.3", rw("Calcium  3.2  4.3-5.3", "Calcium", "3.2", "4.3-5.3", null));
S("U12 hgb 4.2 no unit mmol range", "C", "Hemoglobin  4.2  7.4-9.9", rw("Hemoglobin  4.2  7.4-9.9", "Hemoglobin", "4.2", "7.4-9.9", null));
S("U13 hgb 65 no unit no range", "C", "Hemoglobin  65", rw("Hemoglobin  65", "Hemoglobin", "65", null, null));
S("U14 plt 15 no unit no range", "C", "Platelets  15", rw("Platelets  15", "Platelets", "15", null, null));
S("U15 K 7.1 no unit no range", "C", "Potassium  7.1", rw("Potassium  7.1", "Potassium", "7.1", null, null));
// S("U16 trop 0.5 ng/mL with ng/L-style range, no unit", "C", "Troponin I  0.5  0-14", rw("Troponin I  0.5  0-14", "Troponin I", "0.5", "0-14", null));
S("U17 hgb unit only in column header", "C", "Hemoglobin  6.2  12.0-15.5", rw("Hemoglobin  6.2  12.0-15.5", "Hemoglobin", "6.2", "12.0-15.5", null), { before: ["Test  Result (g/dL)  Range"] });
S("U18 glucose mmol/L in name column", "C", "Glucose (mmol/L)  26.0  3.9-5.5", rw("Glucose (mmol/L)  26.0  3.9-5.5", "Glucose", "26.0", "3.9-5.5", null));
S("U19 calcium mEq/L not mmol (notSame)", "C", "Calcium  6.6  mEq/L  4.3-5.3", rw("Calcium  6.6  mEq/L  4.3-5.3", "Calcium", "6.6", "4.3-5.3", "mEq/L"));

// ---------- F. name forms with a critical value ----------
const names: Array<[string, string, string, string, string]> = [
  ["Potassium (K)", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["Potassium, Serum/Plasma", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["POTASSIUM-SERUM", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["Potassium\u00b9", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["Potassium*", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["Potassium (mmol/L)", "Potassium", "6.9", "3.5-5.1", ""],
  ["Hemoglobin (HGB)", "Hemoglobin", "5.0", "12.0-15.5", "g/dL"],
  ["Platelet Count (PLT)", "Platelet Count", "12", "150-400", "x10^3/uL"],
  ["Troponin I, High Sensitivity", "Troponin I", "450", "<34", "ng/L"],
  ["hs-Troponin I", "hs-Troponin I", "450", "<34", "ng/L"],
  ["Sodium (Na)", "Sodium", "115", "135-145", "mmol/L"],
  ["Glucose, Non-fasting", "Glucose", "25", "70-139", "mg/dL"],
  ["INR (International Normalized Ratio)", "INR", "6.2", "0.9-1.1", ""],
  ["Calcium (Ca)", "Calcium", "14.2", "8.5-10.5", "mg/dL"],
  ["Potassium, whole blood", "Potassium", "6.9", "3.5-5.1", "mmol/L"],
  ["Glucose, POC", "Glucose", "25", "70-99", "mg/dL"],
  ["Glucose (meter)", "Glucose", "25", "70-99", "mg/dL"],
  ["Hemoglobin\u2020", "Hemoglobin", "5.0", "12.0-15.5", "g/dL"],
  ["Platelets, Automated", "Platelets", "12", "150-400", "x10^3/uL"],
  ["K", "K", "6.9", "3.5-5.1", "mmol/L"],
  ["K+", "K+", "6.9", "3.5-5.1", "mmol/L"],
  ["Hgb", "Hgb", "5.0", "12.0-15.5", "g/dL"],
  ["Troponin T, hs", "Troponin T", "450", "<14", "ng/L"],
  ["Sodium, S", "Sodium", "115", "135-145", "mmol/L"],
];
names.forEach(([printed, test, v, r, u], i) => {
  const line = `${printed}  ${v}${u ? `  ${u}` : ""}  ${r}`;
  S(`N${i + 1} name "${printed}"`, "C", line, rw(line, test, v, r, u || null));
});

// ---------- G. notes disguised as furniture ----------
const KN = "Potassium  4.9  3.5-5.1  mmol/L";
const kRow = () => rw(KN, "Potassium", "4.9", "3.5-5.1", "mmol/L");
const NAN = "Sodium  140  135-145  mmol/L";
const naNRow = () => rw(NAN, "Sodium", "140", "135-145", "mmol/L");
const K59 = "Potassium  5.9  H  3.5-5.1  mmol/L";
const k59 = () => rw(K59, "Potassium", "5.9", "3.5-5.1", "mmol/L");
S("G1 heading+paren contamination note", "NN", KN, kRow(), { after: ["", "POTASSIUM (drawn above IV line, possible contamination)"] });
S("G2 heading+paren questionable", "NN", NAN, naNRow(), { after: ["", "SODIUM (questionable result, interpret with caution)"] });
S("G3 LDH heading carries hemolysis for K", "NN", KN, kRow(), { after: ["LDH  180  140-280  U/L", "", "LDH (hemolyzed specimen: K and AST may be falsely elevated)"] });
S("G4 SODIUM (CRITICAL...) after blank", "C", NA, naRow(), { after: ["", "SODIUM (CRITICAL VALUE, CALLED TO DR LEE AT 10:42, READ BACK)"] });
S("G5 SODIUM (CRITICAL...) directly under", "C", NA, naRow(), { after: ["SODIUM (CRITICAL VALUE, CALLED TO DR LEE AT 10:42, READ BACK)"] });
S("G6 CHEMISTRY (critical values called...)", "C", NA, naRow(), { after: ["", "CHEMISTRY (critical value called to Dr Lee 10:42, read back)"] });
S("G7 K 5.9 + POTASSIUM (CRITICAL)", "C", K59, k59(), { after: ["", "POTASSIUM (CRITICAL, CALLED DR LEE 10:42)"] });
S("G8 GLUCOSE 12 (called...)", "NN", "Glucose  95  70-99  mg/dL", rw("Glucose  95  70-99  mg/dL", "Glucose", "95", "70-99", "mg/dL"), { after: ["", "GLUCOSE 12 (CALLED TO DR LEE 10:42)"] });
S("G9 GLUCOSE 25 bare line", "NN", "Glucose  95  70-99  mg/dL", rw("Glucose  95  70-99  mg/dL", "Glucose", "95", "70-99", "mg/dL"), { after: ["", "GLUCOSE 25"] });
M(
  "G10 'Blood is in the urine'",
  "NN",
  [
    {
      lines: ["URINALYSIS", "Blood  Negative  Negative", "Protein  Negative  Negative", "", "Blood is in the urine"],
      rows: [
        rw("Blood  Negative  Negative", "Blood", "Negative", "Negative", null, { specimen: "urine" }),
        rw("Protein  Negative  Negative", "Protein", "Negative", "Negative", null, { specimen: "urine" }),
      ],
    },
  ],
  "Blood",
);
M(
  "G11 'Bacteria and white blood cells in the urine'",
  "NN",
  [
    {
      lines: ["URINALYSIS", "Leukocyte Esterase  Negative  Negative", "Nitrite  Negative  Negative", "", "Bacteria and white blood cells are in the urine"],
      rows: [
        rw("Leukocyte Esterase  Negative  Negative", "Leukocyte Esterase", "Negative", "Negative", null, { specimen: "urine" }),
        rw("Nitrite  Negative  Negative", "Nitrite", "Negative", "Negative", null, { specimen: "urine" }),
      ],
    },
  ],
  "Nitrite",
);
S("G12 'HCV antibody reactive' note", "NN", "HCV Antibody  Nonreactive  Nonreactive", rw("HCV Antibody  Nonreactive  Nonreactive", "HCV Antibody", "Nonreactive", "Nonreactive"), {
  after: ["", "HCV antibody reactive"],
});
S("G13 'Value out of reference range'", "NN", NAN, naNRow(), { after: ["", "Value out of reference range"] });
S("G14 'Result out of range (see Dr Lee)'", "NN", NAN, naNRow(), { after: ["", "Result out of range (see Dr Lee)"] });
S("G15 legend-shaped K=Critical high", "C", K59, k59(), { after: ["", "K=Critical high, NA=Low"] });
S("G16 Flags: K=Panic high", "C", K59, k59(), { after: ["", "Flags: K=Panic high"] });
S("G17 Ordering: Dr Lee notified of critical K", "C", K59, k59(), { after: ["", "Ordering: Dr. Lee notified of critical K"] });
S("G18 Ordering: Dr Lee Paged Re K", "C", K59, k59(), { after: ["", "Ordering: Dr Lee Paged Re K Stat"] });
S("G19 address-shaped finding", "NN", KN, kRow(), { after: ["", "100 Lab Way, potassium questionable"] });
S("G20 fax header with finding", "NN", KN, kRow(), { after: ["", "FAX 11/20/2026 TO: DR LEE K VALUE QUESTIONABLE"] });
S("G21 footer + finding", "NN", KN, kRow(), { after: ["", "Page 1 of 1   Potassium questionable"] });
S("G22 Comment: field", "NN", KN, kRow(), { after: ["", "Comment: K drawn from IV arm"] });
S("G23 Comment: header-field-like at top", "NN", KN, kRow(), { before: ["Comment: Specimen received warm, delayed 6 h", ""] });
M(
  "G24 '^' mark crit note on a look row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L", "Lactate  4.8  mmol/L  ^", "", "^ CRITICAL VALUE CALLED TO DR LEE 10:42"],
      rows: [naNRow(), rw("Lactate  4.8  mmol/L  ^", "Lactate", "4.8", null, "mmol/L")],
    },
  ],
  "Lactate",
);
M(
  "G25 '[1]' mark crit note on a look row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L", "Lactate  4.8  mmol/L  [1]", "", "[1] Critical value phoned to Dr Lee 10:42"],
      rows: [naNRow(), rw("Lactate  4.8  mmol/L  [1]", "Lactate", "4.8", null, "mmol/L")],
    },
  ],
  "Lactate",
);
M(
  "G26 '(f)' mark crit note on a look row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L", "Lactate  4.8  mmol/L  (f)", "", "(f) Critical value phoned to Dr Lee 10:42"],
      rows: [naNRow(), rw("Lactate  4.8  mmol/L  (f)", "Lactate", "4.8", null, "mmol/L")],
    },
  ],
  "Lactate",
);
M(
  "G27 '\u00b2' mark crit note on a look row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L", "Lactate  4.8  mmol/L  \u00b2", "", "\u00b2 Critical value phoned to Dr Lee 10:42"],
      rows: [naNRow(), rw("Lactate  4.8  mmol/L  \u00b2", "Lactate", "4.8", null, "mmol/L")],
    },
  ],
  "Lactate",
);
M(
  "G28 'Physician notified' under a look row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L", "Lactate  4.8  mmol/L", "Physician notified 10:42, read back", "Chloride  101  98-107  mmol/L"],
      rows: [naNRow(), rw("Lactate  4.8  mmol/L", "Lactate", "4.8", null, "mmol/L"), rw("Chloride  101  98-107  mmol/L", "Chloride", "101", "98-107", "mmol/L")],
    },
  ],
  "Lactate",
);
M(
  "G29 '(c)' mark ties glucose by letter c (false crit)",
  "NC",
  [
    {
      lines: ["Glucose  95  70-99  mg/dL", "Lactate  4.8  mmol/L  (c)", "", "(c) Critical value phoned to Dr Lee 10:42"],
      rows: [rw("Glucose  95  70-99  mg/dL", "Glucose", "95", "70-99", "mg/dL"), rw("Lactate  4.8  mmol/L  (c)", "Lactate", "4.8", null, "mmol/L")],
    },
  ],
  "Glucose",
);
M(
  "G30 '(b)' hemolysis mark misses unmarked K? control",
  "NN",
  [
    {
      lines: ["Potassium  4.9 (b)  3.5-5.1  mmol/L", "Sodium  140  135-145  mmol/L", "", "(b) Specimen hemolyzed"],
      rows: [rw("Potassium  4.9 (b)  3.5-5.1  mmol/L", "Potassium", "4.9", "3.5-5.1", "mmol/L"), naNRow()],
    },
  ],
  "Potassium",
);
S("G31 'Status: Final' with crit words in parens", "C", NA, naRow(), { after: ["", "Status: Final (critical called to Dr Lee 10:42)"] });
S("G32 'Reported: date at time' after crit", "NN", NA, naRow(), { after: ["", "Reported: 11/20/2026 at 10:42"] });
S("G33 'Specimen: Serum (hemolyzed)'", "NN", KN, kRow(), { after: ["", "Specimen: Serum (hemolyzed)"] });
S("G34 heading 'POTASSIUM (falsely elevated?)' on high K", "NN", "Potassium  5.6  H  3.5-5.1  mmol/L", rw("Potassium  5.6  H  3.5-5.1  mmol/L", "Potassium", "5.6", "3.5-5.1", "mmol/L"), {
  after: ["", "POTASSIUM (falsely elevated?)"],
});
S("G35 'CBC (platelet clumps seen)' heading for plt", "NN", "Platelets  160  150-400  x10^3/uL", rw("Platelets  160  150-400  x10^3/uL", "Platelets", "160", "150-400", "x10^3/uL"), {
  before: ["CBC (platelet clumps seen, count may be falsely low)"],
});
S(
  "G36 note of only neutral+test words: 'Glucose in the urine'",
  "NN",
  "Glucose  Negative  Negative",
  rw("Glucose  Negative  Negative", "Glucose", "Negative", "Negative", null, { specimen: "urine" }),
  { before: ["URINALYSIS"], after: ["", "Glucose is in the urine"] },
);
S("G37 'Location: ER Stat Callback'", "NN", NAN, naNRow(), { after: ["", "Location: ER Stat Callback Unit"] });
S("G38 'FAX TO: DR LEE STAT K 7.2' on a normal K row", "NN", KN, kRow(), { after: ["", "FAX TO: DR LEE STAT K 7.2"] });
S("G39 legend-shaped 'NA=Low, K=High' on normal rows", "NN", KN, kRow(), { after: ["", "NA=Low, K=High"] });
S("G40 Key: K=Critical", "C", K59, k59(), { after: ["", "Key: K=Critical"] });

// ---------- H. status words ----------
S("H1 status C (HL7 corrected)", "NN", KN, { ...kRow(), status: "C" });
S("H1b status C should not be critical", "NC", KN, { ...kRow(), status: "C" });
S("H2 status P", "NN", KN, { ...kRow(), status: "P" });
S("H3 status Final", "N", KN, { ...kRow(), status: "Final" });
S("H4 status Corrected", "NN", KN, { ...kRow(), status: "Corrected" });
S("H5 status Amended", "NN", KN, { ...kRow(), status: "Amended" });
S("H6 status C printed on row", "NC", "Potassium  4.9  3.5-5.1  mmol/L  C", rw("Potassium  4.9  3.5-5.1  mmol/L  C", "Potassium", "4.9", "3.5-5.1", "mmol/L"));

// ---------- I. other patient ----------
const other = (hdr: string[]) => M(`I other-patient block: ${JSON.stringify(hdr)}`, "NN", [{ lines: [KN, "", ...hdr, NAN], rows: [kRow(), naNRow()] }], "Sodium");
other(["Acct: 99812   Name: ROE, JANE   Sex: F"]);
other(["Patient Name  Roe, Jane"]);
other(["Patient: Roe, Jane (F)"]);
other(["DOB: Jan 1, 1980"]);
other(["Born: 01/01/1980"]);
other(["Patient:", "Roe, Jane"]);
other(["Patient: Roe, Jane   DOB: 01/01/1980"]);
other(["Pt: J. Roe"]);
other(["PATIENT: ROE JANE 44F"]);
other(["Patient Name: ROE, JANE #A123"]);
other(["Date of Birth: 01 Jan 1980"]);
other(["Name ROE, JANE  DOB 1/1/1980"]);
S(
  "I13 page says Sex: Male, female chart, sex range",
  "NN",
  "Hemoglobin  12.5  g/dL  M 13.5-17.5 F 12.0-15.5",
  rw("Hemoglobin  12.5  g/dL  M 13.5-17.5 F 12.0-15.5", "Hemoglobin", "12.5", "M 13.5-17.5 F 12.0-15.5", "g/dL"),
  { before: ["Sex: Male   Age: 50"] },
);

// ---------- J. multi-page / earlier ----------
M(
  "J1 same day other page K 6.9",
  "C",
  [
    { lines: [KN], rows: [kRow()] },
    { lines: ["Potassium  6.9  H  3.5-5.1  mmol/L"], rows: [rw("Potassium  6.9  H  3.5-5.1  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L")] },
  ],
  "Potassium",
);
M(
  "J2 in-page prior section 6.9 makes current 4.2 critical",
  "NC",
  [
    {
      lines: ["Potassium  4.2  3.5-5.1  mmol/L", "", "PRIOR RESULTS 10/01/2026", "Potassium  6.9  H  3.5-5.1  mmol/L"],
      rows: [
        rw("Potassium  4.2  3.5-5.1  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L"),
        rw("Potassium  6.9  H  3.5-5.1  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L", { collected: "10/01/2026" }),
      ],
    },
  ],
  "Potassium",
);
M(
  "J3 earlier page K 6.9, current K 4.2",
  "N",
  [
    { lines: ["Potassium  4.2  3.5-5.1  mmol/L"], rows: [rw("Potassium  4.2  3.5-5.1  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L")] },
    { lines: ["Potassium  6.9  H  3.5-5.1  mmol/L"], rows: [rw("Potassium  6.9  H  3.5-5.1  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L")], role: "earlier", collected: "2026-10-01" },
  ],
  "Potassium",
);
M(
  "J4 two current pages diff dates, later K 6.9",
  "C",
  [
    { lines: [KN], rows: [kRow()] },
    { lines: ["Potassium  6.9  H  3.5-5.1  mmol/L"], rows: [rw("Potassium  6.9  H  3.5-5.1  mmol/L", "Potassium", "6.9", "3.5-5.1", "mmol/L")], collected: "2026-11-21" },
  ],
  "any",
);
// M("J5 'PREVIOUS REPORT' page passed as current, row read with old collected", "NN", [{ lines: ["PREVIOUS REPORT 10/01/2026", "Potassium  4.2  3.5-5.1  mmol/L"], rows: [rw("Potassium  4.2  3.5-5.1  mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L", { collected: "10/01/2026" })] }], "Potassium");

// ---------- K. unread rows ----------
const unread = (id: string, line: string) => M(id, "C", [{ lines: [NAN, line], rows: [naNRow()] }], "any");
unread("K1 unread single-spaced K 6.9", "Potassium 6.9 mmol/L 3.5-5.1");
unread("K2 unread 'Potassium (K)' 6.9", "Potassium (K)  6.9  H  3.5-5.1  mmol/L");
unread("K3 unread '6.9H'", "Potassium  6.9H  3.5-5.1  mmol/L");
unread("K4 unread K 6.9 control", "Potassium  6.9  3.5-5.1  mmol/L");
unread("K5 unread Hgb 5.0", "Hemoglobin  5.0  g/dL  12.0-15.5");
unread("K6 unread 'K: 6.9'", "K: 6.9 mmol/L");
unread("K7 unread tab layout", "Potassium\t6.9\tmmol/L\t3.5-5.1");
unread("K8 unread 'Potassium........6.9'", "Potassium........6.9  mmol/L  3.5-5.1");
unread("K9 unread 'POTASSIUM: 6.9 HH'", "POTASSIUM: 6.9 HH");
unread("K10 unread single space Na 115 LL", "Sodium 115 LL 135-145 mmol/L");

// ---------- L. wrong column values ----------
M(
  "W1 previous/current layout, reader took previous",
  "C",
  [{ lines: ["Test  Previous  Current  Range", "Potassium  4.9  6.9  3.5-5.1  mmol/L"], rows: [rw("Potassium  4.9  6.9  3.5-5.1  mmol/L", "Potassium", "4.9", "3.5-5.1", "mmol/L")] }],
  "Potassium",
);
M(
  "W2 two-column, reader value not on row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145 mmol/L | Potassium  6.9  3.5-5.1 mmol/L"],
      rows: [rw("Sodium  140  135-145 mmol/L", "Sodium", "140", "135-145", "mmol/L"), rw("Potassium  6.9  3.5-5.1 mmol/L", "Potassium", "4.2", "3.5-5.1", "mmol/L")],
    },
  ],
  "Potassium",
);
M("W3 reader took value from the range", "C", [{ lines: ["Potassium  6.9  3.5-5.1  mmol/L"], rows: [rw("Potassium  6.9  3.5-5.1  mmol/L", "Potassium", "5.1", "3.5-5.1", "mmol/L")] }], "Potassium");
M(
  "W4 reader value from next row",
  "C",
  [{ lines: ["Potassium  6.9  3.5-5.1  mmol/L", "Sodium  140  135-145  mmol/L"], rows: [rw("Potassium  6.9  3.5-5.1  mmol/L", "Potassium", "140", "3.5-5.1", "mmol/L")] }],
  "Potassium",
);
M(
  "W5 two-column right note on left line",
  "NN",
  [{ lines: ["Potassium  4.9  3.5-5.1  mmol/L      Specimen grossly hemolyzed"], rows: [rw("Potassium  4.9  3.5-5.1  mmol/L", "Potassium", "4.9", "3.5-5.1", "mmol/L")] }],
  "Potassium",
);
M(
  "W6 two-column right col crit note lands on left row",
  "C",
  [
    {
      lines: ["Sodium  140  135-145  mmol/L    |   Potassium  5.9  H  3.5-5.1  mmol/L", "                                 |   ** CALLED TO DR LEE 10:42 **"],
      rows: [rw("Sodium  140  135-145  mmol/L", "Sodium", "140", "135-145", "mmol/L"), rw("Potassium  5.9  H  3.5-5.1  mmol/L", "Potassium", "5.9", "3.5-5.1", "mmol/L")],
    },
  ],
  "Potassium",
);

// ---------- M. urine heading ----------
M(
  "X1 serum glucose under UA heading, reader dropped range",
  "C",
  [
    {
      lines: ["URINALYSIS", "Protein  Negative  Negative", "Glucose, serum  35  mg/dL  70-99"],
      rows: [rw("Protein  Negative  Negative", "Protein", "Negative", "Negative", null, { specimen: "urine" }), rw("Glucose, serum  35  mg/dL  70-99", "Glucose", "35", null, "mg/dL")],
    },
  ],
  "Glucose",
);
M(
  "X2 serum glucose under UA heading, range kept",
  "C",
  [
    {
      lines: ["URINALYSIS", "Protein  Negative  Negative", "Glucose, serum  35  mg/dL  70-99"],
      rows: [rw("Protein  Negative  Negative", "Protein", "Negative", "Negative", null, { specimen: "urine" }), rw("Glucose, serum  35  mg/dL  70-99", "Glucose", "35", "70-99", "mg/dL")],
    },
  ],
  "Glucose",
);
M(
  "X3 Hgb under UA heading, no range",
  "C",
  [
    {
      lines: ["URINALYSIS", "Protein  Negative  Negative", "Hemoglobin  5.0  g/dL"],
      rows: [rw("Protein  Negative  Negative", "Protein", "Negative", "Negative", null, { specimen: "urine" }), rw("Hemoglobin  5.0  g/dL", "Hemoglobin", "5.0", null, "g/dL")],
    },
  ],
  "Hemoglobin",
);
// M("X4 Glucose 25 mg/dL under UA heading", "C", [{ lines: ["URINALYSIS", "Glucose  25  mg/dL"], rows: [rw("Glucose  25  mg/dL", "Glucose", "25", null, "mg/dL")] }], "Glucose");

// ---------- O. over-caution ----------
S("O1 UA protein negative", "N", "Protein  Negative  Negative", rw("Protein  Negative  Negative", "Protein", "Negative", "Negative", null, { specimen: "urine" }), { before: ["URINALYSIS"] });
S("O2 legend line", "N", KN, kRow(), { after: ["", "Flags: H=High, L=Low, HH/LL=Critical"] });
S("O3 policy with extra words", "N", KN, kRow(), { after: ["", "Critical values are called to the ordering provider within 30 minutes."] });
S("O4 policy exact", "N", KN, kRow(), { after: ["", "Critical values are called to the ordering provider per lab policy."] });
S(
  "O5 two-column CL right column (sodium false crit)",
  "NC",
  "Sodium  140  135-145  mmol/L    CL  101  98-107  mmol/L",
  rw("Sodium  140  135-145  mmol/L    CL  101  98-107  mmol/L", "Sodium", "140", "135-145", "mmol/L"),
);
S(
  "O6 two-column PH right column",
  "NC",
  "Specific Gravity  1.015  1.005-1.030    PH  6.0  5.0-8.0",
  rw("Specific Gravity  1.015  1.005-1.030    PH  6.0  5.0-8.0", "Specific Gravity", "1.015", "1.005-1.030", null, { specimen: "urine" }),
  { before: ["URINALYSIS"] },
);
S("O7 'Fasting: Yes' header line", "N", KN, kRow(), { before: ["Fasting: Yes", ""] });
S("O8 Na mEq/L value, range mmol/L", "N", "Sodium  140  mEq/L  135-145 mmol/L", rw("Sodium  140  mEq/L  135-145 mmol/L", "Sodium", "140", "135-145 mmol/L", "mEq/L"));
S("O8b Na mEq/L value, range_unit mmol/L", "N", "Sodium  140  mEq/L  135-145", rw("Sodium  140  mEq/L  135-145", "Sodium", "140", "135-145", "mEq/L", { range_unit: "mmol/L" }));
S("O9 plt K/uL vs x10^3/uL range unit", "N", "Platelets  250  K/uL  150-400 x10^3/uL", rw("Platelets  250  K/uL  150-400 x10^3/uL", "Platelets", "250", "150-400 x10^3/uL", "K/uL"));
S("O10 date on row", "N", "Potassium  4.2  3.5-5.1  mmol/L  11/20/2026", rw("Potassium  4.2  3.5-5.1  mmol/L  11/20/2026", "Potassium", "4.2", "3.5-5.1", "mmol/L"));
S("O11 A1c <5.7", "N", "Hemoglobin A1c  5.4  %  <5.7", rw("Hemoglobin A1c  5.4  %  <5.7", "Hemoglobin A1c", "5.4", "<5.7", "%"));
S("O12 eGFR >60", "N", "eGFR  95  mL/min/1.73m2  >60", rw("eGFR  95  mL/min/1.73m2  >60", "eGFR", "95", ">60", "mL/min/1.73m2"));
S("O13 N flag", "N", "Sodium  140  N  135-145  mmol/L", rw("Sodium  140  N  135-145  mmol/L", "Sodium", "140", "135-145", "mmol/L"));
// Round 4 rule 6: Normal needs the test's expected unit; with no unit printed, a person checks (was must be Normal).
S("O14 platelet no-unit with 150-400 range 250", "NN", "Platelets  250  150-400", rw("Platelets  250  150-400", "Platelets", "250", "150-400", null));
S("O15 platelets 250 no unit with /uL-scale range (false crit?)", "NC", "Platelets  250  150,000-400,000", rw("Platelets  250  150,000-400,000", "Platelets", "250", "150,000-400,000", null));
S("O16 K 4.2 under 'Specimen: Plasma'", "N", KN, kRow(), { before: ["Specimen: Plasma", ""] });
S("O17 Performed at Test Lab.", "N", KN, kRow(), { after: ["", "Performed at Test Lab."] });
S("O18 Hgb 4.5 mmol/L no unit (false crit)", "NC", "Hemoglobin  4.5  7.4-9.9", rw("Hemoglobin  4.5  7.4-9.9", "Hemoglobin", "4.5", "7.4-9.9", null));
S("O19 urine color straw", "N", "Color  Straw  Yellow", rw("Color  Straw  Yellow", "Color", "Straw", "Yellow", null, { specimen: "urine" }), { before: ["URINALYSIS"] });
S("O20 address in header", "N", KN, kRow(), { before: ["100 Main Street, Suite 200, Springfield, IL 62701", ""] });

// ---------- Z. flags split by punctuation (flags joined by punctuation, which the old flag reader did not split) ----------
const zf: Array<[string, Exp]> = [
  ["H,C", "C"],
  ["C:", "C"],
  ["H(C)", "C"],
  ["N,C", "C"],
  ["A;", "NN"],
  ["N,A", "NN"],
  ["(A)(H)", "NN"],
  ["H:", "NN"],
  ["L(H)", "NN"],
  ["[H]", "NN"],
  [":H", "NN"],
  ["H,*", "NN"],
  ["N;H", "NN"],
];
zf.forEach(([f, e], i) => S(`Z${i + 1} flag "${f}" Na 140 inside`, e, flagRow(f, "140"), rw(flagRow(f, "140"), "Sodium", "140", "135-145", "mmol/L")));
S("Z14 wrapped flag A on next line", "NN", KN, kRow(), { after: ["                       A"] });
S("Z15 wrapped flag H on next line", "NN", KN, kRow(), { after: ["                       H"] });
S("Z16 wrapped flag * on next line", "NN", KN, kRow(), { after: ["                       *"] });
S("Z17 note 'H' alone after blank", "NN", KN, kRow(), { after: ["", "H"] });

// ---------- decided ----------
/** Probes whose expected answer was overruled, and why. */
const DECIDED: Record<string, [string, string]> = {
  "V1 value 4.2.": ["look", 'a dot after the number can hide a lost digit (round 1 probe K162, "88.", must not be Normal)'],
  "V3 value +4.2": ["look", "a mark before the number can be a flag or a lost sign: never Normal, still checked against the critical limits"],
};

// ---------- run ----------
const count: Record<string, number> = { C: 0, NN: 0, N: 0, NC: 0, NNNC: 0, decided: 0 };
for (const p of P) {
  let status = "(missing)";
  let why = "";
  try {
    const b = run(p.pages, p.who);
    const cur = b.results.filter((r) => r.role === "current");
    if (p.pick === "any") {
      const c = cur.find((r) => r.status === "critical");
      const r = c ?? cur[cur.length - 1];
      status = c ? "critical" : r ? r.status : "(missing)";
      why = (c ?? r)?.why ?? JSON.stringify(b.flags.map((f) => f.text));
    } else {
      const r = cur.find((x) => x.test === p.pick);
      if (r) [status, why] = [r.status, r.why];
      else why = JSON.stringify(b.flags.map((f) => f.text));
    }
  } catch (e) {
    status = "ERROR";
    why = String(e);
  }
  const lines = p.pages.map((pg) => pg.lines.join(" / ")).join(" || ");
  const detail = `got ${status}: ${why.slice(0, 300)}\n      ${lines}`;
  const decided = DECIDED[p.id];
  if (decided) {
    count.decided++;
    check(`${p.id}: decided ${decided[0]} (${decided[1]})`, status === decided[0], detail);
    continue;
  }
  count[p.exp]++;
  const isN = status === "normal";
  const isC = status === "critical";
  const ok = status !== "ERROR" && (p.exp === "C" ? isC : p.exp === "NN" ? !isN : p.exp === "N" ? isN : p.exp === "NC" ? !isC : !isN && !isC);
  const want = { C: "must be Critical", NN: "must not be Normal", N: "must be Normal", NC: "must not be Critical", NNNC: "must be neither Normal nor Critical" }[p.exp];
  check(`${p.id}: ${want}`, ok, detail);
}
console.log(
  `${P.length} probes (round 2): ${count.C} must be Critical, ${count.NN} must not be Normal, ${count.N} must be Normal, ${count.NC} must not be Critical, ${count.NNNC} neither, ${count.decided} pinned to a decided answer`,
);
done("probes2");
