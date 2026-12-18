/**
 * The test list (config/tests.json) and the critical limits (config/critical.json).
 *
 * A test name as printed ("ALT (SGPT)", "Potassium, serum") is matched to a key only by its whole name,
 * after small words like "serum" are taken off the ends. A name the list does not know gets no key: the
 * result is still read, but plain code says so and a person checks it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export type TestInfo = {
  name: string;
  plain: string;
  group: string;
  names: string[];
  urineNames?: string[];
  measures: string;
  link: string;
  units?: string[];
  unitsWithRange?: Record<string, [number, number]>;
};
export type Catalog = {
  checkedOn: string;
  sourceNote: string;
  groups: Record<string, string>;
  tests: Record<string, TestInfo>;
  alsoKnown: Array<{ group: string; names: string[]; units?: Record<string, string[]> }>;
};

/**
 * The units a number must be in for plain code to call it Normal: `units` always, `withRange` only when the printed range shows
 * the same unit. Null when the list has no unit for this name: such a number is never Normal.
 */
export function expectedUnits(key: string | null, printed: string): { units: string[]; withRange: Record<string, [number, number]> } | null {
  const c = catalog();
  if (key) {
    const t = c.tests[key];
    return t?.units ? { units: t.units, withRange: t.unitsWithRange ?? {} } : null;
  }
  const n = normName(printed);
  const stripped = n
    .replace(/\b(?:urine|ua)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const a of c.alsoKnown) {
    const u = a.units?.[n] ?? a.units?.[stripped];
    if (u) return { units: u, withRange: {} };
  }
  return null;
}
/** `ref` is a usual adult range in this unit and `plausible` the values that make sense in it: both pick the unit when none is printed. */
export type Limit = { test: string; unit: string; below?: number; above?: number; ref?: [number, number]; plausible?: [number, number] };
export type Critical = { note: string; sameUnits: string[][]; notSame?: Record<string, string[]>; alsoSame?: Record<string, string[][]>; limits: Limit[] };

const holder = globalThis as unknown as { __catalog?: Catalog; __critical?: Critical };
const CONFIG = path.join(process.cwd(), "config");

export function catalog(): Catalog {
  holder.__catalog ??= JSON.parse(readFileSync(path.join(CONFIG, "tests.json"), "utf8")) as Catalog;
  return holder.__catalog;
}
export function critical(): Critical {
  holder.__critical ??= JSON.parse(readFileSync(path.join(CONFIG, "critical.json"), "utf8")) as Critical;
  return holder.__critical;
}

/** Words that can sit at either end of a printed test name without changing the test. */
const EDGE_WORDS = new Set(["serum", "plasma", "ser", "s", "p", "level", "lvl", "venous", "whole", "random", "quant", "quantitative", "result"]);

/** A test name in one form: lower case, no punctuation but the few that matter, no "serum" at the ends. */
export function normName(name: string): string {
  let words = name
    .toLowerCase()
    .replace(/[‐‑\u2013\u2014]/g, "-")
    .replace(/[(),:;[\]{}"']/g, " ")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\.(?=\s|$)/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 1 && EDGE_WORDS.has(words[0])) words = words.slice(1);
  while (words.length > 1 && EDGE_WORDS.has(words[words.length - 1])) words = words.slice(0, -1);
  return words.join(" ");
}

type Index = { blood: Map<string, string>; urine: Map<string, string>; other: Map<string, string>; words: Set<string> };
let index: Index | undefined;

function buildIndex(): Index {
  const c = catalog();
  const blood = new Map<string, string>();
  const urine = new Map<string, string>();
  const other = new Map<string, string>();
  const words = new Set<string>();
  const addWords = (n: string) => n.split(/[\s/-]+/).forEach((w) => w && words.add(w));
  for (const [key, t] of Object.entries(c.tests)) {
    for (const n of [t.name, ...t.names]) {
      blood.set(normName(n), key);
      addWords(normName(n));
    }
    for (const n of t.urineNames ?? []) {
      urine.set(normName(n), key);
      addWords(normName(n));
    }
  }
  for (const a of c.alsoKnown)
    for (const n of a.names) {
      other.set(normName(n), a.group);
      addWords(normName(n));
    }
  return { blood, urine, other, words };
}

/** The key for a printed test name, or null. In a urine section, "Protein" is the urine test. */
export function findTest(name: string, urine: boolean): { key: string | null; group: string; known: boolean } {
  index ??= buildIndex();
  const n = normName(name);
  const c = catalog();
  // Names like "Protein, urine" or "Urine glucose" are urine tests wherever they sit.
  const urineWord = /\burine\b|\bua\b/.test(n);
  const stripped = n
    .replace(/\b(?:urine|ua)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (urine || urineWord) {
    const k = index.urine.get(n) ?? index.urine.get(stripped) ?? (urineWord ? index.blood.get(n) : undefined);
    if (k && c.tests[k].group === "urine") return { key: k, group: "urine", known: true };
  }
  const key = index.blood.get(n);
  if (key && (!urine || c.tests[key].group === "urine")) return { key, group: c.tests[key].group, known: true };
  if (urine) {
    // "Bilirubin" or "WBC" under a urinalysis heading: the list has them as "bilirubin urine", "wbc urine".
    const u = index.other.get(`${stripped} urine`) ?? index.other.get(`urine ${stripped}`);
    if (u === "urine") return { key: null, group: "urine", known: true };
  }
  const g = index.other.get(n);
  if (g) return { key: null, group: urine ? "urine" : g, known: true };
  if (urine && key) return { key: null, group: "urine", known: false };
  return { key: null, group: urine ? "urine" : "other", known: false };
}

/** Every word that is part of some known test name. */
export function testNameWords(): Set<string> {
  index ??= buildIndex();
  return index.words;
}

/** Every printed name of every known test, longest first (for finding test names inside a sentence). */
export function allTestNames(): Array<{ name: string; key: string | null }> {
  const c = catalog();
  const out: Array<{ name: string; key: string | null }> = [];
  for (const [key, t] of Object.entries(c.tests)) for (const n of new Set([t.name, t.plain, ...t.names, ...(t.urineNames ?? [])].map(normName))) out.push({ name: n, key });
  for (const a of c.alsoKnown) for (const n of a.names) out.push({ name: normName(n), key: null });
  return out.sort((a, b) => b.name.length - a.name.length);
}

export function groupName(g: string): string {
  return catalog().groups[g] ?? catalog().groups.other;
}

export function testInfo(key: string | null): TestInfo | undefined {
  return key ? catalog().tests[key] : undefined;
}

/** What the browser needs from the catalog: names, groups, what each test measures, links. */
export function publicInfo(): TestNames {
  const c = catalog();
  return {
    tests: Object.fromEntries(Object.entries(c.tests).map(([k, t]) => [k, { name: t.name, plain: t.plain, measures: t.measures, link: t.link }])),
    groups: c.groups,
    sourceNote: c.sourceNote,
  };
}
export type TestNames = { tests: Record<string, { name: string; plain: string; measures: string; link: string }>; groups: Record<string, string>; sourceNote: string };
