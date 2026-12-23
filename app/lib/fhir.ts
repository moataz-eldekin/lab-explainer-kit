/**
 * The current report as a FHIR R4 Bundle: one Patient, one DiagnosticReport, and one Observation per
 * result, with the value, the printed range, the status as an interpretation code, and why.
 * No LOINC codes: the app does not guess codes. Add them from your lab interface.
 * Plain code, no Sully call. Nothing is sent anywhere: the file is for your EHR.
 */
import { rangeFit, sideShown } from "./fit";
import { parseRange } from "./labs";
import { current, effective } from "./status";
import type { LabResult, Report } from "./types";

const V3 = "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation";
const ABSENT = "http://terminology.hl7.org/CodeSystem/data-absent-reason";
const INTERP: Record<string, { code: string; display: string }> = {
  high: { code: "H", display: "High" },
  low: { code: "L", display: "Low" },
  normal: { code: "N", display: "Normal" },
  abnormal: { code: "A", display: "Abnormal" },
  critical_high: { code: "HH", display: "Critical high" },
  critical_low: { code: "LL", display: "Critical low" },
  critical: { code: "AA", display: "Critical abnormal" },
};

export function toFhirBundle(rep: Report) {
  const results = current(rep);
  const patientRef = `urn:uuid:${uuid(rep.id, 0)}`;
  const subject = { reference: patientRef, display: rep.patient.name };
  const entry: Array<{ fullUrl: string; resource: Record<string, unknown> }> = [
    { fullUrl: patientRef, resource: { resourceType: "Patient", name: [{ text: rep.patient.name }], birthDate: rep.patient.dob, gender: rep.patient.sex } },
  ];
  const refs: Array<{ reference: string; display: string }> = [];
  results.forEach((r, i) => {
    const url = `urn:uuid:${uuid(rep.id, i + 2)}`;
    refs.push({ reference: url, display: r.test });
    entry.push({ fullUrl: url, resource: observation(r, subject, rep) });
  });
  const reportUrl = `urn:uuid:${uuid(rep.id, 1)}`;
  entry.splice(1, 0, {
    fullUrl: reportUrl,
    resource: {
      resourceType: "DiagnosticReport",
      status: rep.approved ? "final" : "preliminary",
      category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0074", code: "LAB", display: "Laboratory" }] }],
      code: { text: rep.title },
      subject,
      effectiveDateTime: rep.analysis?.collected ?? undefined,
      issued: (rep.approved?.at ?? rep.analysis?.at ?? rep.updatedAt) || undefined,
      result: refs,
      conclusion: rep.approved ? `Statuses reviewed and letter approved by ${rep.approved.by}.` : "Not approved yet: statuses are plain code's and may change.",
    },
  });
  return { resourceType: "Bundle", type: "collection", timestamp: new Date().toISOString(), entry };
}

function observation(r: LabResult, subject: { reference: string; display: string }, rep: Report) {
  const st = effective(r);
  const words = `${r.value ?? ""} ${r.statusWords ?? ""} ${r.comment ?? ""} ${r.why}`;
  const status =
    /cancel|not performed/i.test(words) && st === "not_ready"
      ? "cancelled"
      : /pending|in progress|to follow/i.test(words) && st === "not_ready"
        ? "registered"
        : // Until a person approves the statuses, every result is preliminary.
          !rep.approved || /prelim/i.test(words)
          ? "preliminary"
          : /correct|amend/i.test(words)
            ? "corrected"
            : "final";
  const res: Record<string, unknown> = {
    resourceType: "Observation",
    status,
    category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "laboratory" }] }],
    code: { text: r.test },
    subject,
    effectiveDateTime: r.collected ?? rep.analysis?.collected ?? undefined,
  };
  if (st === "not_ready" || r.parsed.kind === "none") {
    const code = /pending|in progress|to follow/i.test(words) ? "temp-unknown" : /cancel|not performed/i.test(words) ? "not-performed" : st === "not_ready" ? "error" : "unknown";
    res.dataAbsentReason = { coding: [{ system: ABSENT, code }], text: r.value ?? undefined };
  } else if (r.parsed.kind === "number") {
    res.valueQuantity = { value: r.parsed.value, comparator: r.parsed.op === "=" ? undefined : r.parsed.op, unit: r.unit ?? undefined };
  } else {
    res.valueString = r.value;
  }
  if (r.range) {
    const p = parseRange(r.range, { sex: rep.patient.sex, age: rep.patient.age });
    const q = (v: number | null) => (v === null ? undefined : { value: v, unit: r.rangeUnit ?? r.unit ?? undefined });
    res.referenceRange = [{ ...(p.kind === "interval" ? { low: q(p.low), high: q(p.high) } : {}), text: r.range }];
  }
  const interp = interpretation(r, st);
  // The code and its display follow HL7 ("N", "Normal"). The text is the app's own word: "In range" means only inside the
  // range printed on this report.
  // The text never claims a side the numbers do not show: a status a person set with no printed range says so.
  const fit = rangeFit(r, { sex: rep.patient.sex, age: rep.patient.age });
  const byPerson = r.override ? `set by ${r.override.by}` : "";
  const text = !interp
    ? ""
    : fit === "none" && r.override
      ? `${interp.code === "N" ? "In range" : interp.display} (${byPerson}; no range is printed on this report)`
      : interp.code === "N"
        ? fit === "inside"
          ? "In range (inside the range printed on this report)"
          : `In range (${byPerson || "set by plain code"})`
        : // High, Low or Abnormal set by a person when the numbers do not show it: say so, never a side of the range.
          r.override && (st === "high" || st === "low" || st === "abnormal") && !sideShown(r, st)
          ? `${interp.display} (${byPerson}; the numbers do not show it)`
          : interp.display;
  if (interp) res.interpretation = [{ coding: [{ system: V3, ...interp }], text }];
  res.note = [
    { text: r.why },
    ...(r.override ? [{ text: `Status changed by ${r.override.by}: ${r.override.reason}` }] : []),
    ...(r.flag ? [{ text: `Lab flag as printed: ${r.flag}` }] : []),
    { text: `Page ${r.page}${r.quote ? `: "${r.quote}"` : ""}` },
  ];
  return res;
}

function interpretation(r: LabResult, st: string) {
  if (st === "critical") {
    const f = (r.flag ?? "").toUpperCase();
    if (r.compared === "above" || /HH|H/.test(f)) return INTERP.critical_high;
    if (r.compared === "below" || /LL|L/.test(f)) return INTERP.critical_low;
    return INTERP.critical;
  }
  return INTERP[st];
}

/** A stable UUID per report and entry, so an export made twice gives the same ids. */
function uuid(id: string, n: number): string {
  return `${id.slice(0, 24)}${((parseInt(id.slice(24), 16) + n) % 2 ** 48).toString(16).padStart(12, "0")}`;
}
