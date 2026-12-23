# Notes for coding agents

- Read `../README.md` and `README.md` first. The Sully docs this app follows are in `docs-sully/`.
- Every Sully request is billable. Never retry one automatically. Text to JSON results are cached per chunk of pages, by the hash of the schema and the chunk's text (`lib/extract.ts`, `lib/pipeline.ts`).
- Keep each Text to JSON chunk small (`CHUNK_CHARS` in `lib/config.ts`). A long chunk with many rows runs past the gateway's time limit (a 524 after about 125 seconds).
- The model never decides a status. Every status comes from plain code in `lib/results.ts` and `lib/labs.ts`, with the limits in `config/critical.json`.
- A wrong "In range" (status key `normal`) is the worst mistake here. A result is In range only when plain code knows every word on its row, no note anywhere in the report has a word outside the neutral list (any note in the report counts, not only the one under the row), the test name is in `config/tests.json`, the value is inside the printed range in the expected unit, and the lab's flag agrees. Anything else is Needs a look, Not ready or Critical.
- Do not trust Text to JSON's fields on their own. Plain code finds the row on the page and reads the value, range and flag from the row's own words.
- M1 never sees the pages. It gets plain code's facts for each result (`factOf` in `lib/letter.ts`) and nothing else. Every line it writes is checked in `lib/checks.ts`; a line that still fails after one rewrite is replaced by plain code's own.
- While a Critical result has no recorded call that covers it, no letter is drafted, and the API refuses to draft, print or approve one. A letter whose facts changed since drafting is thrown away.
- Write the "what this test measures" lines in your own words, at grade 8 or lower, with a medlineplus.gov link. Keep the line "Source: MedlinePlus, National Library of Medicine" and "not endorsed by NLM or MedlinePlus" wherever the links are listed. No NLM or MedlinePlus logos.
- For every change to a rule, add tests in both directions: in `tests/rules.ts`, and in `tests/adversarial.ts` (lines that must not be In range, and everyday lines that must be). Guard changes go in `tests/guards.ts`. `tests/final.ts` must keep 0 wrong In range and at least 24 clean results In range. Then run the live eval with `--fresh`: cached pages hide reading differences.
- The app never sends a message and never places an order.
- Code the browser imports (`lib/labs.ts`, `lib/labels.ts`, `lib/format.ts`, `lib/status.ts`, `lib/letterdoc.ts`) must not import Node modules. `lib/catalog.ts` reads files, so pass what the browser needs as props.
- In development, restart the dev server after editing files under `lib/` or `config/`.
