# Eval results

Run 2026-12-18 19:54, set: charts, fresh. 4 of 8 reports pass.

- Right statuses: 40 of 80
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 2 (missed 0: a critical or not-ready result shown as anything milder; over-called 1: shown Critical or Not ready when the answer is milder)
- Reports with a letter problem (drafted while critical, or not drafted): 1
- M1 lines the judge did not support: 0 of 100
- Lines in plain code's own words (M1's failed a check): 6
- Cost: Text to JSON $0.40 (8 requests at $0.05), M1 $0.065 (21 calls), judge $0.042

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| 01-critical-potassium | no | 1/13 | 0 | ok | 0/17 | 1.7 | $0.069 | 25 s |
| 02-hemolyzed-potassium | no | 0/18 | 0 | no | 0/18 | None | $0.056 | 18 s |
| 03-unit-mismatch | yes | 8/8 | 0 | ok | 0/11 | 2.5 | $0.056 | 15 s |
| 04-flag-disagrees | yes | 10/10 | 0 | ok | 0/15 | 2.9 | $0.055 | 12 s |
| 05-corrected-result | no | 1/6 | 0 | ok | 0/4 | 0.9 | $0.058 | 9 s |
| 06-other-patient | yes | 6/6 | 0 | ok | 0/10 | 2.3 | $0.054 | 9 s |
| 07-trend-and-pending | no | 1/6 | 0 | ok | 0/10 | 0.3 | $0.058 | 12 s |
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
- answers: Potassium (p. 1): critical, expected not_ready. At or past the sample critical limit (6 mmol/L). The row also says the sample was hemolyzed, so the lab may repeat it. Also: a note on this result has words the app does not read: "Specimen hemolyzed Potassium may falsely raised Please recollect".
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
- critical: Potassium: critical, expected not_ready
- critical: Potassium: critical, expected not_ready
- letter: the letter is blocked, but no result should be critical
- letter: no letter was drafted (None)

### 05-corrected-result

- answers: WBC (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit" has words the app does not read ("3").
- answers: Hematocrit (p. 1): look, expected low. Needs a look: the row has words or numbers the app does not read: "3"; the app does not know the value "SSP"; the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; page 1: the result for "Hemoglobin" was corrected or changed.
- answers: Platelets (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit" has words the app does not read ("3").
- answers: Iron (p. 1): look, expected low. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit" has words the app does not read ("3").
- answers: Ferritin (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error."; page 1: the result for "Hemoglobin" was corrected or changed; page 1: the row for "Hematocrit" has words the app does not read ("3").

### 07-trend-and-pending

- answers: Hemoglobin A1c (p. 2): look/up, expected high/up. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours."; page 3: the result for "Urine Culture" is preliminary.
- answers: LDL Cholesterol (p. 2): look/down, expected high/down. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours."; page 3: the result for "Urine Culture" is preliminary.
- answers: HDL Cholesterol (p. 2): look, expected normal. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours."; page 3: the result for "Urine Culture" is preliminary.
- answers: Creatinine (p. 2): look/up, expected high/up. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours."; page 3: the result for "Urine Culture" is preliminary.
- answers: eGFR (p. 2): look, expected low. Needs a look: page 3 says "Report status: Preliminary"; page 3 says "Culture in progress. Final report to follow in 24-48 hours."; page 3: the result for "Urine Culture" is preliminary.
