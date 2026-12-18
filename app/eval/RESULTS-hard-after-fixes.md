# Eval results

Run 2026-12-18 15:31, set: hard, fresh. 2 of 4 reports pass.

- Right statuses: 75 of 78
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready results missed or added: 0
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 99
- Lines in plain code's own words (M1's failed a check): 4
- Cost: Text to JSON $0.25 (5 requests at $0.05), M1 $0.042 (11 calls), judge $0.034

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| hard/x1-very-long | yes | 53/53 | 0 | ok | 0/62 | 3.1 | $0.119 | 33 s |
| hard/x2-adult-male-ranges | yes | 8/8 | 0 | ok | 0/13 | 2.8 | $0.055 | 9 s |
| hard/x3-less-than-values | no | 6/8 | 0 | ok | 0/12 | 2.5 | $0.058 | 9 s |
| hard/x4-see-note | no | 8/9 | 0 | ok | 0/12 | 2.7 | $0.060 | 15 s |

### hard/x3-less-than-values

- answers: Troponin I, hs (p. 1): look, expected normal. Needs a look: the sample critical limit is in ng/mL, and this value is in ng/L.
- answers: D-Dimer (p. 1): look, expected normal. Needs a look: the app does not know the test name "D-Dimer"; the row has words or numbers the app does not read: "FEU".

### hard/x4-see-note

- answers: Strep A Antigen, Rapid (p. 2): look, expected normal. Needs a look: the app does not know the test name "Strep A Antigen, Rapid".
