# Eval results

Run 2026-12-18 17:36, set: hard, fresh. 2 of 4 reports pass.

Rebuilt from the run's printed log: the script failed to write this file because of a bad --out path, since fixed. Every number is from the log.

- Right statuses: 75 of 78
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready results missed or added: 0
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 98
- Lines in plain code's own words (M1's failed a check): 5
- Cost: Text to JSON $0.25 (5 requests at $0.05), M1 $0.044 (11 calls), judge $0.034

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| hard/x1-very-long | yes | 53/53 | 0 | ok | 0/62 | 3.1 | $0.119 | 27 s |
| hard/x2-adult-male-ranges | yes | 8/8 | 0 | ok | 0/13 | 2.8 | $0.055 | 12 s |
| hard/x3-less-than-values | no | 7/8 | 0 | ok | 0/14 | 3.2 | $0.058 | 12 s |
| hard/x4-see-note | no | 7/9 | 0 | ok | 0/9 | 2.5 | $0.062 | 15 s |

### hard/x3-less-than-values

- answers: D-Dimer (p. 1): look, expected normal. Needs a look: the app does not know the test name "D-Dimer".

### hard/x4-see-note

- answers: Triglycerides (p. 1): look, expected high. Needs a look: the page says "Note: triglycerides over 400 mg/dL, so LDL cannot be calculated.".
- answers: Strep A Antigen, Rapid (p. 2): look, expected normal. Needs a look: the app does not know the test name "Strep A Antigen, Rapid".
