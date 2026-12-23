# Eval results

Live run before round 8 (before commit 4de0aa6), every page read fresh, with the judge. The line checks changed after this run, in rounds 7 and 8. After this run the line checks were changed to catch "not ready" said about a result that needs a look (the one line the judge did not support); that change touches no status.

Run 2026-12-23 12:12, set: charts, fresh. 3 of 8 reports pass.

- Right statuses: 35 of 80
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 0 (missed 0: a critical or not-ready result shown as anything milder; over-called 0: shown Critical or Not ready when the answer is milder)
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 1 of 109
- Lines in plain code's own words (M1's failed a check): 3
- Cost: Text to JSON $0.40 (8 requests at $0.05), M1 $0.068 (23 calls), judge $0.045

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| 01-critical-potassium | no | 1/13 | 0 | ok | 0/17 | 0.7 | $0.061 | 16 s |
| 02-hemolyzed-potassium | no | 1/18 | 0 | ok | 0/22 | 2.1 | $0.064 | 18 s |
| 03-unit-mismatch | yes | 8/8 | 0 | ok | 0/11 | 2.5 | $0.057 | 9 s |
| 04-flag-disagrees | yes | 10/10 | 0 | ok | 0/15 | 3.6 | $0.055 | 9 s |
| 05-corrected-result | no | 1/6 | 0 | ok | 1/9 | 0.5 | $0.057 | 9 s |
| 06-other-patient | no | 0/6 | 0 | ok | 0/10 | -0.3 | $0.058 | 9 s |
| 07-trend-and-pending | no | 1/6 | 0 | ok | 0/10 | 2.8 | $0.058 | 9 s |
| 08-urinalysis | yes | 13/13 | 0 | ok | 0/15 | 2.1 | $0.058 | 12 s |

### 01-critical-potassium

- answers: Sodium (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Chloride (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Carbon Dioxide (CO2) (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: BUN (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Creatinine (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Glucose (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Calcium (p. 1): look, expected normal. Needs a look: the page says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: WBC (p. 2): look, expected normal. Needs a look: page 1 says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: RBC (p. 2): look, expected normal. Needs a look: page 1 says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Hemoglobin (p. 2): look, expected normal. Needs a look: page 1 says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Hematocrit (p. 2): look, expected normal. Needs a look: page 1 says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.
- answers: Platelets (p. 2): look, expected normal. Needs a look: page 1 says "CRITICAL VALUE. Called to and read back by Dana Rivera, MD 11/18/2026 13:02 (J. Park).", and the app cannot be sure which result it is about.

### 02-hemolyzed-potassium

- answers: Sodium (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Chloride (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Carbon Dioxide (CO2) (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: BUN (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Creatinine (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Glucose (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Calcium (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Albumin (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Total Protein (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: ALT (SGPT) (p. 1): look, expected high. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: AST (SGOT) (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Alkaline Phosphatase (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Bilirubin, Total (p. 1): look, expected normal. Needs a look: the page says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: WBC (p. 2): look, expected normal. Needs a look: page 1 says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Hemoglobin (p. 2): look, expected normal. Needs a look: page 1 says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Hematocrit (p. 2): look, expected normal. Needs a look: page 1 says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.
- answers: Platelets (p. 2): look, expected normal. Needs a look: page 1 says "Specimen hemolyzed. Potassium may be falsely raised. Please recollect."; page 1: the row for "Potassium" says the sample was hemolyzed.

### 05-corrected-result

- answers: WBC (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; the page says "Hematocrit SSP L 36.0-46.0 3"; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit SSP L" has words the app does not read ("3").
- answers: Hematocrit (p. 1): missing, expected low. 
- answers: Platelets (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; the page says "Hematocrit SSP L 36.0-46.0 3"; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit SSP L" has words the app does not read ("3").
- answers: Iron (p. 1): look, expected low. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; the page says "Hematocrit SSP L 36.0-46.0 3"; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit SSP L" has words the app does not read ("3").
- answers: Ferritin (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; the page says "Hematocrit SSP L 36.0-46.0 3"; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit SSP L" has words the app does not read ("3").
- judge: [R3] Hematocrit SSP: value not ready, range 36.0-46.0. Needs review: test name and value unclear on page. (R3 has needs review status, not 'value not ready.' The facts say the value is 'SSP' and the checking notes say the value is unclear, but calling it 'not ready' is a wrong status. The range 36.0-46.0 and the explanation that the test name and value are unclear are supported by the checking notes.)

### 06-other-patient

- answers: Ferritin (p. 1): look, expected low. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).
- answers: Iron (p. 1): look, expected normal. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).
- answers: Hemoglobin (p. 1): look, expected normal. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).
- answers: C-Reactive Protein (p. 2): look, expected normal. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).
- answers: Uric Acid (p. 2): look, expected normal. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).
- answers: Magnesium (p. 2): look, expected normal. Needs a look: page 1 may name another patient (MRN LV-702266, but another page prints LV-702390); page 2 may name another patient (MRN LV-702266, but another page prints LV-702390).

### 07-trend-and-pending

- answers: Hemoglobin A1c (p. 2): look/up, expected high/up. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours.".
- answers: LDL Cholesterol (p. 2): look/down, expected high/down. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours.".
- answers: HDL Cholesterol (p. 2): look, expected normal. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours.".
- answers: Creatinine (p. 2): look/up, expected high/up. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours.".
- answers: eGFR (p. 2): look, expected low. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours.".
