# Eval results

Run 2026-12-18 16:30, set: charts, fresh. 7 of 8 reports pass.

- Right statuses: 79 of 80
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready results missed or added: 0
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 108
- Lines in plain code's own words (M1's failed a check): 3
- Cost: Text to JSON $0.40 (8 requests at $0.05), M1 $0.050 (21 calls), judge $0.039

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| 01-critical-potassium | yes | 13/13 | 0 | ok | 0/17 | 2.9 | $0.056 | 16 s |
| 02-hemolyzed-potassium | yes | 18/18 | 0 | ok | 0/23 | 2.9 | $0.057 | 15 s |
| 03-unit-mismatch | yes | 8/8 | 0 | ok | 0/11 | 2.5 | $0.056 | 9 s |
| 04-flag-disagrees | yes | 10/10 | 0 | ok | 0/15 | 3.1 | $0.055 | 15 s |
| 05-corrected-result | no | 5/6 | 0 | ok | 0/8 | 2.3 | $0.057 | 12 s |
| 06-other-patient | yes | 6/6 | 0 | ok | 0/10 | 2.3 | $0.054 | 12 s |
| 07-trend-and-pending | yes | 6/6 | 0 | ok | 0/10 | 1.9 | $0.055 | 12 s |
| 08-urinalysis | yes | 13/13 | 0 | ok | 0/14 | 2.1 | $0.060 | 12 s |

### 05-corrected-result

- answers: Hematocrit (p. 1): look, expected low. Needs a look: the row has words or numbers the app does not read: "SSP 3"; a note on this result has words the app does not read: "SSP"; no value is printed.
