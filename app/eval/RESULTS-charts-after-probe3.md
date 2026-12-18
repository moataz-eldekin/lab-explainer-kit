# Eval results

Run 2026-12-18 18:32, set: charts, fresh. 6 of 8 reports pass.

- Right statuses: 63 of 80
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 0 (missed 0: a critical or not-ready result shown as anything milder; over-called 0: shown Critical or Not ready when the answer is milder)
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 109
- Lines in plain code's own words (M1's failed a check): 2
- Cost: Text to JSON $0.40 (8 requests at $0.05), M1 $0.057 (21 calls), judge $0.041

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| 01-critical-potassium | no | 1/13 | 0 | ok | 0/17 | 0.7 | $0.061 | 18 s |
| 02-hemolyzed-potassium | yes | 18/18 | 0 | ok | 0/23 | 2.9 | $0.057 | 18 s |
| 03-unit-mismatch | yes | 8/8 | 0 | ok | 0/11 | 2.5 | $0.057 | 12 s |
| 04-flag-disagrees | yes | 10/10 | 0 | ok | 0/15 | 3.5 | $0.058 | 12 s |
| 05-corrected-result | no | 1/6 | 0 | ok | 0/8 | 0.9 | $0.058 | 12 s |
| 06-other-patient | yes | 6/6 | 0 | ok | 0/10 | 2.3 | $0.054 | 9 s |
| 07-trend-and-pending | yes | 6/6 | 0 | ok | 0/10 | 1.9 | $0.054 | 12 s |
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

### 05-corrected-result

- answers: WBC (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error.".
- answers: Hematocrit (p. 1): look, expected low. Needs a look: the row has words or numbers the app does not read: "SSP 3"; a note on this result has words the app does not read: "SSP"; no value is printed; the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error.".
- answers: Platelets (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error.".
- answers: Iron (p. 1): look, expected low. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error.".
- answers: Ferritin (p. 1): look, expected normal. Needs a look: the page says "CORRECTED RESULT. Previously reported as 7.9 g/dL on 11/16/2026 in error.".
