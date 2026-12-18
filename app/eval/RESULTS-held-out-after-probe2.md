# Eval results

Run 2026-12-18 17:34, set: held-out, fresh. 2 of 4 reports pass.

Rebuilt from the run's printed log: the script failed to write this file because of a bad --out path, since fixed. Every number is from the log.

- Right statuses: 32 of 35
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready results missed or added: 0
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 47
- Lines in plain code's own words (M1's failed a check): 3
- Cost: Text to JSON $0.20 (4 requests at $0.05), M1 $0.025 (11 calls), judge $0.017

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| held-out/h1-portal-printout | yes | 6/6 | 0 | ok | 0/9 | 2.9 | $0.054 | 9 s |
| held-out/h2-faxed-hospital | no | 9/11 | 0 | ok | 0/15 | 2.3 | $0.058 | 15 s |
| held-out/h3-two-column | yes | 12/12 | 0 | ok | 0/15 | 3 | $0.055 | 12 s |
| held-out/h4-ranges-separate | no | 5/6 | 0 | ok | 0/8 | 4.8 | $0.058 | 12 s |

### held-out/h2-faxed-hospital

- answers: HGB (p. 1): look, expected low. Needs a look: the row has words or numbers the app does not read: "SINGING"; the app does not know the value "O88".
- answers: POTASSIUM (p. 2): look, expected normal. Needs a look: the row has words or numbers the app does not read: "SINGERS"; no range is printed.

### held-out/h4-ranges-separate

- answers: Microalbumin/Creatinine Ratio (p. 1): look, expected normal. Needs a look: the app does not know the test name "Microalbumin/Creatinine Ratio".
