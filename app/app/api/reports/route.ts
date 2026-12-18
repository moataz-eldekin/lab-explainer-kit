import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { isDemoMode, MAX_UPLOAD_BYTES } from "@/lib/config";
import { errorResponse } from "@/lib/http";
import { ingestFiles, markPages, splitText } from "@/lib/pages";
import { isSet, loadSample } from "@/lib/samples";
import { getProvider, saveReport } from "@/lib/store";
import type { Page, Report } from "@/lib/types";

export const maxDuration = 300;

const day = (v: unknown) => {
  const s = String(v ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
};
const sexOf = (v: unknown) => (v === "female" || v === "male" ? v : undefined);
const ageOf = (v: unknown) => {
  const n = Number(String(v ?? "").trim());
  return String(v ?? "").trim() && Number.isInteger(n) && n >= 0 && n <= 120 ? n : undefined;
};

/**
 * POST /api/reports: add one patient's lab report (providers only).
 *   JSON {sample: "<slug>", set?: "charts" | "held-out" | "hard"}     loads a sample from test-data/<set>/
 *   JSON {text, earlierText?, patientName, dob?, sex?, age?, title?}  pasted pages
 *   multipart: file (one or more), earlier (zero or more) + the same fields
 * Pages are read here (text layer or OCR). Nothing is sent to Sully until the provider presses Read the report.
 */
export async function POST(request: Request) {
  const user = await requireApiUser("provider");
  if (user instanceof NextResponse) return user;
  const provider = await getProvider(user.id);
  if (!provider) return errorResponse({ title: "Not allowed", message: "Only providers can add lab reports." }, 403);

  let fields: Record<string, unknown> = {};
  let pages: Page[];
  let images = new Map<number, Buffer>();
  let sourceName = "";
  let sample: string | undefined;
  const type = request.headers.get("content-type") ?? "";

  try {
    if (type.includes("multipart/form-data")) {
      const form = await request.formData();
      fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
      const pick = (k: string) => form.getAll(k).filter((f): f is File => typeof f !== "string" && f.size > 0);
      const files = pick("file");
      const earlier = pick("earlier");
      if (!files.length) return errorResponse({ title: "No file", message: "Choose the lab report file first." });
      if ([...files, ...earlier].reduce((n, f) => n + f.size, 0) > MAX_UPLOAD_BYTES)
        return errorResponse({ title: "File too large", message: `Uploads can be at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` });
      const all = [...files.map((f) => ({ f, role: "current" as const })), ...earlier.map((f) => ({ f, role: "earlier" as const }))];
      const read = await ingestFiles(await Promise.all(all.map(async ({ f, role }) => ({ buf: Buffer.from(await f.arrayBuffer()), role }))));
      pages = read.pages;
      images = read.images;
      sourceName = [files.map((f) => f.name).join(", "), earlier.length ? `earlier: ${earlier.map((f) => f.name).join(", ")}` : ""].filter(Boolean).join("; ").slice(0, 200);
    } else {
      fields = ((await request.json().catch(() => null)) as Record<string, unknown>) ?? {};
      if (typeof fields.sample === "string") {
        const set = isSet(fields.set) ? fields.set : "charts";
        const loaded = await loadSample(fields.sample, set);
        if (!loaded) return errorResponse({ title: "Not found", message: "That sample report does not exist." }, 404);
        const s = loaded.sample;
        fields = { patientName: s.patient.name, dob: s.patient.dob, sex: s.patient.sex, age: s.patient.age, title: s.title };
        pages = loaded.pages;
        images = loaded.images;
        sample = set === "charts" ? s.slug : `${set}/${s.slug}`;
        sourceName = `Sample report: ${s.title}`;
      } else {
        const text = String(fields.text ?? "")
          .replace(/\r\n/g, "\n")
          .trim();
        const earlier = String(fields.earlierText ?? "")
          .replace(/\r\n/g, "\n")
          .trim();
        if (text.length < 40) return errorResponse({ title: "Check the form", message: "Paste the lab report (at least a few lines), or upload a file." });
        if (text.length + earlier.length > 400_000) return errorResponse({ title: "Too long", message: "Paste at most 400,000 characters, or upload the file." });
        const parts = [...splitText(text).map((t) => ({ t, role: "current" as const })), ...(earlier ? splitText(earlier).map((t) => ({ t, role: "earlier" as const })) : [])];
        pages = markPages(parts.map((p, i) => ({ n: i + 1, text: p.t, role: p.role, source: "text" as const, status: "ok" as const })));
        sourceName = `Pasted text, ${pages.length} page${pages.length === 1 ? "" : "s"}`;
      }
    }
  } catch (err) {
    return errorResponse({ title: "Could not read the file", message: err instanceof Error ? err.message : String(err) });
  }

  const name = String(fields.patientName ?? "")
    .trim()
    .slice(0, 120);
  if (!name) return errorResponse({ title: "Check the form", message: "Add the patient's name. Pages naming anyone else are left out." });
  if (!pages.some((p) => p.role === "current")) return errorResponse({ title: "Check the form", message: "Add the current lab report, not only an earlier one." });
  const now = new Date().toISOString();
  const report: Report = {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    demo: isDemoMode(),
    provider: { id: provider.id, name: provider.name, credentials: provider.credentials, specialty: provider.specialty },
    patient: { name, dob: day(fields.dob), sex: sexOf(fields.sex), age: ageOf(fields.age) },
    title:
      String(fields.title ?? "")
        .trim()
        .slice(0, 120) || "Lab report",
    pages,
    sample,
    sourceName,
    read: { status: "idle" },
    letterStep: { status: "idle" },
    calls: [],
  };
  await saveReport(report, images);
  return NextResponse.json({ id: report.id }, { status: 201 });
}
