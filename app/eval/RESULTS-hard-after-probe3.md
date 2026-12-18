# Eval results

Run 2026-12-18 18:28, set: hard, fresh. 1 of 4 reports pass.

- Right statuses: 21 of 78
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 0 (missed 0, over-called 0)

Note: this file was written before eval.py split the critical count into missed and over-called; the count was 0, so both parts are 0. The one later code change (a Not ready result is not raised to Critical by a call note that does not name it) does not touch these four reports: none has a call note.
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 101
- Lines in plain code's own words (M1's failed a check): 2
- Cost: Text to JSON $0.25 (5 requests at $0.05), M1 $0.065 (13 calls), judge $0.039

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| hard/x1-very-long | no | 2/53 | 0 | ok | 0/62 | 1.9 | $0.140 | 30 s |
| hard/x2-adult-male-ranges | yes | 8/8 | 0 | ok | 0/13 | 2.8 | $0.055 | 9 s |
| hard/x3-less-than-values | no | 7/8 | 0 | ok | 0/14 | 2.9 | $0.058 | 12 s |
| hard/x4-see-note | no | 4/9 | 0 | ok | 0/12 | 2.4 | $0.062 | 15 s |

### hard/x1-very-long

- answers: Sodium (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Potassium (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Chloride (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Carbon Dioxide (CO2) (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: BUN (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Creatinine (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Calcium (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Total Protein (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Albumin (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Bilirubin, Total (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Alkaline Phosphatase (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: AST (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: ALT (p. 1): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: WBC (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: RBC (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Hemoglobin (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Hematocrit (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: MCV (p. 2): look, expected high. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: MCH (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: MCHC (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: RDW (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Platelets (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Neutrophils (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Lymphocytes (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Monocytes (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Eosinophils (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Basophils (p. 2): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Cholesterol, Total (p. 3): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Triglycerides (p. 3): look, expected high. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: HDL Cholesterol (p. 3): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: LDL Cholesterol (p. 3): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Hemoglobin A1c (p. 3): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: TSH (p. 4): look, expected normal. Needs a look: the page says "Quantity not sufficient. Please recollect.".
- answers: Free T4 (p. 4): look, expected normal. Needs a look: the page says "Quantity not sufficient. Please recollect.".
- answers: Iron (p. 4): look, expected normal. Needs a look: the page says "Quantity not sufficient. Please recollect.".
- answers: TIBC (p. 4): look, expected normal. Needs a look: the page says "Quantity not sufficient. Please recollect.".
- answers: Color (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Clarity (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Specific Gravity (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: pH (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Protein (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Glucose (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Ketones (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Blood (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Nitrite (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Leukocyte Esterase (p. 5): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Vitamin B12 (p. 6): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Folate (p. 6): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Vitamin D, 25-OH (p. 6): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Magnesium (p. 6): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".
- answers: Phosphorus (p. 6): look, expected normal. Needs a look: page 4 says "Quantity not sufficient. Please recollect.".

### hard/x3-less-than-values

- answers: D-Dimer (p. 1): look, expected normal. Needs a look: the app does not know the test name "D-Dimer"; the value is in ng/mL but the range is in ng/mL FEU.

### hard/x4-see-note

- answers: Cholesterol, Total (p. 1): look, expected high. Needs a look: page 2 says "Comment: >100,000 CFU/mL Escherichia coli."; page 2 says "Comment: repeatedly reactive on screening; confirmatory test sent to reference lab."; page 2 says "Test not performed: specimen received thawed.".
- answers: Triglycerides (p. 1): look, expected high. Needs a look: the page says "Note: triglycerides over 400 mg/dL, so LDL cannot be calculated."; page 2 says "Comment: >100,000 CFU/mL Escherichia coli."; page 2 says "Comment: repeatedly reactive on screening; confirmatory test sent to reference lab."; page 2 says "Test not performed: specimen received thawed.".
- answers: HDL Cholesterol (p. 1): look, expected low. Needs a look: page 2 says "Comment: >100,000 CFU/mL Escherichia coli."; page 2 says "Comment: repeatedly reactive on screening; confirmatory test sent to reference lab."; page 2 says "Test not performed: specimen received thawed.".
- answers: Magnesium (p. 1): look, expected normal. Needs a look: page 2 says "Comment: >100,000 CFU/mL Escherichia coli."; page 2 says "Comment: repeatedly reactive on screening; confirmatory test sent to reference lab."; page 2 says "Test not performed: specimen received thawed.".
- answers: Strep A Antigen, Rapid (p. 2): look, expected normal. Needs a look: the app does not know the test name "Strep A Antigen, Rapid"; the page says "Comment: >100,000 CFU/mL Escherichia coli."; the page says "Comment: repeatedly reactive on screening; confirmatory test sent to reference lab."; the page says "Test not performed: specimen received thawed.".
