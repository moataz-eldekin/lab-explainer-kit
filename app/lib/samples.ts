/**
 * Sample lab reports in test-data/<set>/<slug>/. Sets: "charts" (the 8 samples the app shows),
 * "held-out" and "hard" (written after the code, used by the eval only).
 *
 *   chart.json         title, description, patient (name, DOB, sex, age as staff enter them),
 *                      which pages are scans, and which pages are an earlier report (for trends)
 *   pages.md           every page's text, each after a "===== PAGE n =====" line
 *   scans/page-<n>.png the scanned pages as images: loading the sample reads them with OCR,
 *                      so the OCR path runs on the samples too
 *   expected.json      the right status for every result, and the planted problems
 *   demo-results.json  a recorded live run (the read and M1's lines), replayed in demo mode
 *
 * All synthetic. No real patient data.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { TEST_DATA_DIR } from "./config";
import { markPages, ocr, splitText } from "./pages";
import type { Page } from "./types";

export const SETS = ["charts", "held-out", "hard"] as const;
export type SampleSet = (typeof SETS)[number];

export type SampleReport = {
  slug: string;
  set: SampleSet;
  title: string;
  description: string;
  patient: { name: string; dob?: string; sex?: "female" | "male"; age?: number };
  scanned?: number[];
  /** Pages that belong to an earlier report. */
  earlier?: number[];
  pageCount: number;
};

export type DemoResults = {
  /** Raw Text to JSON output per chunk, keyed by the chunk's hash, or by its page numbers ("1,2,3"). */
  chunks: Record<string, unknown>;
  /** A live run's M1 lines, keyed by a hash of the request. */
  lines: Record<string, unknown>;
};

const SAFE = /^[a-z0-9-]+$/;
const DIRS: Record<SampleSet, string> = { charts: path.join(TEST_DATA_DIR, "charts"), "held-out": path.join(TEST_DATA_DIR, "held-out"), hard: path.join(TEST_DATA_DIR, "hard") };
const dirOf = (set: SampleSet) => DIRS[set];
export const isSet = (s: unknown): s is SampleSet => typeof s === "string" && (SETS as readonly string[]).includes(s);

export async function listSamples(set: SampleSet = "charts"): Promise<SampleReport[]> {
  let slugs: string[] = [];
  try {
    slugs = await fs.readdir(/*turbopackIgnore: true*/ dirOf(set));
  } catch {
    return [];
  }
  const out: SampleReport[] = [];
  for (const slug of slugs.filter((s) => SAFE.test(s)).sort()) {
    try {
      const c = JSON.parse(await fs.readFile(path.join(dirOf(set), slug, "chart.json"), "utf8"));
      const pages = splitText(await fs.readFile(path.join(dirOf(set), slug, "pages.md"), "utf8"));
      out.push({ ...c, slug, set, pageCount: pages.length });
    } catch {
      // not a sample folder
    }
  }
  return out;
}

/** The sample's pages. Scanned pages are read from their image by OCR, as an upload would be. */
export async function loadSample(slug: string, set: SampleSet = "charts"): Promise<{ sample: SampleReport; pages: Page[]; images: Map<number, Buffer> } | undefined> {
  if (!SAFE.test(slug) || !isSet(set)) return undefined;
  try {
    const dir = path.join(dirOf(set), slug);
    const texts = splitText(await fs.readFile(path.join(dir, "pages.md"), "utf8"));
    const sample = { ...JSON.parse(await fs.readFile(path.join(dir, "chart.json"), "utf8")), slug, set, pageCount: texts.length } as SampleReport;
    const images = new Map<number, Buffer>();
    const pages: Page[] = [];
    for (const [i, text] of texts.entries()) {
      const n = i + 1;
      const role = sample.earlier?.includes(n) ? "earlier" : "current";
      const png = sample.scanned?.includes(n) ? await fs.readFile(path.join(dir, "scans", `page-${n}.png`)).catch(() => undefined) : undefined;
      if (png) {
        const r = await ocr(png);
        images.set(n, png);
        pages.push({ n, text: r.text, role, source: "ocr", confidence: r.confidence, image: true, status: "ok" });
      } else {
        pages.push({ n, text, role, source: "text", status: "ok" });
      }
    }
    return { sample, pages: markPages(pages), images };
  } catch {
    return undefined;
  }
}

/** The recorded run for a sample. `key` is "<set>/<slug>" or a bare slug from the main set. */
export async function demoResults(key: string | undefined): Promise<DemoResults | undefined> {
  if (!key) return undefined;
  const [set, slug] = key.includes("/") ? key.split("/", 2) : ["charts", key];
  if (!isSet(set) || !SAFE.test(slug)) return undefined;
  try {
    const r = JSON.parse(await fs.readFile(path.join(dirOf(set), slug, "demo-results.json"), "utf8")) as Partial<DemoResults>;
    return { chunks: r.chunks ?? {}, lines: r.lines ?? {} };
  } catch {
    return undefined;
  }
}
