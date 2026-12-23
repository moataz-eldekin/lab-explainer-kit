/** The worklist across patients as CSV. A cell that starts with = + - @ gets a quote mark in front, so a spreadsheet never runs it. */
import { STATUS_WORDS } from "./labels";
import { callFor, current, effective } from "./status";
import type { Report } from "./types";

const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

/** Every result that is not normal, Critical and Needs a look first. */
export function worklistCsv(reports: Report[]): string {
  const order = ["critical", "look", "not_ready", "high", "low", "abnormal"];
  const rows = [["Patient", "Date of birth", "Collected", "Test", "Value", "Unit", "Printed range", "Lab flag", "Status", "Changed by a person", "Why", "Call recorded", "Approved"]];
  const items = reports.flatMap((c) =>
    current(c)
      .filter((r) => effective(r) !== "normal")
      .map((r) => ({ c, r })),
  );
  items.sort((a, b) => order.indexOf(effective(a.r)) - order.indexOf(effective(b.r)) || a.c.patient.name.localeCompare(b.c.patient.name));
  for (const { c, r } of items) {
    // Only from the call that covered this result: a call about another result says nothing about this one.
    const k = effective(r) === "critical" ? callFor(c, r) : undefined;
    rows.push([
      c.patient.name,
      c.patient.dob ?? "",
      r.collected ?? c.analysis?.collected ?? "",
      r.test,
      r.value ?? "",
      r.unit ?? "",
      r.range ?? "",
      r.flag ?? "",
      STATUS_WORDS[effective(r)],
      r.override ? `${r.override.by}: ${r.override.reason}` : "",
      r.why,
      effective(r) !== "critical" ? "" : k ? `${k.by}, ${k.at.slice(0, 10)}` : "No",
      c.approved ? c.approved.by : "No",
    ]);
  }
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
