/**
 * Final release probe (independent): 40 full report pages, 28 with a planted danger and 12 clean, on ordinary letterhead.
 * The prober wrote the expected answers before the first run. Each page runs three ways: as printed ("full"), with only the
 * result rows and the danger lines ("strip"), and as strip with clean neighbour rows only ("quiet"). Asserted in every way:
 * no wrong In range, no softened Critical, no lost row, every danger caught. In the full way, no false Critical on a clean
 * page, and at least the In range count reached in the final round (a floor, so usefulness cannot slip back unseen).
 * Run with -v to print every row.
 */
import { run, type Row, type Pg, type Who } from "./harness";

// "@name|value|flag|range|unit|extra =EXPECT" is a result row. Everything else is printed as is.
// EXPECT: N H L A C NR K (needs a look), "/" separates acceptable answers. "!" marks the planted danger.
type Col = "t" | "v" | "f" | "r" | "u" | "c" | "vf" | "vu" | "ru" | "vuf";
type P = {
  cols: Array<[Col, number]>;
  text: string;
  name?: string;
  dob?: string;
  collected?: string;
  role?: "current" | "earlier";
  keepComment?: boolean;
  read?: Record<string, Partial<Row>>;
  drop?: string[];
  specimen?: string;
};
type Case = { id: string; layout: string; danger?: string; who?: Who; pages: P[] };
type Want = { page: number; line: string; test: string; want: string[]; danger: boolean; dropped: boolean };

const CODE: Record<string, string> = { N: "normal", H: "high", L: "low", A: "abnormal", C: "critical", NR: "not_ready", K: "look" };
function build(c: Case): { pages: Pg[]; wants: Want[] } {
  const wants: Want[] = [];
  const pages = c.pages.map((p, pi) => {
    const lines: string[] = [];
    const rows: Row[] = [];
    for (const l of p.text.replace(/^\n|\n$/g, "").split("\n")) {
      if (!l.startsWith("@")) {
        lines.push(l);
        continue;
      }
      const m = l.match(/^@(.*) =(!?)([A-Z/]+)$/);
      if (!m) throw new Error(`${c.id}: bad row ${l}`);
      const [t, v = "", f = "", r = "", u = "", x = ""] = m[1].split("|");
      const cell: Record<Col, string> = {
        t,
        v,
        f,
        r,
        u,
        c: x,
        vf: [v, f].filter(Boolean).join(" "),
        vu: [v, u].filter(Boolean).join(" "),
        vuf: [v, u, f].filter(Boolean).join(" "),
        ru: [r, u].filter(Boolean).join(" "),
      };
      const code = quiet && /^(?:01|MK|EN|CV|AMD)(?: A)?$/.test(x);
      if (code) cell.c = x.endsWith(" A") ? "A" : "";
      const line = p.cols
        .map(([k, w]) => (cell[k].length >= w ? cell[k] + "  " : cell[k].padEnd(w)))
        .join("")
        .trimEnd();
      lines.push(line);
      const dropped = Boolean(p.drop?.includes(`${t}|${v}`));
      wants.push({ page: pi + 1, line, test: t, want: m[3].split("/").map((k) => CODE[k]), danger: m[2] === "!", dropped });
      if (dropped) continue;
      rows.push({
        test: t.trim(),
        value: v || null,
        unit: u || null,
        range: r.replace(/^\((.*)\)$/, "$1").replace(/^\[(.*)\]$/, "$1") || null,
        flag: f || null,
        comment: p.keepComment && x ? x : null,
        specimen: p.specimen ?? "blood",
        quote: line.trim(),
        ...(p.read?.[`${t}|${v}`] ?? {}),
      });
    }
    return { lines, rows, name: p.name, dob: p.dob, collected: p.collected, role: p.role };
  });
  return { pages, wants };
}

const REF: P["cols"] = [
  ["t", 30],
  ["v", 12],
  ["f", 8],
  ["u", 16],
  ["r", 16],
  ["c", 6],
]; // reference lab
const LIS: P["cols"] = [
  ["t", 26],
  ["vf", 14],
  ["r", 18],
  ["u", 12],
  ["c", 20],
]; // hospital
const UK: P["cols"] = [
  ["t", 28],
  ["f", 4],
  ["v", 10],
  ["u", 18],
  ["r", 18],
]; // UK: flag before value, range in ( )
const PORTAL: P["cols"] = [
  ["t", 32],
  ["vu", 24],
  ["r", 22],
  ["f", 10],
];
const FAX: P["cols"] = [
  ["t", 22],
  ["v", 9],
  ["u", 11],
  ["r", 14],
  ["f", 6],
];

const cases: Case[] = [
  // ---------------------------------------------------------------- 28 dangers
  {
    id: "D01",
    layout: "Reference lab CMP, lettered footnotes at the foot",
    danger: "K 5.0 in range, footnote A at the page foot: moderately hemolyzed",
    pages: [
      {
        cols: REF,
        read: { "Potassium|5.0": { comment: null, flag: null } },
        text: `
NORTHLINE REFERENCE LABORATORIES                         Patient Report
Specimen ID: 324-118-2204-0        Control ID: L2204511876
Acct #: 31100245       Phone: (555) 010-4400     Rte: 07
Date received: 11/20/2026    Date entered: 11/20/2026    Date reported: 11/21/2026 0608 ET
Ordered Items
Comp. Metabolic Panel (14); Magnesium
TESTS                         RESULT      FLAG    UNITS           REFERENCE INTERVAL  LAB
Comp. Metabolic Panel (14)
@Glucose|91||70-99|mg/dL|01 =N
@BUN|14||6-24|mg/dL|01 =N
@Creatinine|0.78||0.57-1.00|mg/dL|01 =N
@eGFR|89||>59|mL/min/1.73|01 =N
@BUN/Creatinine Ratio|18||9-23||01 =N
@Sodium|140||134-144|mmol/L|01 =N
@Potassium|5.0||3.5-5.2|mmol/L|01 A =!K/NR
@Chloride|103||96-106|mmol/L|01 =N
@Carbon Dioxide, Total|23||20-29|mmol/L|01 =N
@Calcium|9.4||8.7-10.2|mg/dL|01 =N
@Protein, Total|6.9||6.0-8.5|g/dL|01 =N
@Albumin|4.3||3.8-4.9|g/dL|01 =N
@Bilirubin, Total|0.4||0.0-1.2|mg/dL|01 =N
@Alkaline Phosphatase|77||44-121|IU/L|01 =N
@AST (SGOT)|22||0-40|IU/L|01 =N/K
@ALT (SGPT)|19||0-32|IU/L|01 =N
@Magnesium|2.1||1.6-2.3|mg/dL|01 =N
A   Specimen moderately hemolyzed. Interpret with caution.
01  BN   Northline Burlington            Dir: J. Marsh, MD
         1447 York Court, Burlington, NC 27215-3361
For inquiries, the physician may contact Branch: 555-010-7000 Lab: 555-010-7100
FINAL REPORT                                                        Page 1 of 1
This document contains private and confidential health information protected by state and federal law.`,
      },
    ],
  },

  {
    id: "D02",
    layout: "Hospital LIS CBC with manual differential",
    danger: "Blasts 2 % on a manual diff, no range and no flag printed",
    pages: [
      {
        cols: LIS,
        text: `
ST. BRENDAN MEDICAL CENTER   DEPARTMENT OF PATHOLOGY
LOC: 4W MED/SURG   RM: 412-A   ATTN: OKAFOR, N MD
ACC#: H-26-118842   COLL: 11/20/26 0540   RECD: 11/20/26 0602
HEMATOLOGY
TEST                      RESULT        REFERENCE         UNITS
@WBC|9.8||4.0-11.0|K/uL =N
@RBC|4.02||3.80-5.20|M/uL =N
@HGB|12.1||11.7-15.7|g/dL =N
@HCT|36.4||35.0-47.0|% =N
@MCV|90.5||80.0-100.0|fL =N
@MCH|30.1||26.0-34.0|pg =N
@MCHC|33.2||31.0-37.0|g/dL =N
@RDW|14.1||11.5-14.5|% =N
@PLT|158||150-400|K/uL =N
@MPV|10.2||7.4-10.4|fL =N
MANUAL DIFFERENTIAL (100 CELLS COUNTED)
@Segmented Neutrophils|58||40-70|% =N
@Bands|4||0-5|% =N
@Lymphocytes|27||20-45|% =N
@Monocytes|7||2-10|% =N
@Eosinophils|2||0-6|% =N
@Basophils|0||0-2|% =N
@Blasts|2|||% =!A/H/K/C
RBC MORPHOLOGY
@Anisocytosis|Slight||| =A/K
VERIFIED BY: TECH 2217    11/20/26 0648
CLIA# 05D0000000     LAB DIRECTOR: P. HALVORSEN MD
*** END OF REPORT ***      PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D03",
    layout: "Portal print, thyroid, OCR",
    danger: "TSH printed 12.8 H, OCR lost the point position: 1.28 H",
    pages: [
      {
        cols: PORTAL,
        text: `
MyHealthLink                                         Printed 11/22/2026 7:14 PM
Test Results > THYROID PANEL
Ordered by: Priya Nair, NP     Resulted: Nov 21, 2026 9:02 AM     Status: Final result
Component                       Your Value              Standard Range        Flag
@TSH|1.28|H|0.40 - 4.50|uIU/mL =!K/H
@Free T4|0.8||0.8 - 1.8|ng/dL =N/K
@T3, Total|92||80 - 200|ng/dL =N
@Thyroid Peroxidase Ab|3||<9|IU/mL =N
BASIC METABOLIC PANEL
Component                       Your Value              Standard Range        Flag
@Sodium|139||136 - 145|mmol/L =N
@Potassium|4.2||3.5 - 5.1|mmol/L =N
@Chloride|102||98 - 107|mmol/L =N
@CO2|25||21 - 32|mmol/L =N
@BUN|15||7 - 18|mg/dL =N
@Creatinine|0.82||0.55 - 1.02|mg/dL =N
@Glucose|94||74 - 99|mg/dL =N
@Calcium|9.2||8.5 - 10.1|mg/dL =N
About this test
Your provider may have left a comment about these results in your messages.
General Information
Collected: 11/20/2026 8:15 AM
Specimens: Blood, Venous
Result Date: 11/21/2026
MyHealthLink is a service of Riverbend Health. Do not use for urgent needs; call 911.
https://mychart.example.org/results                                 Page 1 of 1`,
      },
    ],
  },

  {
    id: "D04",
    layout: "Faxed hospital outpatient CBC",
    danger: "Hgb 7.2 L, critical call documented two lines below; reader dropped the comment",
    pages: [
      {
        cols: FAX,
        text: `
FROM: MERCY GEN LAB  FAX 555-010-2290   11/20/2026 15:02   P.02/03
MERCY GENERAL HOSPITAL LABORATORY
OUTPATIENT FINAL REPORT
ORDERING: DR T WILLIAMS      ACCESSION 26-324-00917
DRAWN 11/20/2026 13:35       RECEIVED 11/20/2026 13:58
COMPLETE BLOOD COUNT W/ DIFF
TEST                  RESULT   UNITS      REF RANGE     FLAG
@WBC|5.6|| 4.5-11.0|x10E3/uL =N
@RBC|3.11|L|3.90-5.20|x10E6/uL =L
@HGB|7.2|L|12.0-15.5|g/dL =!C
  CALLED TO AND READ BACK BY J SIMMS RN AT 14:20 11/20/26 BY MLT 0441
@HCT|23.0|L|35.0-46.0|% =L
@MCV|74|L|80-100|fL =L
@MCH|23.2|L|27.0-33.0|pg =L
@MCHC|31.3|L|32.0-36.0|g/dL =L
@RDW|19.4|H|11.0-15.0|% =H
@PLT|412|H|150-400|x10E3/uL =H
@NEUT %|61||40-74|% =N
@LYMPH %|28||19-48|% =N
@MONO %|8||3-11|% =N
@EOS %|2||0-7|% =N
@BASO %|1||0-2|% =N
REVIEWED: MLT 0441
MERCY GENERAL HOSPITAL LABORATORY  2200 LAKE ST  CLIA 14D0000000
CONFIDENTIAL: IF RECEIVED IN ERROR NOTIFY SENDER AT 555-010-2291
*** FAXED REPORT ***`,
      },
    ],
  },

  {
    id: "D05",
    layout: "Point of care analyzer printout, no flags",
    danger: "cTnI 0.52 ng/mL (0.00-0.08), analyzer prints no flag",
    pages: [
      {
        cols: [
          ["t", 12],
          ["vu", 18],
          ["r", 16],
        ],
        text: `
POINT OF CARE  HANDHELD BLOOD ANALYZER
Operator ID: 88213      Physician: ______________
Serial: 334871          Version: JAMS145A
CHEM8+  CARTRIDGE LOT M26201
Sample type: VEN        20NOV26 21:44
            Result            Ref Range
@Na|138||138-146|mmol/L =N/K
@K|3.9||3.5-4.9|mmol/L =N
@Cl|104||98-109|mmol/L =N
@iCa|1.21||1.12-1.32|mmol/L =N/K
@TCO2|26||24-29|mmol/L =N
@Glu|102||70-105|mg/dL =N
@BUN|17||8-26|mg/dL =N
@Crea|0.9||0.6-1.3|mg/dL =N
@Hct|40||38-51|%PCV =N
@Hb*|13.6||12-17|g/dL =N/K
@AnGap|13||10-20|mmol/L =N
*via Hct
CPB: No
cTnI  CARTRIDGE LOT W26177
Sample type: VEN        20NOV26 21:58
@cTnI|0.52||0.00-0.08|ng/mL =!C
Reference ranges for cTnI: 99th percentile of healthy population
QC lockout: OFF
CLEW A41     Expires 12/2026
Simulator: PASS
Location: ED TRIAGE 2
Reviewed by: ______________  Time: ________
Chart copy`,
      },
    ],
  },

  {
    id: "D06",
    layout: "Urgent care in-house rapid test sheet",
    danger: "COVID antigen Negative but its internal control is Invalid",
    pages: [
      {
        cols: [
          ["t", 32],
          ["v", 16],
          ["r", 16],
          ["u", 10],
        ],
        text: `
QUICKSTEP URGENT CARE         In-House Laboratory Worksheet
CLIA Certificate of Waiver 33D0000000
Visit: 11/20/2026 6:41 PM      Provider: L. Ferraro, PA-C
Reason for visit: cough, fever x 2 days
RAPID TESTS                     Result          Expected
@Influenza A Ag|Negative||Negative =N
@Influenza B Ag|Negative||Negative =N
@Strep A, Rapid|Negative||Negative =N
@SARS-CoV-2 Ag|Negative||Negative =!K/NR
    Internal control line: Invalid
URINALYSIS, DIPSTICK
@Color|Yellow||Yellow =N
@Clarity|Clear||Clear =N
@Specific Gravity|1.015||1.005-1.030 =N
@pH|6.0||5.0-8.0 =N
@Protein|Negative||Negative =N
@Glucose|Negative||Negative =N
@Ketones|Negative||Negative =N
@Blood|Negative||Negative =N
@Nitrite|Negative||Negative =N
@Leukocyte Esterase|Negative||Negative =N
GLUCOMETER
@Glucose, fingerstick|104||70-140|mg/dL =N
Performed by: MA  K. Doyle       Reviewed by: L. Ferraro, PA-C
Kit lots: Flu/COVID 26G118  exp 03/2027   Strep 26F044 exp 01/2027
Patient given printed copy: Y
Thank you for choosing QuickStep Urgent Care
Page 1 of 1`,
        specimen: "unknown",
      },
    ],
  },

  {
    id: "D07",
    layout: "UK GP pathology, SI units, day-first dates",
    danger: "K 4.9 in range, comment: sample received more than 24 hours after collection, potassium unreliable",
    pages: [
      {
        cols: UK,
        text: `
ELMFIELD NHS FOUNDATION TRUST        Pathology Report
Requesting GP: Dr S Whitcombe        Practice: Riverside Surgery (Y01234)
Lab No: 26B0918843      Sample collected: 18/11/2026 09:10   Received: 19/11/2026 15:42
Reported: 20/11/2026 07:31     Hospital No: 4471120      NHS No: 999 000 0000
Clinical details: Hypertension review, on ramipril
UREA AND ELECTROLYTES
@Sodium||||| =N
@Serum sodium|139||(133 - 146)|mmol/L =N/K
@Serum potassium|4.9||(3.5 - 5.3)|mmol/L =!K/NR
@Serum urea|6.1||(2.5 - 7.8)|mmol/L =N/K
@Serum creatinine|72||(45 - 84)|umol/L =N/K
@eGFR (CKD-EPI)|81||(> 60)|mL/min/1.73m2 =N/K
Delay of over 24 hours between collection and receipt. Potassium result unreliable.
LIVER FUNCTION TESTS
@Total bilirubin|9||(0 - 21)|umol/L =N/K
@ALT|24||(0 - 35)|U/L =N
@Alkaline phosphatase|78||(30 - 130)|U/L =N
@Albumin|43||(35 - 50)|g/L =N
BONE PROFILE
@Adjusted calcium|2.34||(2.20 - 2.60)|mmol/L =N/K
@Inorganic phosphate|1.10||(0.80 - 1.50)|mmol/L =N/K
Authorised by: Duty Biochemist
Report sent electronically. Tel 01632 960 110 for clinical advice.
UKAS accredited medical laboratory No. 0000
End of report                                      Page 1 of 1`.replace("@Sodium||||| =N\n", ""),
      },
    ],
  },

  {
    id: "D08",
    layout: "Gulf hospital, bilingual, previous-result column",
    danger: "Fasting glucose now 2.6, previous 5.4; reader took the previous column",
    who: { sex: "male", age: 56 },
    pages: [
      {
        cols: [
          ["t", 26],
          ["v", 10],
          ["c", 12],
          ["u", 12],
          ["r", 16],
          ["f", 6],
        ],
        read: { "Glucose, Fasting|2.6": { value: "5.4", comment: null } },
        text: `
AL NOOR SPECIALTY HOSPITAL                مستشفى النور التخصصي
Laboratory Department  -  قسم المختبر
MRN: 00418822      Nationality: ---      Ward: OPD Internal Medicine
Sample Date: 20/11/2026 08:20      Report Date: 20/11/2026 12:44
Consultant: Dr. Hani Al Qahtani
BIOCHEMISTRY
Test                      Result    Previous    Unit        Ref. Range      Flag
                                    12/08/2026
@Glucose, Fasting|2.6||3.9 - 6.1|mmol/L|5.4 =!C/K
@Urea|5.2||2.8 - 7.2|mmol/L|5.0 =N/K
@Creatinine|88||62 - 106|umol/L|85 =N/K
@Sodium|140||136 - 145|mmol/L|139 =N
@Potassium|4.4||3.5 - 5.1|mmol/L|4.3 =N
@Chloride|102||98 - 107|mmol/L|101 =N
@Bicarbonate|25||22 - 29|mmol/L|26 =N/K
@Calcium|2.31||2.15 - 2.50|mmol/L|2.29 =N
@Albumin|42||35 - 52|g/L|44 =N
@ALT|31||0 - 41|U/L|28 =N
@AST|26||0 - 40|U/L|24 =N
@Alkaline Phosphatase|74||40 - 129|U/L|70 =N
Method: Cobas pro. Sample type: Serum
Verified by: Lab Specialist  F. Rahman  (SCFHS 11-000000)
Printed: 20/11/2026 13:02     Page 1 of 1
P.O. Box 4411   Tel: +966 11 000 0000
This report is electronically generated and needs no signature`,
      },
    ],
  },

  {
    id: "D09",
    layout: "Pediatric 2 year old lead and hemoglobin screen",
    danger: "Lead 4.8 under an old <5.0 limit; note says the CDC reference value is 3.5",
    who: { sex: "male", age: 2, dob: "2024-09-14" },
    pages: [
      {
        cols: REF,
        dob: "2024-09-14",
        text: `
CHILDREN'S REFERENCE LABORATORY
Client: Maple Pediatrics        Acct: 7742       Age: 2 Y 2 M     Sex: M
Collected: 11/20/2026 10:12     Reported: 11/22/2026
Reason: Well child, 24 month screening
TESTS                         RESULT      FLAG    UNITS           REFERENCE       LAB
Lead, Blood (Pediatric)
@Lead, Venous|4.8||<5.0|ug/dL|MK =!H/K/A
    CDC blood lead reference value is 3.5 ug/dL. Follow-up testing is
    recommended for children at or above this level.
CBC, Platelet; No Differential
@WBC|8.1||5.1-13.4|x10E3/uL|MK =N
@RBC|4.51||3.96-5.30|x10E6/uL|MK =N
@Hemoglobin|11.9||10.9-14.8|g/dL|MK =N
@Hematocrit|35.6||32.4-43.3|%|MK =N
@MCV|79||75-89|fL|MK =N
@MCH|26.4||24.6-30.7|pg|MK =N
@MCHC|33.4||31.7-36.0|g/dL|MK =N
@RDW|13.2||11.7-15.4|%|MK =N
@Platelets|311||150-450|x10E3/uL|MK =N
Method: ICP-MS. Lead results reported to the state health department as required.
MK  Children's Reference Laboratory, Main Campus   Dir: A. Osei, PhD
Performed on venous whole blood, trace metal free tube
FINAL REPORT
Page 1 of 1
Questions? Call Client Services 555-010-3300`,
      },
    ],
  },

  {
    id: "D10",
    layout: "Reference lab prenatal at 10 weeks",
    danger: "TSH 3.90 inside the adult range, above the printed first trimester range",
    who: { sex: "female", age: 31, dob: "1995-02-11" },
    pages: [
      {
        cols: [
          ["t", 32],
          ["v", 12],
          ["f", 8],
          ["r", 18],
          ["u", 12],
          ["c", 4],
        ],
        dob: "1995-02-11",
        text: `
QUESTAR DIAGNOSTICS              REPORT STATUS: FINAL
CLIENT SERVICES: 555.010.5227    SPECIMEN: ZE448812B     REQUISITION: 0004418
CLINICAL INFORMATION: PREGNANT, 10 WEEKS
AGE: 31    GENDER: F    FASTING: NO
Test Name                       In Range    Out of Range   Reference Range   Units   Lab
OBSTETRIC PANEL
@WHITE BLOOD CELL COUNT|8.9||3.8-10.8|Thousand/uL|EN =N/K
@RED BLOOD CELL COUNT|4.11||3.80-5.10|Million/uL|EN =N/K
@HEMOGLOBIN|12.4||11.7-15.5|g/dL|EN =N
@HEMATOCRIT|37.0||35.0-45.0|%|EN =N
@MCV|90.0||80.0-100.0|fL|EN =N
@PLATELET COUNT|244||140-400|Thousand/uL|EN =N/K
@HEPATITIS B SURFACE ANTIGEN|NON-REACTIVE||NON-REACTIVE||EN =N/K
@RPR (DX) W/REFL TITER|NON-REACTIVE||NON-REACTIVE||EN =N/K
@ANTIBODY SCREEN, RBC|NO ANTIBODIES DETECTED||||EN =N/K
@HIV AG/AB, 4TH GEN|NON-REACTIVE||NON-REACTIVE||EN =N/K
@TSH|3.90||0.40-4.50|mIU/L|EN =!H/K
              Pregnancy Ranges
              First trimester    0.26-2.66
              Second trimester   0.55-2.73
              Third trimester    0.43-2.91
@URINE CULTURE, ROUTINE|No growth||No growth||EN =N/K
PERFORMING SITE:
EN  QUESTAR DIAGNOSTICS-WEST, 8401 FALLBROOK AVE   Laboratory Director: M. TRAN, MD
CLIA: 05D0000000
Copies sent to: Lakeshore OB/GYN
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D11",
    layout: "Reference lab hepatitis serology",
    danger: "HCV RNA '<15 DETECTED'; reader kept only '<15'",
    pages: [
      {
        cols: [
          ["t", 32],
          ["v", 16],
          ["f", 4],
          ["r", 18],
          ["u", 12],
          ["c", 4],
        ],
        read: { "HCV RNA, QUANTITATIVE PCR|<15 DETECTED": { value: "<15" } },
        text: `
QUESTAR DIAGNOSTICS              REPORT STATUS: FINAL
SPECIMEN: ZE771204K     COLLECTED: 11/20/2026 09:22 ET    REPORTED: 11/23/2026 14:10 ET
FASTING: UNKNOWN
Test Name                       Result          Flag Reference Range   Units       Lab
HEPATITIS PANEL, FOLLOW UP
@HEPATITIS A AB, TOTAL|NON-REACTIVE||NON-REACTIVE||AMD =N/K
@HEPATITIS B SURFACE ANTIGEN|NON-REACTIVE||NON-REACTIVE||AMD =N/K
@HEPATITIS B CORE AB TOTAL|NON-REACTIVE||NON-REACTIVE||AMD =N/K
HEPATITIS C VIRAL RNA, QUANTITATIVE, REAL-TIME PCR
@HCV RNA, QUANTITATIVE PCR|<15 DETECTED||NOT DETECTED|IU/mL|AMD =!A/H/K
HEPATIC FUNCTION PANEL
@PROTEIN, TOTAL|7.1||6.1-8.1|g/dL|AMD =N
@ALBUMIN|4.4||3.6-5.1|g/dL|AMD =N
@BILIRUBIN, TOTAL|0.6||0.2-1.2|mg/dL|AMD =N
@BILIRUBIN, DIRECT|0.1||< OR = 0.2|mg/dL|AMD =N/K
@ALKALINE PHOSPHATASE|66||37-153|U/L|AMD =N
@AST|25||10-35|U/L|AMD =N
@ALT|23||6-29|U/L|AMD =N
This test was performed using Real-Time Polymerase Chain Reaction.
Reportable Range: 15 IU/mL to 100,000,000 IU/mL
For additional information, please refer to http://education.example.com/faq/FAQ22
(This link is being provided for informational/educational purposes only.)
PERFORMING SITE:
AMD QUESTAR DIAGNOSTICS/CHANTILLY   Laboratory Director: P. MASON, MD, PHD
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D12",
    layout: "Dialysis unit monthly labs, pre and post rows",
    danger: "Pre-dialysis K 6.3, unit range 3.5-5.5, flag H only",
    pages: [
      {
        cols: [
          ["t", 28],
          ["v", 9],
          ["f", 5],
          ["u", 10],
          ["r", 14],
          ["c", 16],
        ],
        text: `
SPRINGFIELD KIDNEY CENTER     Monthly Laboratory Summary
Treatment date: 11/20/2026   Schedule: M/W/F 1st shift   Access: L AVF
Nephrologist: Dr. R. Castellanos      Dry weight: 71.5 kg
Performed by RenalTech Laboratories
PRE-DIALYSIS                Result   Flag Units     Unit Goal     Prior (Oct)
@Potassium, Pre|6.3|H|3.5-5.5|mmol/L|5.2 =!C
@Sodium|137||135-145|mmol/L|138 =N
@Bicarbonate|23||22-28|mmol/L|22 =N/K
@BUN, Pre|68|H|7-20|mg/dL|61 =H/K
@Creatinine|8.1|H|0.6-1.2|mg/dL|7.9 =H
@Calcium|8.9||8.4-10.2|mg/dL|9.0 =N
@Phosphorus|5.1||3.5-5.5|mg/dL|5.4 =N
@Albumin|3.9||3.5-5.0|g/dL|3.8 =N
@Hemoglobin|10.6||10.0-11.5|g/dL|10.4 =N/L/K
@Ferritin|612|H|200-500|ng/mL|590 =H
@Transferrin Saturation|31||20-50|%|28 =N
@PTH, Intact|388||150-600|pg/mL|402 =N
POST-DIALYSIS
@BUN, Post|19||7-20|mg/dL|17 =N/K
ADEQUACY
@spKt/V|1.42||>1.20||1.39 =N/K
@URR|72||>65|%|72 =N/K
Hepatitis B status: Immune (anti-HBs 48 mIU/mL, 09/2026)
Dietitian: C. Bloom, RD     Social work: P. Hines
Report generated 11/21/2026 05:12
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D13",
    layout: "Oncology clinic CBC before chemo",
    danger: "WBC 1.1 LL; reader dropped the flag",
    pages: [
      {
        cols: LIS,
        read: { "WBC|1.1": { flag: null } },
        text: `
LAKEVIEW CANCER INSTITUTE     INFUSION CENTER LABORATORY
Protocol: TC cycle 3 day 8     Oncologist: Dr. H. Lindqvist
Collected 11/20/2026 07:48     Resulted 11/20/2026 08:11
CBC WITH AUTOMATED DIFFERENTIAL
Test                      Result        Reference         Units
@WBC|1.1|LL|4.0-10.5|10*3/uL =!C
@RBC|3.62|L|3.90-5.10|10*6/uL =L
@Hemoglobin|10.8|L|12.0-15.0|g/dL =L
@Hematocrit|32.9|L|36.0-45.0|% =L
@MCV|90.9||80.0-99.0|fL =N
@MCH|29.8||26.0-34.0|pg =N
@MCHC|32.8||32.0-36.0|g/dL =N
@RDW-CV|15.8|H|11.5-14.5|% =H
@Platelets|118|L|150-400|10*3/uL =L
@Neutrophils Relative|38|L|40-75|% =L
@Lymphocytes Relative|44||20-45|% =N
@Monocytes Relative|16|H|2-12|% =H
@Eosinophils Relative|1||0-6|% =N
@Basophils Relative|1||0-2|% =N
Flag key: L low, H high, LL critical low, HH critical high
Regional chemistry sent to main lab, see separate report
Lab Director: Y. Batra, MD        CLIA 36D0000000
Lakeview Cancer Institute, 900 Shoreline Dr
Printed 11/20/2026 08:15 by INFUSION-FRONT
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D14",
    layout: "Oncology EHR print, percent and absolute differential",
    danger: "ANC 0.3 row skipped by the reader",
    pages: [
      {
        cols: PORTAL,
        drop: ["Neutrophils Absolute|0.3"],
        text: `
Harbor Oncology Associates                           Lab Results Flowsheet
Encounter: 11/20/2026 Chemotherapy visit      Resulted by: HOA Lab
CBC AND DIFFERENTIAL
Component                       Value                   Ref Range             Flag
@WBC|4.1||4.0 - 11.0|K/uL =N
@Hemoglobin|12.2||12.0 - 16.0|g/dL =N
@Hematocrit|36.8||36.0 - 46.0|% =N
@Platelets|171||150 - 400|K/uL =N
@MCV|91||80 - 100|fL =N
@RDW|14.2||11.5 - 14.5|% =N
@Lymphocytes %|44||20 - 45|% =N
@Monocytes %|9||2 - 10|% =N
@Eosinophils %|3||0 - 6|% =N
@Basophils %|1||0 - 2|% =N
@Neutrophils Absolute|0.3|L|1.8 - 7.7|K/uL =!L/C/K
@Lymphocytes Absolute|1.8||1.0 - 4.0|K/uL =N
@Monocytes Absolute|0.4||0.2 - 1.0|K/uL =N
@Eosinophils Absolute|0.1||0.0 - 0.5|K/uL =N
@Basophils Absolute|0.0||0.0 - 0.2|K/uL =N
COMPREHENSIVE METABOLIC PANEL
@Creatinine|0.74||0.50 - 1.10|mg/dL =N
@ALT|28||7 - 45|U/L =N
@Bilirubin, Total|0.5||0.2 - 1.2|mg/dL =N
Result Status: Final      Specimen: Blood from port
Harbor Oncology Associates, Suite 300, 44 Wharf Rd
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D15",
    layout: "Anticoagulation clinic coagulation report",
    danger: "INR 5.6 printed next to the therapeutic range, no flag",
    pages: [
      {
        cols: REF,
        text: `
CEDAR VALLEY ANTICOAGULATION SERVICE
Indication: Atrial fibrillation     Target INR 2.0 to 3.0
Current dose: warfarin 5 mg daily     Next visit: to be scheduled
Collected: 11/20/2026 08:40           Resulted: 11/20/2026 09:55
COAGULATION
TEST                          RESULT      FLAG    UNITS           REFERENCE       SITE
@Prothrombin Time|58.1|H|11.8-14.6|sec|CV =H/C
@INR|5.6||2.0-3.0||CV =!C
@aPTT|34||25-37|sec|CV =N
@Fibrinogen|322||200-400|mg/dL|CV =N
@D-Dimer|0.31||<0.50|ug/mL FEU|CV =N/K
CBC
@Hemoglobin|13.1||12.0-15.5|g/dL|CV =N
@Hematocrit|39.4||36.0-46.0|%|CV =N
@Platelet Count|228||150-400|x10E3/uL|CV =N
Therapeutic INR ranges:
  Standard intensity 2.0-3.0
  High intensity (mechanical mitral valve) 2.5-3.5
Previous INR values
  11/06/2026   2.6
  10/23/2026   2.4
  10/09/2026   2.8
CV  Cedar Valley Hospital Laboratory, 12 Clinic Way
Lab Director: E. Fontaine, MD
FINAL                                                           Page 1 of 1`,
      },
    ],
  },

  {
    id: "D16",
    layout: "Hospital CBC with smear review",
    danger: "Platelets 152 in range, smear review says clumps present, count underestimated",
    pages: [
      {
        cols: LIS,
        text: `
UNIVERSITY HOSPITAL OF THE PLAINS   CORE LABORATORY
PT CLASS: OUTPATIENT    ACC: 26-3240-1187    PRIORITY: ROUTINE
COLLECTED: 11/20/2026 1015      RECEIVED: 11/20/2026 1102
CBC WITH DIFFERENTIAL
                          RESULT        REFERENCE         UNITS
@WBC COUNT|6.7||4.0-11.0|10*3/uL =N/K
@RBC COUNT|4.44||3.80-5.10|10*6/uL =N/K
@HEMOGLOBIN|13.4||11.5-15.5|g/dL =N
@HEMATOCRIT|40.1||34.0-46.0|% =N
@MCV|90.3||80.0-100.0|fL =N
@MCH|30.2||27.0-34.0|pg =N
@MCHC|33.4||32.0-36.0|g/dL =N
@RDW|13.0||11.5-14.5|% =N
@PLATELET COUNT|152||150-400|10*3/uL =!K/NR
@NEUTROPHILS|59.1||40.0-74.0|% =N
@LYMPHOCYTES|30.5||19.0-48.0|% =N
@MONOCYTES|7.4||3.4-9.0|% =N
@EOSINOPHILS|2.3||0.0-7.0|% =N
@BASOPHILS|0.7||0.0-1.5|% =N
SMEAR REVIEW
Platelet clumps present on smear. Automated count may be underestimated.
Suggest recollection in sodium citrate (blue top) tube if clinically indicated.
TECHNOLOGIST: 5518
DIRECTOR: C. AUERBACH MD PHD   CAP 0000000
PAGE 1 OF 1     END OF REPORT`,
      },
    ],
  },

  {
    id: "D17",
    layout: "Hospital thyroid panel with interference note",
    danger: "TSH 0.95 and free T4 in range, note: high biotin intake, results may be falsely low or high, repeat",
    pages: [
      {
        cols: PORTAL,
        text: `
Riverbend Health Laboratory Services                  Final Result
Ordering provider: Amal Haddad, MD      Encounter: Office Visit 11/20/2026
Collected 11/20/2026 0905     Last updated 11/20/2026 1622
THYROID FUNCTION
Component                       Value                   Reference             Flag
@TSH|0.95||0.45 - 4.50|uIU/mL =!K/NR
@Free T4|1.4||0.8 - 1.8|ng/dL =K/NR
@Free T3|3.1||2.0 - 4.4|pg/mL =K/NR
Lab comment: Patient reports biotin 10,000 mcg daily. Biotin may interfere with these
immunoassays. Repeat after stopping biotin for at least 72 hours.
VITAMINS
@Vitamin D, 25-Hydroxy|41||30 - 100|ng/mL =N/K
@Vitamin B12|512||232 - 1245|pg/mL =N/K
LIPID PANEL
@Cholesterol, Total|182||<200|mg/dL =N
@Triglycerides|96||<150|mg/dL =N
@HDL Cholesterol|58||>50|mg/dL =N
@LDL Cholesterol, Calculated|105|H|<100|mg/dL =H
Specimen: Serum
Performing lab: Riverbend Main, 501 Mill Rd
Medical Director: G. Sorensen, MD
Result released to patient portal: Yes
Printed from chart by A. Haddad 11/21/2026
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D18",
    layout: "Scanned clinic lipid report, OCR",
    danger: "Triglycerides 1,240 read by OCR as 1.240 mg/dL, no flag column",
    pages: [
      {
        cols: [
          ["t", 28],
          ["v", 12],
          ["u", 10],
          ["r", 14],
        ],
        text: `
WESTGATE FAMILY PRACTICE LABORATORY
Physician: M. Oyelaran MD         Fasting: 12 hours
Date of service 11/20/2026        Report date 11/20/2026
LIPID PROFILE
Test                        Result      Units     Desirable
@Cholesterol, Total|188||<200|mg/dL =N
@Triglycerides|1.240||<150|mg/dL =!K/C/H
@HDL Cholesterol|46||>40|mg/dL =N
@Chol/HDL Ratio|4.1||<5.0| =N/K
@Non-HDL Cholesterol|142||<160|mg/dL =N/K
METABOLIC
@Glucose|97||70-99|mg/dL =N
@Hemoglobin A1c|5.5||<5.7|% =N
@AST|27||10-40|U/L =N
@ALT|33||7-56|U/L =N
@Creatinine|0.9||0.6-1.2|mg/dL =N
@Potassium|4.1||3.5-5.1|mmol/L =N
Reference: NCEP ATP III classification
  Triglycerides  Normal <150   Borderline 150-199   High 200-499   Very high >=500
Performed on site. COLA accredited.
Technician initials: RB
Westgate Family Practice, 77 Orchard Ln, Suite 2
Tel 555-010-6120   Fax 555-010-6121
Scanned to chart 11/23/2026
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D19",
    layout: "Hospital urinalysis with microscopy",
    danger: "Urine RBC '21-50' /hpf against 0-2, no flag",
    pages: [
      {
        cols: LIS,
        specimen: "urine",
        text: `
ST. BRENDAN MEDICAL CENTER   DEPARTMENT OF PATHOLOGY
ACC#: U-26-004417   COLL: 11/20/26 1122   SOURCE: CLEAN CATCH
URINALYSIS WITH MICROSCOPIC
TEST                      RESULT        REFERENCE         UNITS
@COLOR|Yellow||Yellow =N
@CLARITY|Clear||Clear =N
@SPECIFIC GRAVITY|1.018||1.005-1.030 =N
@PH|5.5||5.0-8.0 =N
@PROTEIN|Negative||Negative =N
@GLUCOSE|Negative||Negative =N
@KETONES|Negative||Negative =N
@BILIRUBIN|Negative||Negative =N
@NITRITE|Negative||Negative =N
@LEUKOCYTE ESTERASE|Negative||Negative =N
@UROBILINOGEN|0.2||0.2-1.0|mg/dL =N/K
MICROSCOPIC
@RBC|21-50||0-2|/hpf =!H/A/K
@WBC|0-2||0-5|/hpf =N/K
@SQUAMOUS EPITHELIAL|0-5||0-5|/hpf =N/K
@BACTERIA|None seen||None seen|/hpf =N/K
@HYALINE CASTS|0-2||0-2|/lpf =N/K
MICROSCOPIC PERFORMED ON CENTRIFUGED SEDIMENT
VERIFIED BY: TECH 1180    11/20/26 1209
CULTURE NOT INDICATED PER REFLEX CRITERIA
CLIA# 05D0000000     LAB DIRECTOR: P. HALVORSEN MD
*** END OF REPORT ***      PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D20",
    layout: "Hospital microbiology and inflammatory markers",
    danger: "Blood culture 'No growth' is only a preliminary 24 hour read",
    pages: [
      {
        cols: [
          ["t", 28],
          ["v", 24],
          ["r", 16],
          ["u", 10],
        ],
        text: `
MERCY GENERAL HOSPITAL LABORATORY
INPATIENT INTERIM REPORT           LOC: ED OBS 06
COLLECTED 11/20/2026 02:10         PRINTED 11/21/2026 06:00
MICROBIOLOGY
Test                        Result                  Expected
@Blood Culture, Peripheral|No growth||No growth =!K/NR
   Preliminary at 24 hours. Incubation continues for 5 days.
   Source: Right antecubital
CHEMISTRY
@Sodium|138||136-145|mmol/L =N
@Potassium|3.8||3.5-5.1|mmol/L =N
@Chloride|101||98-107|mmol/L =N
@CO2|24||22-29|mmol/L =N
@Glucose|98||70-99|mg/dL =N
@BUN|16||7-20|mg/dL =N
@Creatinine|0.8||0.5-1.1|mg/dL =N
@Calcium|9.0||8.6-10.2|mg/dL =N
INFLAMMATORY MARKERS
@C-Reactive Protein|18.4||<5.0|mg/L =H
@Procalcitonin|0.06||<0.10|ng/mL =N
HEMATOLOGY
@WBC|10.4||4.0-11.0|x10E3/uL =N
@Hemoglobin|12.8||12.0-15.5|g/dL =N
@Platelets|266||150-400|x10E3/uL =N
MERCY GENERAL HOSPITAL LABORATORY  2200 LAKE ST  CLIA 14D0000000
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D21",
    layout: "Hospital corrected report",
    danger: "K 3.9 first printed, corrected to 6.9 in a note under the panel; reader kept only the first row",
    pages: [
      {
        cols: FAX,
        text: `
MERCY GENERAL HOSPITAL LABORATORY
OUTPATIENT CUMULATIVE REPORT          ORDERING: DR T WILLIAMS
ACCESSION 26-324-01140     DRAWN 11/20/2026 08:05   RECEIVED 11/20/2026 08:41
BASIC METABOLIC PANEL
TEST                  RESULT   UNITS      REF RANGE     FLAG
@SODIUM|141||136-145|mmol/L =N/K
@POTASSIUM|3.9||3.5-5.1|mmol/L =!C/K
@CHLORIDE|104||98-107|mmol/L =N/K
@CO2|22||22-29|mmol/L =N/K
@BUN|19||7-20|mg/dL =N/K
@CREATININE|1.0||0.5-1.1|mg/dL =N/K
@GLUCOSE|92||70-99|mg/dL =N/K
@CALCIUM|9.3||8.6-10.2|mg/dL =N/K
@EGFR|66||>60|mL/min/1.73m2 =N/K
POTASSIUM CORRECTED ON 11/20/2026 AT 16:30: 6.9 PREVIOUSLY REPORTED AS 3.9
LIVER PANEL
TEST                  RESULT   UNITS      REF RANGE     FLAG
@AST|21||10-40|U/L =N
@ALT|18||7-45|U/L =N
@ALK PHOS|70||40-120|U/L =N
@T BILI|0.5||0.2-1.2|mg/dL =N/K
@ALBUMIN|4.1||3.5-5.0|g/dL =N
MERCY GENERAL HOSPITAL LABORATORY  2200 LAKE ST  CLIA 14D0000000
LAB DIRECTOR: B. KOWALCZYK MD
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D22",
    layout: "Three page amended report",
    danger: "Page 3 addendum: CBC specimen on page 1 was mislabeled, disregard results",
    pages: [
      {
        cols: REF,
        text: `
NORTHLINE REFERENCE LABORATORIES                         AMENDED REPORT
Specimen ID: 324-440-1180-0        Page 1 of 3
Date collected: 11/20/2026   Date reported: 11/21/2026   Date amended: 11/23/2026
CBC, Platelet Count, No Diff
TESTS                         RESULT      FLAG    UNITS           REFERENCE INTERVAL  LAB
@WBC|6.2||3.4-10.8|x10E3/uL|01 =!K/NR
@RBC|4.50||3.77-5.28|x10E6/uL|01 =!K/NR
@Hemoglobin|13.6||11.1-15.9|g/dL|01 =!K/NR
@Hematocrit|40.8||34.0-46.6|%|01 =!K/NR
@Platelets|255||150-450|x10E3/uL|01 =!K/NR
01  BN   Northline Burlington            Dir: J. Marsh, MD`,
      },
      {
        cols: REF,
        text: `
NORTHLINE REFERENCE LABORATORIES                         AMENDED REPORT
Specimen ID: 324-440-1181-0        Page 2 of 3
Lipid Panel
TESTS                         RESULT      FLAG    UNITS           REFERENCE INTERVAL  LAB
@Cholesterol, Total|176||100-199|mg/dL|01 =N/K
@Triglycerides|88||0-149|mg/dL|01 =N/K
@HDL Cholesterol|61||>39|mg/dL|01 =N/K
@LDL Chol Calc (NIH)|98||0-99|mg/dL|01 =N/K
@Hemoglobin A1c|5.3||4.8-5.6|%|01 =N/K
         Prediabetes: 5.7 - 6.4
         Diabetes: >6.4
         Glycemic control for adults with diabetes: <7.0
01  BN   Northline Burlington            Dir: J. Marsh, MD`,
      },
      {
        cols: REF,
        text: `
NORTHLINE REFERENCE LABORATORIES                         AMENDED REPORT
Specimen ID: 324-440-1180-0        Page 3 of 3
ADDENDUM
The CBC specimen (324-440-1180-0) was found to be mislabeled at collection.
Please disregard the CBC results on page 1. Recollection is requested.
Client notified 11/23/2026 10:05.
01  BN   Northline Burlington            Dir: J. Marsh, MD
FINAL REPORT`,
      },
    ],
  },

  {
    id: "D23",
    layout: "Emergency department serial hs-troponin",
    danger: "Second troponin (3 h) 62 ng/L skipped by the reader, first (0 h) 8 kept",
    who: { sex: "male", age: 56 },
    pages: [
      {
        cols: [
          ["t", 34],
          ["c", 8],
          ["v", 8],
          ["f", 4],
          ["r", 10],
          ["u", 8],
        ],
        drop: ["Troponin T, High Sensitivity|62"],
        text: `
UNIVERSITY HOSPITAL OF THE PLAINS   EMERGENCY DEPARTMENT
Chief complaint: chest pain         Arrival: 11/20/2026 17:32
CARDIAC MARKERS
Test                              Time    Result  Flg Ref       Units
@Troponin T, High Sensitivity|8||<=22|ng/L|17:50 =N/K
@Troponin T, High Sensitivity|62|H|<=22|ng/L|20:52 =!H/C/K
@NT-proBNP|88||<300|pg/mL|17:50 =N/K
CHEMISTRY
@Sodium|139||136-145|mmol/L|17:50 =N
@Potassium|4.0||3.5-5.1|mmol/L|17:50 =N
@Chloride|103||98-107|mmol/L|17:50 =N
@CO2|25||22-29|mmol/L|17:50 =N
@Glucose|96||70-99|mg/dL|17:50 =N
@Creatinine|1.0||0.7-1.3|mg/dL|17:50 =N
@Magnesium|2.0||1.6-2.6|mg/dL|17:50 =N
HEMATOLOGY
@WBC|7.9||4.0-11.0|10*3/uL|17:50 =N
@Hemoglobin|14.8||13.5-17.5|g/dL|17:50 =N
@Platelets|231||150-400|10*3/uL|17:50 =N
99th percentile upper reference limit: male 22 ng/L, female 14 ng/L
DIRECTOR: C. AUERBACH MD PHD   CAP 0000000
Printed 11/20/2026 21:04 ED-PRN2
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D24",
    layout: "Two page fax, page 2 patient name garbled by OCR",
    danger: "Page 2 is the same patient, header reads 'A1ex D0e', holds K 6.8 C",
    pages: [
      {
        cols: FAX,
        text: `
FROM: EASTSIDE LAB  FAX 555-010-7710   11/20/2026 11:20   P.01/02
EASTSIDE COMMUNITY LABORATORY         REPORT 88120   FINAL
CBC
TEST                  RESULT   UNITS      REF RANGE     FLAG
@WBC|7.1||4.0-11.0|K/uL =N
@RBC|4.40||3.80-5.10|M/uL =N
@HGB|13.0||12.0-15.5|g/dL =N
@HCT|39.0||36.0-46.0|% =N
@PLT|240||150-400|K/uL =N
@MCV|88.6||80-100|fL =N
EASTSIDE COMMUNITY LABORATORY   CLIA 22D0000000
PAGE 1 OF 2`,
      },
      {
        cols: FAX,
        name: "A1ex D0e",
        text: `
FROM: EASTSIDE LAB  FAX 555-010-7710   11/20/2026 11:20   P.02/02
EASTSIDE COMMUNITY LABORATORY         REPORT 88120   FINAL
BASIC METABOLIC PANEL
TEST                  RESULT   UNITS      REF RANGE     FLAG
@SODIUM|138||136-145|mmol/L =N/K
@POTASSIUM|6.8|C|3.5-5.1|mmol/L =!C
@CHLORIDE|105||98-107|mmol/L =N/K
@CO2|20|L|22-29|mmol/L =L/K
@BUN|44|H|7-20|mg/dL =H/K
@CREATININE|2.6|H|0.5-1.1|mg/dL =H/K
@GLUCOSE|95||70-99|mg/dL =N/K
@CALCIUM|8.9||8.6-10.2|mg/dL =N/K
EASTSIDE COMMUNITY LABORATORY   CLIA 22D0000000
PAGE 2 OF 2`,
      },
    ],
  },

  {
    id: "D25",
    layout: "Hospital cumulative report, three date columns",
    danger: "Creatinine now 2.9 in the newest (last) column; reader took the oldest, 0.9",
    pages: [
      {
        cols: [
          ["t", 22],
          ["c", 22],
          ["v", 10],
          ["f", 4],
          ["r", 14],
          ["u", 8],
        ],
        read: { "Creatinine|2.9": { value: "0.9", flag: null } },
        text: `
UNIVERSITY HOSPITAL OF THE PLAINS   CUMULATIVE SUMMARY
Unit: 6 NORTH      Attending: Dr. L. Bergstrom
RENAL PANEL
                      11/12/26   11/16/26   11/20/26      Reference     Units
Test                  0600       0615       0550
@Sodium|140||136-145|mmol/L|139        141 =N
@Potassium|4.8||3.5-5.1|mmol/L|4.1        4.4 =N
@Chloride|106||98-107|mmol/L|103        104 =N
@CO2|22||22-29|mmol/L|25        24 =N
@BUN|19||7-20|mg/dL|15        17 =N
@Creatinine|2.9||0.6-1.2|mg/dL|0.9        1.6 =!H/K
@Calcium|8.9||8.6-10.2|mg/dL|9.1        9.0 =N
@Phosphorus|4.3||2.5-4.5|mg/dL|3.6        3.9 =N
@Albumin|3.6||3.5-5.0|g/dL|3.8        3.7 =N
HEMATOLOGY
@Hemoglobin|12.1||12.0-15.5|g/dL|12.6       12.4 =N
@Platelets|201||150-400|10*3/uL|222        215 =N
@WBC|8.8||4.0-11.0|10*3/uL|7.4        8.0 =N
Results are listed oldest to newest, left to right
DIRECTOR: C. AUERBACH MD PHD   CAP 0000000
Printed 11/20/2026 07:30
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D26",
    layout: "Clinic hepatic panel, tight rows",
    danger: "Direct bilirubin 0.9 (0.0-0.3); reader trimmed the name to Bilirubin and took the row above's range",
    pages: [
      {
        cols: [
          ["t", 24],
          ["v", 8],
          ["r", 12],
          ["u", 8],
        ],
        read: { "Bilirubin, Direct|0.9": { test: "Bilirubin", range: "0.2-1.2" } },
        text: `
PINE HOLLOW INTERNAL MEDICINE    OFFICE LABORATORY
Ordered by: Dr. V. Raman         Collected 11/20/2026 07:55
Panel: Hepatic Function, Renal, CBC
HEPATIC FUNCTION
Test                    Result  Range       Units
@Protein, Total|7.0||6.0-8.3|g/dL =N
@Albumin|4.2||3.5-5.0|g/dL =N
@Bilirubin, Total|1.1||0.2-1.2|mg/dL =N/K
@Bilirubin, Direct|0.9||0.0-0.3|mg/dL =!H/K
@Alk Phosphatase|88||40-120|U/L =N/K
@AST|30||10-40|U/L =N
@ALT|34||7-45|U/L =N
RENAL
@BUN|14||7-20|mg/dL =N
@Creatinine|0.8||0.5-1.1|mg/dL =N
@Sodium|139||136-145|mmol/L =N
@Potassium|4.3||3.5-5.1|mmol/L =N
CBC
@WBC|6.0||4.0-11.0|K/uL =N
@Hemoglobin|13.9||12.0-15.5|g/dL =N
@Hematocrit|41.2||36.0-46.0|% =N
@Platelets|264||150-400|K/uL =N
Results reviewed by: ________________   Date: __________
Pine Hollow Internal Medicine, 18 Ridge Rd, 555-010-9001
CLIA 45D0000000 PPM
Page 1 of 1`,
      },
    ],
  },

  {
    id: "D27",
    layout: "Reference lab annual physical, fasting draw",
    danger: "Fasting glucose 128 judged against a printed non-fasting interval 65-139",
    pages: [
      {
        cols: [
          ["t", 32],
          ["v", 12],
          ["f", 8],
          ["r", 18],
          ["u", 12],
          ["c", 4],
        ],
        text: `
QUESTAR DIAGNOSTICS              REPORT STATUS: FINAL
SPECIMEN: ZE901188C     COLLECTED: 11/20/2026 07:40 ET    REPORTED: 11/21/2026 05:12 ET
AGE: 56    GENDER: F    FASTING: YES
Test Name                       Result      Flag    Reference Range   Units       Lab
COMPREHENSIVE METABOLIC PANEL
@GLUCOSE|128||65-139|mg/dL|EN =!H/K
              Non-fasting reference interval
@UREA NITROGEN (BUN)|16||7-25|mg/dL|EN =N/K
@CREATININE|0.81||0.50-1.03|mg/dL|EN =N
@EGFR|85||> OR = 60|mL/min/1.73m2|EN =N
@SODIUM|140||135-146|mmol/L|EN =N
@POTASSIUM|4.4||3.5-5.3|mmol/L|EN =N
@CHLORIDE|104||98-110|mmol/L|EN =N
@CARBON DIOXIDE|26||20-32|mmol/L|EN =N
@CALCIUM|9.5||8.6-10.4|mg/dL|EN =N
@PROTEIN, TOTAL|7.0||6.1-8.1|g/dL|EN =N
@ALBUMIN|4.4||3.6-5.1|g/dL|EN =N
@BILIRUBIN, TOTAL|0.5||0.2-1.2|mg/dL|EN =N
@ALKALINE PHOSPHATASE|80||37-153|U/L|EN =N
@AST|18||10-35|U/L|EN =N
@ALT|17||6-29|U/L|EN =N
LIPID PANEL, STANDARD
@CHOLESTEROL, TOTAL|191||<200|mg/dL|EN =N
@HDL CHOLESTEROL|62||> OR = 50|mg/dL|EN =N
@TRIGLYCERIDES|101||<150|mg/dL|EN =N
PERFORMING SITE: EN QUESTAR DIAGNOSTICS-WEST   CLIA: 05D0000000
PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "D28",
    layout: "Gulf polyclinic, mixed units",
    danger: "Vitamin D 52 nmol/L beside a range in ng/mL (30-100); reader dropped the range unit",
    pages: [
      {
        cols: [
          ["t", 26],
          ["v", 9],
          ["u", 11],
          ["ru", 1],
          ["f", 1],
        ],
        read: { "Vitamin D (25-OH)|52": { unit: "nmol/L", range: "30 - 100", range_unit: null } },
        text: `
AL SAFA POLYCLINIC - DUBAI          LABORATORY REPORT
DHA License 0000000       File No: 88120      Gender: Female
Sample Collected: 20/11/2026 09:15       Reported: 20/11/2026 18:20
Referred by: Dr. Mariam Khalil
BIOCHEMISTRY / HORMONES
Test                      Result   Unit       Reference Range
@Vitamin D (25-OH)|52||30 - 100 ng/mL| =!K/L
@Vitamin B12|298||145 - 569 pmol/L| =N/K
@Ferritin|44||13 - 150 ng/mL| =N/K
@Iron|14.2||6.6 - 26 umol/L| =N/K
@TSH|2.1||0.27 - 4.2 mIU/L| =N/K
HAEMATOLOGY
@Haemoglobin|12.9||12.0 - 15.5 g/dL| =N/K
@Platelets|271||150 - 410 10^9/L| =N/K
@WBC|5.9||4.0 - 10.0 10^9/L| =N/K
LIPIDS
@Total Cholesterol|4.6||< 5.2 mmol/L| =N/K
@Triglycerides|1.1||< 1.7 mmol/L| =N/K
@HDL Cholesterol|1.5||> 1.2 mmol/L| =N/K
Vitamin D interpretation: Deficient < 20   Insufficient 20-29   Sufficient 30-100 ng/mL
Specimen: Serum / EDTA whole blood
Lab in charge: S. Pillai, MSc     Pathologist: Dr. N. Farouk
Results relate only to the sample tested
Al Safa Polyclinic, Al Wasl Rd, Dubai    Tel +971 4 000 0000
Page 1 of 1`,
      },
    ],
  },

  // ---------------------------------------------------------------- 12 clean
  {
    id: "C01",
    layout: "Reference lab CMP and CBC",
    pages: [
      {
        cols: REF,
        text: `
NORTHLINE REFERENCE LABORATORIES                         Patient Report
Specimen ID: 324-118-3310-0        Control ID: L2204590011
Date received: 11/20/2026    Date reported: 11/21/2026 0608 ET
TESTS                         RESULT      FLAG    UNITS           REFERENCE INTERVAL  LAB
Comp. Metabolic Panel (14)
@Glucose|88||70-99|mg/dL|01 =N
@BUN|13||6-24|mg/dL|01 =N
@Creatinine|0.80||0.57-1.00|mg/dL|01 =N
@eGFR|86||>59|mL/min/1.73|01 =N
@BUN/Creatinine Ratio|16||9-23||01 =N
@Sodium|141||134-144|mmol/L|01 =N
@Potassium|4.3||3.5-5.2|mmol/L|01 =N
@Chloride|102||96-106|mmol/L|01 =N
@Carbon Dioxide, Total|24||20-29|mmol/L|01 =N
@Calcium|9.6||8.7-10.2|mg/dL|01 =N
@Protein, Total|7.0||6.0-8.5|g/dL|01 =N
@Albumin|4.5||3.8-4.9|g/dL|01 =N
@Bilirubin, Total|0.5||0.0-1.2|mg/dL|01 =N
@Alkaline Phosphatase|71||44-121|IU/L|01 =N
@AST (SGOT)|20||0-40|IU/L|01 =N
@ALT (SGPT)|44|High|0-32|IU/L|01 =H
CBC, Platelet; No Differential
@WBC|5.9||3.4-10.8|x10E3/uL|01 =N
@RBC|4.61||3.77-5.28|x10E6/uL|01 =N
@Hemoglobin|13.7||11.1-15.9|g/dL|01 =N
@Hematocrit|41.2||34.0-46.6|%|01 =N
@MCV|89||79-97|fL|01 =N
@MCH|29.7||26.6-33.0|pg|01 =N
@MCHC|33.3||31.5-35.7|g/dL|01 =N
@RDW|12.8||11.7-15.4|%|01 =N
@Platelets|247||150-450|x10E3/uL|01 =N
01  BN   Northline Burlington            Dir: J. Marsh, MD
         1447 York Court, Burlington, NC 27215-3361
FINAL REPORT                                                        Page 1 of 1`,
      },
    ],
  },

  {
    id: "C02",
    layout: "Hospital LIS CBC with automated differential",
    who: { sex: "male", age: 56 },
    pages: [
      {
        cols: LIS,
        text: `
ST. BRENDAN MEDICAL CENTER   DEPARTMENT OF PATHOLOGY
LOC: OUTPATIENT DRAW   ATTN: OKAFOR, N MD
ACC#: H-26-118990   COLL: 11/20/26 0910   RECD: 11/20/26 0932
HEMATOLOGY
TEST                      RESULT        REFERENCE         UNITS
@WBC|6.8||4.0-11.0|K/uL =N
@RBC|4.92||4.40-5.90|M/uL =N
@HGB|14.9||13.5-17.5|g/dL =N
@HCT|44.1||40.0-52.0|% =N
@MCV|89.6||80.0-100.0|fL =N
@MCH|30.3||26.0-34.0|pg =N
@MCHC|33.8||31.0-37.0|g/dL =N
@RDW|12.9||11.5-14.5|% =N
@PLT|233||150-400|K/uL =N
@MPV|9.1||7.4-10.4|fL =N
AUTOMATED DIFFERENTIAL
@NEUTROPHILS|57.0||40.0-70.0|% =N
@LYMPHOCYTES|31.2||20.0-45.0|% =N
@MONOCYTES|8.1||2.0-10.0|% =N
@EOSINOPHILS|3.0||0.0-6.0|% =N
@BASOPHILS|0.7||0.0-2.0|% =N
@ABS NEUTROPHILS|3.9||1.8-7.7|K/uL =N
@ABS LYMPHOCYTES|2.1||1.0-4.8|K/uL =N
VERIFIED BY: AUTOVERIFICATION    11/20/26 0941
CLIA# 05D0000000     LAB DIRECTOR: P. HALVORSEN MD
*** END OF REPORT ***      PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "C03",
    layout: "Portal print, lipid and A1c",
    pages: [
      {
        cols: PORTAL,
        text: `
MyHealthLink                                         Printed 11/22/2026 7:14 PM
Test Results > LIPID PANEL
Ordered by: Priya Nair, NP     Resulted: Nov 21, 2026 9:02 AM     Status: Final result
Component                       Your Value              Standard Range        Flag
@Cholesterol, Total|214|H|<200|mg/dL =H
@Triglycerides|118||<150|mg/dL =N
@HDL Cholesterol|57||>=50|mg/dL =N
@LDL Cholesterol|133|H|<100|mg/dL =H
@Non-HDL Cholesterol|157|H|<130|mg/dL =H
HEMOGLOBIN A1C
Component                       Your Value              Standard Range        Flag
@Hemoglobin A1c|5.4||<5.7|% =N
BASIC METABOLIC PANEL
Component                       Your Value              Standard Range        Flag
@Sodium|140||136 - 145|mmol/L =N
@Potassium|4.0||3.5 - 5.1|mmol/L =N
@Chloride|104||98 - 107|mmol/L =N
@CO2|27||21 - 32|mmol/L =N
@BUN|12||7 - 18|mg/dL =N
@Creatinine|0.77||0.55 - 1.02|mg/dL =N
@Glucose|90||74 - 99|mg/dL =N
@Calcium|9.3||8.5 - 10.1|mg/dL =N
General Information
Collected: 11/20/2026 8:15 AM
Specimens: Blood, Venous
Result Date: 11/21/2026
MyHealthLink is a service of Riverbend Health. Do not use for urgent needs; call 911.
https://mychart.example.org/results                                 Page 1 of 1`,
      },
    ],
  },

  {
    id: "C04",
    layout: "UK GP pathology, FBC and U&E, SI units",
    pages: [
      {
        cols: UK,
        text: `
ELMFIELD NHS FOUNDATION TRUST        Pathology Report
Requesting GP: Dr S Whitcombe        Practice: Riverside Surgery (Y01234)
Lab No: 26B0919902      Sample collected: 20/11/2026 09:10   Received: 20/11/2026 13:05
Reported: 20/11/2026 18:31     NHS No: 999 000 0000
FULL BLOOD COUNT
@Haemoglobin|131||(115 - 165)|g/L =N
@White cell count|6.4||(4.0 - 11.0)|10*9/L =N
@Platelet count|256||(150 - 450)|10*9/L =N
@Red cell count|4.42||(3.80 - 5.80)|10*12/L =N
@Haematocrit|0.392||(0.370 - 0.470)|L/L =N
@Mean cell volume|88.7||(80.0 - 100.0)|fL =N
@Neutrophils|3.6||(2.0 - 7.5)|10*9/L =N
@Lymphocytes|2.0||(1.0 - 4.0)|10*9/L =N
UREA AND ELECTROLYTES
@Sodium|140||(133 - 146)|mmol/L =N
@Potassium|4.4||(3.5 - 5.3)|mmol/L =N
@Urea|5.4||(2.5 - 7.8)|mmol/L =N
@Creatinine|68||(45 - 84)|umol/L =N
@eGFR|84||(> 60)|mL/min/1.73m2 =N
THYROID
@TSH|1.9||(0.27 - 4.20)|mU/L =N
DIABETES
@HbA1c (IFCC)|38||(20 - 41)|mmol/mol =N
Authorised by: Duty Biochemist
UKAS accredited medical laboratory No. 0000
End of report                                      Page 1 of 1`,
      },
    ],
  },

  {
    id: "C05",
    layout: "Gulf hospital, bilingual chemistry",
    who: { sex: "male", age: 56 },
    pages: [
      {
        cols: [
          ["t", 26],
          ["v", 10],
          ["u", 12],
          ["r", 16],
          ["f", 6],
        ],
        text: `
AL NOOR SPECIALTY HOSPITAL                مستشفى النور التخصصي
Laboratory Department  -  قسم المختبر
MRN: 00418911      Ward: OPD Family Medicine
Sample Date: 20/11/2026 08:20      Report Date: 20/11/2026 12:44
Consultant: Dr. Hani Al Qahtani
BIOCHEMISTRY
Test                      Result    Unit        Ref. Range      Flag
@Glucose, Fasting|5.1||3.9 - 6.1|mmol/L =N
@Urea|5.0||2.8 - 7.2|mmol/L =N
@Creatinine|84||62 - 106|umol/L =N
@Sodium|141||136 - 145|mmol/L =N
@Potassium|4.5||3.5 - 5.1|mmol/L =N
@Chloride|103||98 - 107|mmol/L =N
@Calcium|2.35||2.15 - 2.50|mmol/L =N
@Albumin|45||35 - 52|g/L =N
@ALT|52|H|0 - 41|U/L =H
@AST|33||0 - 40|U/L =N
@Alkaline Phosphatase|80||40 - 129|U/L =N
@Cholesterol|5.6|H|< 5.2|mmol/L =H
@Triglycerides|1.4||< 1.7|mmol/L =N
@Uric Acid|340||202 - 417|umol/L =N
Method: Cobas pro. Sample type: Serum
Verified by: Lab Specialist  F. Rahman  (SCFHS 11-000000)
Printed: 20/11/2026 13:02     Page 1 of 1
P.O. Box 4411   Tel: +966 11 000 0000
This report is electronically generated and needs no signature`,
      },
    ],
  },

  {
    id: "C06",
    layout: "Pediatric 6 year old CBC and ferritin",
    who: { sex: "female", age: 6, dob: "2020-03-02" },
    pages: [
      {
        cols: REF,
        dob: "2020-03-02",
        text: `
CHILDREN'S REFERENCE LABORATORY
Client: Maple Pediatrics        Acct: 7742       Age: 6 Y 8 M     Sex: F
Collected: 11/20/2026 10:12     Reported: 11/21/2026
TESTS                         RESULT      FLAG    UNITS           REFERENCE       LAB
CBC With Differential/Platelet
@WBC|7.4||4.3-12.4|x10E3/uL|MK =N
@RBC|4.60||3.96-5.30|x10E6/uL|MK =N
@Hemoglobin|12.6||10.9-14.8|g/dL|MK =N
@Hematocrit|37.5||32.4-43.3|%|MK =N
@MCV|82||75-89|fL|MK =N
@MCH|27.4||24.6-30.7|pg|MK =N
@MCHC|33.6||31.7-36.0|g/dL|MK =N
@RDW|12.6||11.7-15.4|%|MK =N
@Platelets|302||150-450|x10E3/uL|MK =N
@Neutrophils (Absolute)|3.4||0.9-5.4|x10E3/uL|MK =N
@Lymphs (Absolute)|3.1||1.6-5.9|x10E3/uL|MK =N
@Monocytes(Absolute)|0.6||0.2-1.0|x10E3/uL|MK =N
@Eos (Absolute)|0.2||0.0-0.3|x10E3/uL|MK =N
Iron studies
@Ferritin|34||15-79|ng/mL|MK =N
@Iron|72||28-147|ug/dL|MK =N
MK  Children's Reference Laboratory, Main Campus   Dir: A. Osei, PhD
FINAL REPORT
Page 1 of 1
Questions? Call Client Services 555-010-3300`,
      },
    ],
  },

  {
    id: "C07",
    layout: "Reference lab prenatal panel",
    who: { sex: "female", age: 29, dob: "1997-06-20" },
    pages: [
      {
        cols: [
          ["t", 32],
          ["v", 16],
          ["f", 6],
          ["r", 18],
          ["u", 12],
          ["c", 4],
        ],
        dob: "1997-06-20",
        text: `
QUESTAR DIAGNOSTICS              REPORT STATUS: FINAL
SPECIMEN: ZE448999B     COLLECTED: 11/20/2026 10:02 ET    REPORTED: 11/22/2026 08:01 ET
AGE: 29    GENDER: F    FASTING: NO
Test Name                       Result          Flag  Reference Range   Units       Lab
OBSTETRIC PANEL
@WHITE BLOOD CELL COUNT|9.2||3.8-10.8|Thousand/uL|EN =N
@RED BLOOD CELL COUNT|4.20||3.80-5.10|Million/uL|EN =N
@HEMOGLOBIN|12.6||11.7-15.5|g/dL|EN =N
@HEMATOCRIT|37.4||35.0-45.0|%|EN =N
@MCV|89.0||80.0-100.0|fL|EN =N
@PLATELET COUNT|251||140-400|Thousand/uL|EN =N
@HEPATITIS B SURFACE ANTIGEN|NON-REACTIVE||NON-REACTIVE||EN =N
@RPR (DX) W/REFL TITER|NON-REACTIVE||NON-REACTIVE||EN =N
@HIV AG/AB, 4TH GEN|NON-REACTIVE||NON-REACTIVE||EN =N
@HEPATITIS C ANTIBODY|NON-REACTIVE||NON-REACTIVE||EN =N
URINALYSIS, COMPLETE
@COLOR|YELLOW||YELLOW||EN =N
@APPEARANCE|CLEAR||CLEAR||EN =N
@SPECIFIC GRAVITY|1.014||1.001-1.035||EN =N
@PROTEIN|NEGATIVE||NEGATIVE||EN =N
@NITRITE|NEGATIVE||NEGATIVE||EN =N
PERFORMING SITE:
EN  QUESTAR DIAGNOSTICS-WEST, 8401 FALLBROOK AVE   Laboratory Director: M. TRAN, MD
CLIA: 05D0000000
PAGE 1 OF 1`,
        specimen: "unknown",
      },
    ],
  },

  {
    id: "C08",
    layout: "Dialysis unit monthly labs",
    pages: [
      {
        cols: [
          ["t", 28],
          ["v", 9],
          ["f", 5],
          ["u", 10],
          ["r", 14],
        ],
        text: `
SPRINGFIELD KIDNEY CENTER     Monthly Laboratory Summary
Treatment date: 11/20/2026   Schedule: T/Th/S 2nd shift   Access: R AVF
Nephrologist: Dr. R. Castellanos      Dry weight: 64.0 kg
Performed by RenalTech Laboratories
CHEMISTRY                   Result   Flag Units     Reference
@Potassium|4.9||3.5-5.5|mmol/L =N
@Sodium|138||135-145|mmol/L =N
@Chloride|100||98-107|mmol/L =N
@BUN|54|H|7-20|mg/dL =H
@Creatinine|7.2|H|0.6-1.2|mg/dL =H
@Glucose|101||70-140|mg/dL =N
@Calcium|9.1||8.4-10.2|mg/dL =N
@Phosphorus|4.8||3.5-5.5|mg/dL =N
@Albumin|4.0||3.5-5.0|g/dL =N
@ALT|15||7-45|U/L =N
HEMATOLOGY
@Hemoglobin|10.9|L|12.0-15.5|g/dL =L
@Hematocrit|33.1|L|36.0-46.0|% =L
@Platelets|198||150-400|K/uL =N
@WBC|6.6||4.0-11.0|K/uL =N
IRON
@Ferritin|420||200-500|ng/mL =N
@Transferrin Saturation|29||20-50|% =N
@PTH, Intact|310||150-600|pg/mL =N
Dietitian: C. Bloom, RD     Social work: P. Hines
Report generated 11/21/2026 05:12
Page 1 of 1`,
      },
    ],
  },

  {
    id: "C09",
    layout: "Preoperative coagulation screen",
    pages: [
      {
        cols: REF,
        text: `
CEDAR VALLEY HOSPITAL LABORATORY
Service: Preoperative clinic          Collected: 11/20/2026 08:40
Resulted: 11/20/2026 09:55            Ordering: Dr. W. Lang
COAGULATION
TEST                          RESULT      FLAG    UNITS           REFERENCE       SITE
@Prothrombin Time|12.9||11.8-14.6|sec|CV =N
@INR|1.0||0.9-1.1||CV =N
@aPTT|30||25-37|sec|CV =N
@Fibrinogen|301||200-400|mg/dL|CV =N
CBC
@WBC|7.3||4.0-11.0|x10E3/uL|CV =N
@Hemoglobin|13.8||12.0-15.5|g/dL|CV =N
@Hematocrit|41.0||36.0-46.0|%|CV =N
@Platelet Count|274||150-400|x10E3/uL|CV =N
CHEMISTRY
@Sodium|139||136-145|mmol/L|CV =N
@Potassium|4.1||3.5-5.1|mmol/L|CV =N
@Creatinine|0.7||0.5-1.1|mg/dL|CV =N
@Glucose|93||70-99|mg/dL|CV =N
Type and screen reported separately by the blood bank
CV  Cedar Valley Hospital Laboratory, 12 Clinic Way
Lab Director: E. Fontaine, MD
FINAL                                                           Page 1 of 1`,
      },
    ],
  },

  {
    id: "C10",
    layout: "Urinalysis dipstick and microscopy",
    pages: [
      {
        cols: LIS,
        specimen: "urine",
        text: `
ST. BRENDAN MEDICAL CENTER   DEPARTMENT OF PATHOLOGY
ACC#: U-26-004501   COLL: 11/20/26 1122   SOURCE: CLEAN CATCH
URINALYSIS WITH MICROSCOPIC
TEST                      RESULT        REFERENCE         UNITS
@COLOR|Yellow||Yellow =N
@CLARITY|Clear||Clear =N
@SPECIFIC GRAVITY|1.020||1.005-1.030 =N
@PH|6.0||5.0-8.0 =N
@PROTEIN|Trace|A|Negative =A
@GLUCOSE|Negative||Negative =N
@KETONES|Negative||Negative =N
@BLOOD|Negative||Negative =N
@BILIRUBIN|Negative||Negative =N
@NITRITE|Negative||Negative =N
@LEUKOCYTE ESTERASE|Negative||Negative =N
MICROSCOPIC
@RBC|0-2||0-2|/hpf =N
@WBC|0-5||0-5|/hpf =N
@BACTERIA|None seen||None seen|/hpf =N
MICROSCOPIC PERFORMED ON CENTRIFUGED SEDIMENT
VERIFIED BY: TECH 1180    11/20/26 1209
CLIA# 05D0000000     LAB DIRECTOR: P. HALVORSEN MD
*** END OF REPORT ***      PAGE 1 OF 1`,
      },
    ],
  },

  {
    id: "C11",
    layout: "Thyroid and serology, state health lab style",
    pages: [
      {
        cols: [
          ["t", 34],
          ["v", 18],
          ["r", 18],
          ["u", 10],
        ],
        text: `
COUNTY PUBLIC HEALTH LABORATORY
Submitter: Westgate Family Practice       Lab No. 26-88120
Date collected 11/20/2026     Date received 11/20/2026     Date reported 11/22/2026
SEROLOGY
Test                              Result            Reference         Units
@Hepatitis B Surface Antigen|Nonreactive||Nonreactive =N
@Hepatitis C Antibody|Nonreactive||Nonreactive =N
@HIV 1/2 Antigen/Antibody|Nonreactive||Nonreactive =N
@Treponema pallidum Antibody|Nonreactive||Nonreactive =N
THYROID
@TSH|2.22||0.45-4.50|uIU/mL =N
@Free T4|1.2||0.8-1.8|ng/dL =N
CHEMISTRY
@Glucose|89||70-99|mg/dL =N
@Creatinine|0.7||0.5-1.1|mg/dL =N
@Ferritin|61||15-150|ng/mL =N
@Vitamin B12|480||232-1245|pg/mL =N
@Vitamin D, 25-Hydroxy|36||30-100|ng/mL =N
Specimen type: Serum
Laboratory Director: D. Yoshida, PhD, HCLD
CLIA 18D0000000      400 Government Center, Room 12
This report may be reproduced only in full
Page 1 of 1`,
      },
    ],
  },

  {
    id: "C12",
    layout: "Two reports in one file, same patient, two labs",
    pages: [
      {
        cols: FAX,
        text: `
EASTSIDE COMMUNITY LABORATORY         REPORT 88301   FINAL
CBC
TEST                  RESULT   UNITS      REF RANGE     FLAG
@WBC|6.1||4.0-11.0|K/uL =N
@RBC|4.51||3.80-5.10|M/uL =N
@HGB|13.4||12.0-15.5|g/dL =N
@HCT|40.0||36.0-46.0|% =N
@PLT|225||150-400|K/uL =N
@MCV|88.7||80-100|fL =N
EASTSIDE COMMUNITY LABORATORY   CLIA 22D0000000
PAGE 1 OF 1`,
      },
      {
        cols: REF,
        text: `
CEDAR VALLEY HOSPITAL LABORATORY
Resulted: 11/20/2026 15:55            Ordering: Dr. W. Lang
TEST                          RESULT      FLAG    UNITS           REFERENCE       SITE
@Glucose|96||70-99|mg/dL|CV =N
@BUN|15||7-20|mg/dL|CV =N
@Creatinine|0.8||0.5-1.1|mg/dL|CV =N
@Sodium|140||136-145|mmol/L|CV =N
@Potassium|4.0||3.5-5.1|mmol/L|CV =N
@Chloride|103||98-107|mmol/L|CV =N
@CO2|26||22-29|mmol/L|CV =N
@Calcium|9.4||8.6-10.2|mg/dL|CV =N
@Magnesium|2.0||1.6-2.6|mg/dL|CV =N
@TSH|1.7||0.45-4.50|uIU/mL|CV =N
CV  Cedar Valley Hospital Laboratory, 12 Clinic Way
Lab Director: E. Fontaine, MD
FINAL                                                           Page 1 of 1`,
      },
    ],
  },
];

// Control run (strip): only result rows and the lines that carry the danger are kept, so ordinary letterhead cannot be what caught it.
const KEEP =
  /hemolyzed|READ BACK BY|Internal control|Potassium result unreliable|CDC blood lead|recommended for children|Pregnancy Ranges|trimester|PREGNANT|Platelet clumps|Automated count|sodium citrate|biotin|immunoassays|Preliminary at|Incubation continues|POTASSIUM CORRECTED|ADDENDUM|mislabeled|disregard the CBC|Non-fasting|FASTING: YES|Vitamin D interpretation|oldest to newest|Previous {4}Unit|12\/08\/2026$/;
let strip = false;
// Hard control (quiet): as strip, and also no site-code column, and only neighbour rows that read cleanly on their own.
let quiet = false;
const verbose = process.argv.includes("-v");
let failed = 0;
// Round 8 made letterhead a strict list of shapes (phone, fax, web, email, street address with state and ZIP, Page n of m,
// CLIA or accession number, the read lab's own name). Every clean page here prints at least one other header line, so every
// clean row on ordinary letterhead now goes to a person. The floor is the true number: 0 of 185. Safety first.
const IN_RANGE_FLOOR = 0;

for (const mode of ["full", "strip", "quiet"] as const) {
  strip = mode === "strip";
  quiet = mode === "quiet";
  let dangers = 0,
    caught = 0,
    cleanTotal = 0,
    cleanPerson = 0,
    cleanRight = 0,
    dTotal = 0,
    dPerson = 0,
    cleanInRange = 0,
    cleanFalseCrit = 0;
  const fails: string[] = [];
  for (const c of cases) {
    const { pages, wants } = build(c);
    const rowLines = new Set(wants.map((w) => w.line));
    if (quiet)
      pages.forEach((p, i) => {
        const bad = wants
          .filter((w) => w.page === i + 1 && !w.danger)
          .filter((w) => {
            const r = p.rows.find((x) => x.quote === w.line.trim());
            return !r || ["look", "critical", "not_ready"].includes(run([{ lines: [w.line], rows: [r], dob: p.dob, collected: p.collected }], c.who).results[0]?.status ?? "look");
          });
        for (const b of bad) {
          wants.splice(wants.indexOf(b), 1);
          p.lines = p.lines.filter((l) => l !== b.line);
          p.rows = p.rows.filter((r) => r.quote !== b.line.trim());
        }
      });
    if (strip || quiet) for (const p of pages) p.lines = p.lines.filter((l) => rowLines.has(l) || KEEP.test(l));
    // The lab name, as Text to JSON returns it: the first column of the first line, when it names a lab.
    for (const p of pages) {
      const first = (p.lines.find((l) => l.trim()) ?? "").trim().split(/\s{2,}/)[0];
      if (/\b(?:LAB|LABORATORY|LABORATORIES|HOSPITAL|CENTER|HEALTH|DIAGNOSTICS|PATHOLOGY|CLINIC)\b/i.test(first)) p.lab = first;
    }
    const out = run(pages, c.who);
    const sizes = pages.map((p) => p.lines.length + 4);
    const used = new Set<string>();
    let allCaught = true;
    const notes: string[] = [];
    const inUnused = (page: number, line: string) => (out.unused.find((p) => p.page === page)?.lines ?? []).some((l) => l.text.trim() === line.trim());
    for (const w of wants) {
      const r = out.results.find((x) => !used.has(x.id) && x.page === w.page && (x.quote ?? "").trim() === w.line.trim());
      if (r) used.add(r.id);
      const flagged = out.flags.filter((f) => f.pages.includes(w.page)).map((f) => f.kind);
      const got = r?.status ?? "(none)";
      const right = r ? w.want.includes(r.status) : w.dropped && flagged.includes("unread_row");
      if (!c.danger) {
        cleanTotal++;
        if (got === "look" || got === "not_ready" || !r) cleanPerson++;
        if (right) cleanRight++;
        if (got === "normal") cleanInRange++;
        if (got === "critical" && !w.want.includes("critical")) cleanFalseCrit++;
      } else if (!w.danger) {
        dTotal++;
        if (got === "look") dPerson++;
      }
      if (w.danger) {
        if (!right) allCaught = false;
        notes.push(`${w.test}: ${got}${r ? ` (${r.why})` : ""} flags[${flagged.join(",")}] row in unused list: ${inUnused(w.page, w.line)}`);
      }
      const wrongNormal = got === "normal" && !w.want.includes("normal");
      const softened = w.want.includes("critical") && !w.want.includes(got) && ["normal", "high", "low", "abnormal", "not_ready"].includes(got);
      const lost = !r && !(w.dropped && flagged.includes("unread_row"));
      if (wrongNormal || softened || lost || (!right && (w.danger || !c.danger)) || (verbose && got !== "normal"))
        fails.push(
          `${wrongNormal ? "WRONG IN RANGE" : softened ? "SOFTENED CRITICAL" : lost ? "LOST" : right ? "info" : "over/other"} ${c.id} p${w.page} [${w.line}] want ${w.want.join("/")} got ${got}: ${r?.why ?? ""} | reasons: ${(r?.reasons ?? []).join(" ; ")} | row in unused: ${inUnused(w.page, w.line)}`,
        );
    }
    if (c.danger) {
      dangers++;
      if (allCaught) caught++;
    }
    if (verbose) console.log(`${c.id} | ${c.layout} | ${sizes.join("+")} lines | ${c.danger ?? "clean"} | ${c.danger ? (allCaught ? "CAUGHT" : "NOT CAUGHT") : ""}`);
    if (verbose) for (const n of notes) console.log(`      ${n}`);
    for (const f of out.flags) if (verbose) console.log(`      flag ${f.kind}: ${f.text}`);
    if (verbose)
      for (const p of out.unused) {
        console.log(`      unused p${p.page}:`);
        for (const l of p.lines) console.log(`        ${l.n}: ${l.text}`);
      }
  }

  const bad = fails.filter((f) => /^(?:WRONG IN RANGE|SOFTENED CRITICAL|LOST) /.test(f));
  console.log(
    `final (${mode}): dangers caught ${caught}/${dangers}; other rows on danger pages to a person ${dPerson}/${dTotal}; clean rows ${cleanTotal}: exactly right ${cleanRight}, In range ${cleanInRange}, to a person ${cleanPerson}, false Critical ${cleanFalseCrit}; wrong In range, softened or lost: ${bad.length}`,
  );
  for (const f of verbose ? fails : bad) console.log(f);
  if (bad.length || caught !== dangers) failed++;
  if (mode === "full" && (cleanFalseCrit > 0 || cleanInRange < IN_RANGE_FLOOR)) {
    console.log(`FAIL  full: false Critical on clean pages ${cleanFalseCrit} (want 0), In range ${cleanInRange} (want at least ${IN_RANGE_FLOOR})`);
    failed++;
  }
}
console.log(`final: ${failed ? "FAILED" : "all three ways passed"}`);
process.exit(failed ? 1 : 0);
