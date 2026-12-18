# Notes for coding agents

- Read `../README.md` and `README.md` first. The Sully docs this app follows are in `docs-sully/`.
- Every Sully request is billable. Never retry one automatically. Text to JSON results are cached per chunk of pages, by the hash of the schema and the chunk's text (`lib/extract.ts`, `lib/pipeline.ts`).
- Keep each Text to JSON chunk small (`CHUNK_CHARS` in `lib/config.ts`). A long chunk with many rows runs past the gateway's time limit (a 524 after about 125 seconds).
- The model never decides a status. Every status comes from plain code in `lib/results.ts` and `lib/labs.ts`, with the limits in `config/critical.json`.
- A wrong "Normal" is the worst mistake here. A result is Normal only when plain code knows every word on its row and its note, the test name is in `config/tests.json`, the value is inside the printed range in the same unit, and the lab's flag agrees. Anything else is Needs a look, Not ready or Critical.
- Do not trust Text to JSON's fields on their own. Plain code finds the row on the page and reads the value, range and flag from the row's own words.
- M1 never sees the pages. It gets plain code's facts for each result (`factOf` in `lib/letter.ts`) and nothing else. Every line it writes is checked in `lib/checks.ts`; a line that still fails after one rewrite is replaced by plain code's own.
- While a result is Critical and no call is recorded, no letter is drafted, and the API refuses to draft one.
- Write the "what this test measures" lines in your own words, at grade 8 or lower, with a medlineplus.gov link. Keep the line "Source: MedlinePlus, National Library of Medicine" and "not endorsed by NLM or MedlinePlus" wherever the links are listed. No NLM or MedlinePlus logos.
- For every change to a rule, add tests in both directions: in `tests/rules.ts`, and in `tests/adversarial.ts` (lines that must not be Normal, and everyday lines that must be). Then run the live eval with `--fresh`: cached pages hide reading differences.
- The app never sends a message and never places an order.
- Code the browser imports (`lib/labs.ts`, `lib/labels.ts`, `lib/format.ts`, `lib/status.ts`, `lib/letterdoc.ts`) must not import Node modules. `lib/catalog.ts` reads files, so pass what the browser needs as props.
- In development, restart the dev server after editing files under `lib/` or `config/`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
