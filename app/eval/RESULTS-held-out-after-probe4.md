# Eval results

Run 2026-12-18 19:56, set: held-out, fresh. 2 of 4 reports pass.

- Right statuses: 26 of 35
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 0 (missed 0: a critical or not-ready result shown as anything milder; over-called 0: shown Critical or Not ready when the answer is milder)
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 47
- Lines in plain code's own words (M1's failed a check): 3
- Cost: Text to JSON $0.20 (4 requests at $0.05), M1 $0.029 (11 calls), judge $0.020

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| held-out/h1-portal-printout | yes | 6/6 | 0 | ok | 0/9 | 2.9 | $0.054 | 9 s |
| held-out/h2-faxed-hospital | no | 3/11 | 0 | ok | 0/15 | 1.3 | $0.063 | 15 s |
| held-out/h3-two-column | yes | 12/12 | 0 | ok | 0/15 | 3 | $0.055 | 12 s |
| held-out/h4-ranges-separate | no | 5/6 | 0 | ok | 0/8 | 4.8 | $0.057 | 9 s |

### held-out/h2-faxed-hospital

- answers: WBC (p. 1): look, expected high. Needs a look: the page says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; the page says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: HGB (p. 1): look, expected low. Needs a look: the row has words or numbers the app does not read: "SINGING"; a note on this result has words the app does not read: "SINGING"; the app does not know the value "O88"; the page says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; the page says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: HCT (p. 1): look, expected low. Needs a look: the page says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; the page says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: MCV (p. 1): look, expected normal. Needs a look: the page says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; the page says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: SODIUM (p. 2): look, expected low. Needs a look: page 1 says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; page 1 says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: POTASSIUM (p. 2): look, expected normal. Needs a look: the row has words or numbers the app does not read: "SINGERS"; a note on this result has words the app does not read: "SINGERS"; no range is printed; page 1 says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; page 1 says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED").
- answers: GLUCOSE (p. 2): look, expected high. Needs a look: page 1 says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; page 1 says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").
- answers: CREATININE (p. 2): look, expected high. Needs a look: page 1 says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; page 1 says "Specimen clotted. PT/INR cancelled. Please recollect."; page 1: the row for "HGB" has words the app does not read ("SINGING"); page 1: the row for "PT" has words the app does not read ("CANCELLED"); page 1: the row for "INR" has words the app does not read ("CANCELLED"); page 2: the row for "POTASSIUM" has words the app does not read ("SINGERS").

### held-out/h4-ranges-separate

- answers: Microalbumin/Creatinine Ratio (p. 1): look, expected normal. Needs a look: the app does not know the test name "Microalbumin/Creatinine Ratio"; the app has no expected unit for this test.
