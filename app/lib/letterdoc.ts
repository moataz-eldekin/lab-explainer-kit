/**
 * The letter as the patient reads it: fixed app text around the checked lines (M1's, plain code's, or a
 * person's edits). No Node imports, so the browser and the print page build the same letter.
 */
import type { TestNames } from "./catalog";
import { longDay } from "./format";
import { claimFit, NO_RANGE, sideShown } from "./fit";
import { called, effective } from "./status";
import type { LabResult, Line, Report } from "./types";

export const DRAFT_LINE = "DRAFT, NOT APPROVED. A person must approve the statuses and this letter before the patient gets it.";

export type LetterDoc = {
  /** Set until a person approves the statuses and the letter. Copy text starts with it. */
  draft?: string;
  greeting: string;
  intro: string;
  sections: Array<{ group: string; title: string; text: string }>;
  table: Array<{ id: string; test: string; result: string; range: string; means: string }>;
  personalNote?: string;
  measures: Array<{ name: string; text: string; link: string }>;
  closing: string;
  signOff: string[];
  source: string;
};

export const MEANS: Record<string, string> = {
  normal: "Inside the range printed on your report",
  high: "Higher than the range printed on your report",
  low: "Lower than the range printed on your report",
  abnormal: "Not the expected result",
  critical: "We called you about this",
  critical_uncalled: "Your care team is checking it",
  not_ready: "Not ready yet",
  look: "Your care team is checking it",
};

/**
 * What a result means, for the table. A phrase about the range only when the value and the printed range agree with it;
 * with no printed range, only the decision a person stored.
 */
export function meansOf(r: LabResult, isCalled: boolean): string {
  const st = effective(r);
  const f = claimFit(r);
  const none = f === "none" ? ` ${NO_RANGE.replace(/\.$/, "")}` : "";
  if (st === "critical") return isCalled ? MEANS.critical : MEANS.critical_uncalled;
  if (st === "normal") return f === "inside" ? MEANS.normal : r.override ? `Your care team reviewed this result.${none}` : MEANS.look;
  if (st === "high") return f === "above" ? MEANS.high : `Your care team marked this result high.${none}`;
  if (st === "low") return f === "below" ? MEANS.low : `Your care team marked this result low.${none}`;
  if (st === "abnormal" && !sideShown(r, st)) return `Your care team marked this result as not the usual result.${none}`;
  return MEANS[st];
}

export const plainOf = (r: LabResult, info: TestNames) => (r.key && info.tests[r.key]?.plain) || r.test;

export function letterDoc(input: {
  patient: string;
  collected: string | null;
  results: LabResult[];
  lines: Line[];
  personalNote?: string;
  clinic: { name: string; phone?: string };
  provider: { name: string; credentials?: string };
  info: TestNames;
  /** The recorded call: "We called you about this" only for the results it covers. */
  call?: Report["call"];
  /** The approval. Without it the letter is a draft. */
  approved?: Report["approved"];
}): LetterDoc {
  const { info } = input;
  const order = Object.keys(info.groups);
  const groups = [...new Set(input.results.map((r) => r.group))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  // The table and the test notes follow the same group order as the letter's lines.
  const results = [...input.results].sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group));
  const measures: LetterDoc["measures"] = [];
  for (const key of new Set(results.map((r) => r.key).filter((k): k is string => Boolean(k)))) {
    const t = info.tests[key];
    if (t) measures.push({ name: t.name, text: t.measures, link: t.link });
  }
  return {
    draft: input.approved ? undefined : DRAFT_LINE,
    greeting: `Dear ${input.patient},`,
    intro: `Your lab results${input.collected ? ` from ${longDay(input.collected)}` : ""} are back. This letter explains them in plain words.`,
    sections: groups.map((g) => ({ group: g, title: info.groups[g] ?? info.groups.other, text: input.lines.find((l) => l.about === g)?.text ?? "" })),
    table: results.map((r) => ({
      id: r.id,
      test: capital(plainOf(r, info)),
      result: effective(r) === "not_ready" ? "Not ready" : [r.value, r.unit].filter(Boolean).join(" ") || "None",
      range: r.range ?? "None printed",
      means: meansOf(r, called({ call: input.call }, r)),
    })),
    personalNote: input.personalNote?.trim() || undefined,
    measures,
    closing: `If you have questions about these results, call us${input.clinic.phone ? ` at ${input.clinic.phone}` : ""}. This letter does not replace a talk with your care team.`,
    signOff: [`${input.provider.name}${input.provider.credentials ? `, ${input.provider.credentials}` : ""}`, input.clinic.name],
    source: "The test links go to MedlinePlus. Source: MedlinePlus, National Library of Medicine. This letter is not endorsed by NLM or MedlinePlus.",
  };
}

/** The letter as plain text, for copying. */
export function letterText(d: LetterDoc): string {
  return [
    ...(d.draft ? [d.draft] : []),
    d.greeting,
    d.intro,
    ...d.sections.map((s) => `${s.title}\n${s.text}`),
    `Your results\n${d.table.map((t) => `- ${t.test}: ${t.result} (range on your report: ${t.range}). ${t.means}.`).join("\n")}`,
    ...(d.personalNote ? [d.personalNote] : []),
    `What these tests measure\n${d.measures.map((m) => `- ${m.name}: ${m.text} ${m.link}`).join("\n")}`,
    d.closing,
    d.signOff.join("\n"),
    d.source,
  ].join("\n\n");
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
