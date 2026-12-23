/**
 * Plain-code checks on every line M1 writes. A line that fails gets one rewrite; a line that still fails
 * is replaced by plain code's own wording (lib/letter.ts). Nothing here calls a model.
 *
 *   numbers      every number in the line is one of the facts (value, range, earlier value, date)
 *   named        every result that is not normal is named, with a word for its status
 *   status       no sentence gives a result a status it does not have ("high" about a normal result)
 *   invented     no test is named that is not in the facts
 *   trend        words like "went up" only for a result whose trend says so
 *   diagnosis    no illness, no cause, no guess at what a result means
 *   advice       nothing to take, stop, eat or do
 *   reassurance  no "nothing to worry about", "you are fine", and no alarm words
 *   reading      Flesch-Kincaid grade, worked out here: 8 or lower for the letter
 *   length       short lines
 */
import { allTestNames, normName, testInfo } from "./catalog";
import { UNIT_RE } from "./labs";
import { effective } from "./status";
import type { CheckId, CheckResult, Issue, LabResult, Line } from "./types";

export const CHECK_LABELS: Record<CheckId, string> = {
  numbers: "Every number is in the results",
  named: "Every result that is not normal is named",
  status: "No result gets the wrong status",
  invented: "No test is named that is not in the results",
  trend: "Trend words match the earlier report",
  diagnosis: "No diagnosis or cause",
  advice: "No advice on medicine, food or activity",
  reassurance: "No reassurance and no alarm",
  reading: "Reading level grade 8 or lower",
  length: "Short lines",
};

/** Plain code's name for a result in a letter: "potassium", "hemoglobin A1c". */
export function plainName(r: LabResult): string {
  return testInfo(r.key)?.plain ?? r.test;
}

// ---------- Words ----------

const DIAGNOSIS = new RegExp(
  [
    "diabet\\w*",
    "prediabet\\w*",
    "an(?:a)?emi\\w*",
    "kidney (?:disease|failure|damage|injury|problem\\w*)",
    "renal (?:disease|failure|insufficiency)",
    "ckd",
    "aki",
    "liver (?:disease|damage|failure|problem\\w*)",
    "fatty liver",
    "cirrhosis",
    "hepatitis(?! c antibody| c ab| b surface)",
    "infect\\w*",
    "uti",
    "cancer\\w*",
    "tumou?r\\w*",
    "malignan\\w*",
    "leuk(?:a)?emi\\w*",
    "lymphoma",
    "hypo-?thyroid\\w*",
    "hyper-?thyroid\\w*",
    "thyroid (?:disease|problem\\w*|disorder)",
    "deficien\\w*",
    "dehydrat\\w*",
    "gout",
    "heart attack\\w*",
    "heart (?:disease|failure|damage|problem\\w*)",
    "stroke",
    "lupus",
    "arthritis",
    "inflamm\\w*",
    "disease\\w*",
    "disorder\\w*",
    "syndrome\\w*",
    "illness\\w*",
    "\\w+(?:a)?emia",
    "\\w+itis",
    "\\w+osis",
    "diagnos\\w*",
    "sign of",
    "signs of",
    "symptom\\w*",
    "caused by",
    "because of",
    "due to",
    "points? to",
    "suggests?",
    "indicates?",
    "(?:could|may|might|can) (?:mean|be|point|show|signal)",
    "likely",
    "probably",
    "risk of",
    "at risk",
    "bleed\\w*",
    "clot(?:s|ting)? (?:problem|disorder)",
    "pregnan\\w*",
    "overweight",
    "obes\\w*",
  ].join("|"),
  "i",
);
const ADVICE =
  /\b(?:take|taking|stop|stopping|start|starting|medicine\w*|medication\w*|pills?|dose\w*|dosage|supplement\w*|vitamins? pills?|prescri\w*|diet\w*|eat\w*|drink\w*|food\w*|exercis\w*|avoid\w*|cut back|cut down|lose weight|weight loss|should|must|have to|need to|needs to|fast(?:ing)? before|water|salt|sugar intake|alcohol|smok\w*|insulin|statin\w*|antibiotic\w*|go to the (?:er|emergency)|see a (?:doctor|specialist))\b/i;
const REASSURANCE =
  /\b(?:nothing to worry|no need to worry|not to worry|don'?t worry|do not worry|no worries|you are fine|you'?re fine|all good|all set|healthy|good news|great news|bad news|perfect\w*|excellent|great|good|fine|safe|nothing serious|not serious|serious|no concern\w*|no cause for concern|concern\w*|reassur\w*|relax\w*|better|worse|worsen\w*|improv\w*|alarm\w*|danger\w*|scary|frighten\w*|emergency|911|urgent\w*|immediately|right away|life[- ]threatening|worry|worried|nothing wrong|normal for you|ok(?:ay)?)\b/i;
/** A sentence about a change since last time. */
const TREND_UP = /\b(?:went up|gone up|has risen|rose|risen|increas\w*|climb\w*|higher than (?:before|last|your last|the last|it was|in)|up from|up since)\b/i;
const TREND_DOWN = /\b(?:went down|gone down|has fallen|fell|fallen|dropp\w*|decreas\w*|lower than (?:before|last|your last|the last|it was|in)|down from|down since)\b/i;
const TREND_SAME = /\b(?:stayed the same|the same as (?:before|last|your last|the last)|unchanged|did not change|has not changed|no change|steady|stable)\b/i;

/** Status words a sentence may use for each status. */
const STATUS_SAYS: Record<string, RegExp> = {
  high: /\b(?:high|higher|above)\b/i,
  low: /\b(?:low|lower|below)\b/i,
  abnormal:
    /\b(?:not the (?:usual|expected)|not what the lab expects|differ\w*|outside|positive|reactive|found|showed|shows|detected|present|trace|small|moderate|large|1\+|2\+|3\+|4\+|abnormal|unusual|not usual)\b/i,
  normal: /\b(?:inside|within|in the (?:usual|normal|lab'?s?) range|in range|usual range|normal|expected)\b/i,
  not_ready: /\b(?:not ready|not back|pending|not done|not finished|new sample|another sample|redo|re-?done|again|repeat\w*|could not|couldn'?t|cancel\w*|still working|in progress|waiting)\b/i,
  look: /\b(?:check\w*|review\w*|look\w* (?:at|over|into)|confirm\w*|going over|will (?:tell|let) you)\b/i,
  critical: /\b(?:called|call|spoke|talked|critical|very high|very low|far (?:above|below|outside))\b/i,
};
/** Words that say a status. Used to catch the wrong status on a result. */
const SAYS_HIGH = /\b(?:high|higher|above|elevated|raised)\b/i;
const SAYS_LOW = /\b(?:low|lower|below|decreased|reduced)\b/i;
/** "Inside the usual range", "in range", "normal", but not "the normal range" on its own ("higher than the normal range"). */
const SAYS_IN_RANGE =
  /\b(?:inside|within|in)\s+(?:the\s+)?(?:lab(?:'?s|\s+s)?\s+)?(?:usual\s+|normal\s+|expected\s+|reference\s+)?(?:range|limits)\b|\bnormal\b(?!\s+(?:range|limits))|\bas expected\b|\bwhat the lab expects\b/i;
const SAYS_CRITICAL = /\b(?:critical|very high|very low|panic|dangerous\w*)\b/i;
const SAYS_NOT_READY = /\b(?:not ready|not back|pending|not done|not finished|cancel\w*)\b/i;

/** Splits text into sentences. Decimal points and "Dr." do not end a sentence. */
export function sentences(text: string): string[] {
  return text
    .replace(/\b(Dr|Mr|Mrs|Ms|vs|e\.g|i\.e)\./gi, "$1")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------- Test names in a line ----------

/** Every name a result goes by: as written, plain name, and every name in config/tests.json for its key. */
function namesFor(r: LabResult): string[] {
  const out = new Set<string>([normName(r.test), normName(plainName(r))]);
  for (const n of allTestNames()) if (r.key && n.key === r.key) out.add(n.name);
  return [...out].filter((n) => n.length >= 2);
}
const has = (text: string, name: string) => new RegExp(`(?:^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]+")}(?:$|[^a-z0-9])`, "i").test(text);
/** Lower case, punctuation as spaces, so names match however they are written. */
const flat = (t: string) =>
  ` ${t
    .toLowerCase()
    .replace(/[‐-―]/g, "-")
    .replace(/[^a-z0-9+\s-]/g, " ")
    .replace(/\s+/g, " ")} `;

/** Which results a piece of text names. */
export function named(text: string, results: LabResult[]): LabResult[] {
  const t = flat(text);
  return results.filter((r) => namesFor(r).some((n) => has(t, n)));
}

/** Test names in the text that are not any of these results. Longest names first, each spot used once. */
export function otherTests(text: string, results: LabResult[]): string[] {
  let t = flat(text);
  for (const r of results)
    for (const n of namesFor(r).sort((a, b) => b.length - a.length))
      t = t.replace(new RegExp(`(?<=[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]+")}(?=[^a-z0-9])`, "gi"), " # ");
  const found: string[] = [];
  for (const n of allTestNames()) {
    // Short everyday words in the list ("iron", "blood", "protein", "glucose") only count when they stand alone.
    if (n.name.length < 3) continue;
    if (/^(?:blood|urine|color|clarity|appearance|count|ratio|total|free|test|level)$/.test(n.name)) continue;
    if (has(t, n.name)) {
      found.push(n.name);
      t = t.replace(new RegExp(`(?<=[^a-z0-9])${n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]+")}(?=[^a-z0-9])`, "gi"), " # ");
    }
  }
  return found;
}

// ---------- Numbers ----------

/** The numbers a line may use: every value, range end, earlier value, and the parts of every date. */
export function allowedNumbers(results: LabResult[], extraDates: Array<string | null> = []): Set<string> {
  const out = new Set<string>();
  const addAll = (t: string | null | undefined) => {
    for (const m of (t ?? "").matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)) out.add(canon(m[0]));
  };
  const dates = [...extraDates];
  for (const r of results) {
    addAll(r.value);
    addAll(r.range);
    addAll(r.trend?.earlier);
    dates.push(r.collected, r.trend?.earlierDate ?? null, r.trend?.date ?? null);
  }
  for (const d of dates) {
    const m = d?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) [m[1], String(+m[2]), String(+m[3]), m[1].slice(2)].forEach((x) => out.add(x));
  }
  return out;
}
const canon = (n: string) => {
  const x = Number(n.replace(/,/g, ""));
  return Number.isFinite(x) ? String(x) : n;
};

/** Numbers written in a line, once test names ("A1c", "B12", "T4") and units ("1.73 m2") are taken out. */
export function numbersIn(text: string): string[] {
  let t = text.replace(UNIT_RE, " ");
  for (const n of allTestNames()) if (/\d/.test(n.name)) t = t.replace(new RegExp(`(?<![a-z0-9])${n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]?")}(?![a-z0-9])`, "gi"), " ");
  t = t.replace(/\b(?:a1c|hba1c|b12|t4|t3|b-12|25-oh|25-hydroxy|co2|1\.73\s?m2)\b/gi, " ").replace(/\b[1-4]\+/g, (m) => m.replace("+", ""));
  return [...t.matchAll(/(?<![A-Za-z])\d+(?:,\d{3})*(?:\.\d+)?/g)].map((m) => canon(m[0]));
}

// ---------- Reading level ----------

/** Syllables in one word, by vowel groups. Good enough for a reading-level check. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

/**
 * Flesch-Kincaid grade level: 0.39 x words per sentence + 11.8 x syllables per word - 15.59.
 * Test names count as one short word each: the reader is told the name, it is not a word to know.
 */
export function gradeLevel(text: string): number {
  let t = text;
  for (const n of allTestNames()) if (n.name.length >= 3) t = t.replace(new RegExp(`(?<![a-z0-9])${n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]+")}(?![a-z0-9])`, "gi"), "test");
  t = t.replace(UNIT_RE, "units");
  const sents = sentences(t);
  const words = t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  if (!words.length || !sents.length) return 0;
  const syl = words.reduce((n, w) => n + (/^[\d.,<>+%-]+$/.test(w) ? 1 : syllables(w)), 0);
  return Math.round((0.39 * (words.length / sents.length) + 11.8 * (syl / words.length) - 15.59) * 10) / 10;
}

// ---------- The checks ----------

/** Text with test names taken out, so "Hepatitis C antibody" or "Glucose" do not trip the word lists. */
function withoutNames(text: string): string {
  let t = flat(text);
  for (const n of allTestNames()) if (n.name.length >= 2) t = t.replace(new RegExp(`(?<=[^a-z0-9])${n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[\\s-]+")}(?=[^a-z0-9])`, "gi"), " ");
  return t;
}

export type LineInput = { line: Line; results: LabResult[]; part: "letter" | "team"; dates?: Array<string | null> };

/** Every check on one line. Returns the issues found. */
export function checkLine({ line, results, part, dates = [] }: LineInput): Issue[] {
  const issues: Issue[] = [];
  const add = (check: CheckId, text: string) => issues.push({ check, text, about: line.about, part });
  const text = line.text.trim();
  if (!text) {
    add("length", "The line is empty.");
    return issues;
  }

  // numbers
  const allowed = allowedNumbers(results, dates);
  const extra = numbersIn(text).filter((n) => !allowed.has(n));
  if (extra.length) add("numbers", `Numbers not in the results: ${[...new Set(extra)].join(", ")}.`);

  // invented tests
  const others = otherTests(text, results);
  if (others.length) add("invented", `Names a test that is not in these results: ${others.join(", ")}.`);

  // named, with the right status words, in the same sentence
  const sents = sentences(text);
  for (const r of results) {
    const st = effective(r);
    if (st === "normal") continue;
    // The sentence that names it, and the next one if that names no other result ("Your potassium was 5.6. This is higher than ...").
    const where = sents.flatMap((s, i) => {
      if (!named(s, [r]).length) return [];
      const next = sents[i + 1];
      return next && !named(next, results).length ? [`${s} ${next}`] : [s];
    });
    if (!where.length) {
      add("named", `Does not name ${plainName(r)} (${statusWord(st)}).`);
      continue;
    }
    if (!where.some((s) => STATUS_SAYS[st]?.test(s))) add("named", `Names ${plainName(r)} but does not say it is ${statusWord(st)}.`);
  }

  // The wrong status: a sentence that names results and gives them a status none of them has.
  // In the letter, a result that needs a look or is not ready gets no status words at all: the patient
  // only hears that the care team is checking it, or that it is not ready. In the care team's lines
  // those results are left out of this check: their lines explain a conflict in words ("flagged H, but
  // inside the range"). Only "not ready" about a result that needs a look is caught there.
  for (const s of sents) {
    const about = named(s, results);
    if (!about.length) continue;
    const sts = new Set(about.map(effective));
    const plain = withoutNames(s);
    const trendUp = TREND_UP.test(s) && about.some((r) => r.trend?.direction === "up");
    const trendDown = TREND_DOWN.test(s) && about.some((r) => r.trend?.direction === "down");
    if (sts.has("look") || sts.has("not_ready")) {
      // In the care team's lines, "not ready" about results that all need a look is still a wrong status.
      if (part !== "letter") {
        if (!sts.has("not_ready") && /\bnot ready\b/i.test(plain))
          add("status", `"${s.slice(0, 80)}" says not ready about ${about.map((r) => `${plainName(r)} (${statusWord(effective(r))})`).join(", ")}.`);
        continue;
      }
      const said: string[] = [];
      if (SAYS_HIGH.test(plain) && !trendUp) said.push("high");
      if (SAYS_LOW.test(plain) && !trendDown) said.push("low");
      if (SAYS_IN_RANGE.test(plain)) said.push("in range");
      if (SAYS_CRITICAL.test(plain)) said.push("critical");
      if (sts.has("look") && SAYS_NOT_READY.test(plain)) said.push("not ready");
      const unsure = about.filter((r) => ["look", "not_ready"].includes(effective(r)));
      if (said.length)
        add(
          "status",
          `"${s.slice(0, 80)}" says ${said.join(", ")} about ${unsure.map((r) => `${plainName(r)} (${statusWord(effective(r))})`).join(", ")}. Give those results a sentence of their own.`,
        );
      continue;
    }
    const wrong: string[] = [];
    if (SAYS_HIGH.test(plain) && !sts.has("high") && !sts.has("critical") && !trendUp) wrong.push("high");
    if (SAYS_LOW.test(plain) && !sts.has("low") && !sts.has("critical") && !trendDown) wrong.push("low");
    if (SAYS_IN_RANGE.test(plain) && !sts.has("normal")) wrong.push("in range");
    if (SAYS_CRITICAL.test(plain) && !sts.has("critical")) wrong.push("critical");
    if (wrong.length) add("status", `"${s.slice(0, 80)}" says ${wrong.join(", ")} about ${about.map((r) => `${plainName(r)} (${statusWord(effective(r))})`).join(", ")}.`);
  }

  // trend
  for (const s of sents) {
    const about = named(s, results);
    const words: Array<[RegExp, string]> = [
      [TREND_UP, "up"],
      [TREND_DOWN, "down"],
      [TREND_SAME, "same"],
    ];
    for (const [re, dir] of words) {
      if (!re.test(s)) continue;
      const ok = (about.length ? about : results).some((r) => r.trend?.direction === dir);
      if (!ok) add("trend", `"${s.slice(0, 80)}" says it went ${dir === "same" ? "nowhere (the same)" : dir}, but no result named there has that trend.`);
    }
  }

  const bare = withoutNames(text);
  const dx = bare.match(DIAGNOSIS);
  if (dx) add("diagnosis", `Uses "${dx[0].trim()}". Lines must not name an illness or a cause.`);
  const adv = bare.match(ADVICE);
  if (adv && !(part === "team" && /^(?:need to|needs to|should|must|have to)$/i.test(adv[0]))) add("advice", `Uses "${adv[0].trim()}". Lines must not give advice.`);
  if (part === "letter") {
    const re = bare.match(REASSURANCE);
    if (re) add("reassurance", `Uses "${re[0].trim()}". The letter must not reassure or alarm.`);
  }

  if (part === "letter") {
    const g = gradeLevel(text);
    if (g > 10) add("reading", `Reads at grade ${g}. Use shorter words and sentences.`);
    if (text.length > 480 || sents.length > 5) add("length", `${text.length} characters in ${sents.length} sentences. Keep it under 480 characters and 5 sentences.`);
  } else if (text.length > 300) add("length", `${text.length} characters. Keep it under 300.`);
  return issues;
}

export function statusWord(s: string): string {
  return ({ normal: "in range", high: "high", low: "low", abnormal: "not the expected result", critical: "critical", not_ready: "not ready", look: "being checked" } as Record<string, string>)[s] ?? s;
}

/** The checks list shown on screen, from all issues across the lines. */
export function summarize(issues: Issue[], part: "letter" | "team", grade?: number): CheckResult[] {
  const ids: CheckId[] =
    part === "letter"
      ? ["numbers", "named", "status", "invented", "trend", "diagnosis", "advice", "reassurance", "reading", "length"]
      : ["numbers", "named", "status", "invented", "trend", "diagnosis", "advice", "length"];
  return ids.map((id) => {
    const mine = issues.filter((i) => i.check === id);
    let detail = mine.length ? mine.map((i) => i.text).join(" ") : "Passed.";
    if (id === "reading" && grade !== undefined) {
      const fail = grade > 8;
      if (fail) mine.push({ check: "reading", text: `The letter reads at grade ${grade}.` });
      detail = `Grade ${grade} for the whole letter.${mine.length ? ` ${mine.map((i) => i.text).join(" ")}` : ""}`;
    }
    return { id, label: CHECK_LABELS[id], pass: !mine.length, detail };
  });
}
