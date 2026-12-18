/**
 * Step 4: Sully M1 writes the words. Plain code checks them.
 *
 * M1 gets only plain code's facts for each result (test, value, unit, printed range, status, trend).
 * It never sees the pages. It writes:
 *   - for the care team, one short line per result
 *   - for the patient, one short line per group of results (salts, kidneys, blood counts, ...)
 * Every line goes through lib/checks.ts. A line that fails gets one rewrite; a line that still fails is
 * replaced by plain code's own wording below. The letter around the lines (greeting, results table,
 * what each test measures, closing) is fixed app text.
 */
import { checkLine, gradeLevel, plainName, statusWord, summarize } from "./checks";
import { catalog, groupName } from "./catalog";
import { hashText } from "./extract";
import { longDay } from "./format";
import { chat, M1_MODEL, type ChatMessage } from "./sully";
import { effective } from "./status";
import type { ApiCall, Issue, LabResult, Line } from "./types";

// ---------- Facts ----------

const STATUS_FACT: Record<string, string> = {
  normal: "inside the printed range",
  high: "above the printed range",
  low: "below the printed range",
  abnormal: "not the result the lab expects",
  critical: "critical: the care team has already called the patient about it",
  not_ready: "not ready: no usable result yet",
  look: "being checked by the care team",
};

/** The facts M1 gets for one result. Nothing else. */
export function factOf(r: LabResult) {
  const st = effective(r);
  return {
    id: r.id,
    test: plainName(r),
    value: st === "not_ready" ? null : r.value,
    unit: r.unit,
    range: r.range,
    status: STATUS_FACT[st],
    ...(r.trend && st !== "not_ready"
      ? {
          earlier: {
            value: r.trend.earlier,
            unit: r.trend.earlierUnit,
            date: r.trend.earlierDate ? longDay(r.trend.earlierDate) : null,
            change: r.trend.direction === "same" ? "the same" : r.trend.direction,
          },
        }
      : {}),
  };
}

/** Results grouped for the letter, in the order of config/tests.json groups. */
export function groupsOf(results: LabResult[]): Array<{ group: string; title: string; results: LabResult[] }> {
  const order = Object.keys(catalog().groups);
  const map = new Map<string, LabResult[]>();
  for (const r of results) map.set(r.group, [...(map.get(r.group) ?? []), r]);
  return [...map.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([group, list]) => ({ group, title: groupName(group), results: list }));
}

// ---------- Prompts ----------

const COMMON = `Use only the facts given. Every number you write must be one of the given values, ranges or dates. Never name an illness, a cause, or what a result might mean. Never give advice about medicine, food, drink or activity. Never say a result is good, bad, fine, safe, serious, or nothing to worry about. Return JSON only.`;

export function letterSystem(): string {
  return [
    `You write the lines of a letter that explains a patient's lab results in plain words. A clinician reviews the letter before it goes out.`,
    `Write one line per group, for a reader at grade 6 to 8: short sentences, everyday words, "you" and "your". One to four sentences per line.`,
    `In each line, name every result in the group that is not inside the printed range, and say plainly what its status says: "higher than the lab's usual range", "lower than the lab's usual range", "not the result the lab expects", "not ready yet", "your care team is checking this result", or "your care team called you about this result". Give a result that is being checked or not ready a sentence of its own, with only those words: never call it high, low or inside the range. Results inside the range can be named together ("Your sodium and chloride were inside the lab's usual range.").`,
    `If a result has an earlier value, you may say it went up, went down or stayed the same since that date. Say nothing about change otherwise.`,
    COMMON,
    `Format: {"groups":[{"group":"<group key>","text":"<the line>"}]}, one entry per group given, in the same order.`,
  ].join("\n");
}

export function teamSystem(): string {
  return [
    `You write one short line per lab result for the care team. Plain and factual, like a chart note: test, value with unit, printed range, status, and the earlier value if given. One sentence, under 200 characters.`,
    `For a result being checked, say "needs review" and what plain code found. For a result that is not ready, say "not ready". For a critical result, say "critical".`,
    COMMON,
    `Format: {"results":[{"id":"<result id>","text":"<the line>"}]}, one entry per result given, in the same order.`,
  ].join("\n");
}

export function letterMessage(groups: ReturnType<typeof groupsOf>): string {
  return JSON.stringify({ groups: groups.map((g) => ({ group: g.group, title: g.title, results: g.results.map(factOf) })) }, null, 1);
}

export function teamMessage(results: LabResult[]): string {
  return JSON.stringify({ results: results.map((r) => ({ ...factOf(r), ...(effective(r) === "look" ? { checking: r.reasons.slice(0, 3) } : {}) })) }, null, 1);
}

export function rewriteMessage(issues: Issue[]): string {
  return `Some lines failed a check. Rewrite only these lines and return the same JSON format with every line:\n${issues.map((i) => `- ${i.about}: ${i.text}`).join("\n")}`;
}

export function chatRequest(messages: ChatMessage[]) {
  return { model: M1_MODEL, messages, response_format: { type: "json_object" as const }, temperature: 0, reasoning_effort: "none" as const, max_completion_tokens: 3000 };
}

export async function callM1(messages: ChatMessage[], label: string): Promise<{ raw: unknown; call: ApiCall }> {
  const r = await chat(chatRequest(messages), label);
  let raw: unknown;
  try {
    raw = JSON.parse(r.content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    raw = {};
  }
  return { raw, call: r.call };
}

/** M1's lines, keyed by group or result id. Anything not asked for is dropped. */
export function linesFrom(raw: unknown, field: "groups" | "results", ids: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const list = (raw as Record<string, unknown>)?.[field];
  if (!Array.isArray(list)) return out;
  for (const x of list) {
    const id = String((x as Record<string, unknown>)?.[field === "groups" ? "group" : "id"] ?? "");
    const text = (x as Record<string, unknown>)?.text;
    if (ids.includes(id) && typeof text === "string" && !out.has(id))
      out.set(
        id,
        text
          .replace(/\s*[\u2014\u2013]\s*/g, ", ")
          .replace(/\s+/g, " ")
          .replace(/\s+([,.;:])/g, "$1")
          .replace(/,(?=[,.])/g, "")
          .trim(),
      );
  }
  return out;
}

// ---------- Plain code's own wording ----------

const val = (r: LabResult) => [r.value, r.unit].filter(Boolean).join(" ");

/** Plain code's sentence for one result in the letter. Used when M1's line fails, or a person changed a status. */
export function fallbackSentence(r: LabResult): string {
  const name = plainName(r);
  const range = r.range ? ` The lab's usual range is ${r.range}.` : "";
  const trend =
    r.trend && r.trend.earlierDate
      ? ` On ${longDay(r.trend.earlierDate)} it was ${r.trend.earlier}${r.trend.earlierUnit ? ` ${r.trend.earlierUnit}` : ""}, so it ${r.trend.direction === "same" ? "stayed the same" : `went ${r.trend.direction}`}.`
      : "";
  switch (effective(r)) {
    case "normal":
      return `Your ${name} was ${val(r)}. This is inside the lab's usual range.${trend}`;
    case "high":
      return `Your ${name} was ${val(r)}. This is higher than the lab's usual range.${range}${trend}`;
    case "low":
      return `Your ${name} was ${val(r)}. This is lower than the lab's usual range.${range}${trend}`;
    case "abnormal":
      return `Your ${name} result was ${r.value}. This is not the result the lab expects.${r.range ? ` The lab expects ${r.range}.` : ""}`;
    case "critical":
      return `Your care team called you about your ${name} result.`;
    case "not_ready":
      return `Your ${name} result is not ready yet.`;
    default:
      return `Your care team is checking your ${name} result.`;
  }
}

/** Plain code's line for a group: one sentence per result. */
export function fallbackGroup(results: LabResult[]): string {
  return results.map(fallbackSentence).join(" ");
}

/** Plain code's line for the care team about one result. */
export function fallbackTeam(r: LabResult): string {
  const st = effective(r);
  const head = `${r.test} ${[r.value, r.unit].filter(Boolean).join(" ") || "(no value)"}${r.range ? `, range ${r.range}` : ""}${r.flag ? `, lab flag ${r.flag}` : ""}`;
  const trend = r.trend && r.trend.earlierDate ? `; was ${r.trend.earlier} on ${r.trend.earlierDate}` : "";
  if (r.override) return `${head}: ${statusWord(st)} (changed by a clinician)${trend}.`;
  if (st === "look") return `${head}: needs review (${r.reasons.slice(0, 2).join("; ")})${trend}.`;
  return `${head}: ${statusWord(st)}${trend}.`;
}

// ---------- Checking and choosing lines ----------

export type Checked = { lines: Line[]; issues: Issue[]; dropped: Array<{ text: string; why: string }> };

/** Checks every line M1 wrote. A line that fails is replaced by plain code's line. A missing line too. */
export function chooseLetter(groups: ReturnType<typeof groupsOf>, m1: Map<string, string>, dates: Array<string | null>): Checked {
  const issues: Issue[] = [];
  const dropped: Checked["dropped"] = [];
  const lines = groups.map((g) => {
    const text = m1.get(g.group);
    if (!text) return { about: g.group, text: fallbackGroup(g.results), fallback: true };
    const found = checkLine({ line: { about: g.group, text, fallback: false }, results: g.results, part: "letter", dates });
    issues.push(...found);
    if (found.length) {
      dropped.push({ text, why: found.map((i) => i.text).join(" ") });
      return { about: g.group, text: fallbackGroup(g.results), fallback: true };
    }
    return { about: g.group, text, fallback: false };
  });
  return { lines, issues, dropped };
}

export function letterIssues(groups: ReturnType<typeof groupsOf>, m1: Map<string, string>, dates: Array<string | null>): Issue[] {
  return groups.flatMap((g) => {
    const text = m1.get(g.group);
    if (!text) return [{ check: "named" as const, text: "No line was written for this group.", about: g.group, part: "letter" as const }];
    return checkLine({ line: { about: g.group, text, fallback: false }, results: g.results, part: "letter", dates });
  });
}

export function chooseTeam(results: LabResult[], m1: Map<string, string>): Checked {
  const issues: Issue[] = [];
  const dropped: Checked["dropped"] = [];
  const lines = results.map((r) => {
    const text = m1.get(r.id);
    if (!text || r.override) return { about: r.id, text: fallbackTeam(r), fallback: true };
    const found = checkLine({ line: { about: r.id, text, fallback: false }, results: [r], part: "team" });
    issues.push(...found);
    if (found.length) {
      dropped.push({ text, why: found.map((i) => i.text).join(" ") });
      return { about: r.id, text: fallbackTeam(r), fallback: true };
    }
    return { about: r.id, text, fallback: false };
  });
  return { lines, issues, dropped };
}

export function teamIssues(results: LabResult[], m1: Map<string, string>): Issue[] {
  return results.flatMap((r) => {
    const text = m1.get(r.id);
    if (!text) return [{ check: "named" as const, text: "No line was written for this result.", about: r.id, part: "team" as const }];
    return checkLine({ line: { about: r.id, text, fallback: false }, results: [r], part: "team" });
  });
}

/** The checks shown for the final lines (after any fallback). */
export function finalLetterChecks(lines: Line[], groups: ReturnType<typeof groupsOf>, dates: Array<string | null>) {
  const issues = lines.flatMap((l) => checkLine({ line: l, results: groups.find((g) => g.group === l.about)?.results ?? [], part: "letter", dates }));
  const grade = gradeLevel(lines.map((l) => l.text).join(" "));
  return { checks: summarize(issues, "letter", grade), grade, issues };
}

export const keyOf = (messages: ChatMessage[]) => hashText(messages.map((m) => ("content" in m ? m.content : "")).join("\n"));
