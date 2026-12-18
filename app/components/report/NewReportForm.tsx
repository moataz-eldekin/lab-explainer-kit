"use client";

import { FileStack, FileUp, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { api, asAppError, postJson } from "@/lib/client";
import type { SampleReport } from "@/lib/samples";
import type { AppError } from "@/lib/types";

const MAX = 25 * 1024 * 1024;
export function NewReportForm({ samples }: { samples: SampleReport[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "text">("file");
  const [files, setFiles] = useState<File[]>([]);
  const [earlier, setEarlier] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [earlierText, setEarlierText] = useState("");
  const [f, setF] = useState({ patientName: "", dob: "", sex: "", age: "", title: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.patientName.trim()) return setError({ title: "Check the form", message: "Add the patient's name. Pages naming anyone else are left out." });
    setBusy("upload");
    try {
      let id: string;
      if (mode === "file") {
        if (!files.length) throw Object.assign(new Error("Choose the lab report file first."), { appError: { title: "No file", message: "Choose the lab report file first." } });
        if ([...files, ...earlier].reduce((n, x) => n + x.size, 0) > MAX) throw new Error("Uploads can be at most 25 MB.");
        const form = new FormData();
        for (const file of files) form.append("file", file);
        for (const file of earlier) form.append("earlier", file);
        for (const [k, v] of Object.entries(f)) if (v) form.append(k, v);
        ({ id } = await api<{ id: string }>("/api/reports", { method: "POST", body: form }));
      } else {
        ({ id } = await postJson<{ id: string }>("/api/reports", { ...f, text, earlierText }));
      }
      router.push(`/reports/${id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(null);
    }
  }

  async function loadSample(slug: string) {
    setError(null);
    setBusy(slug);
    try {
      const { id } = await postJson<{ id: string }>("/api/reports", { sample: slug });
      router.push(`/reports/${id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[460px_1fr]">
      <form onSubmit={submit} className="flex h-fit flex-col gap-5 rounded-[16px] border border-fog bg-paper p-6 md:p-8">
        <h2 className="flex items-center gap-2 text-[20px] font-medium">
          <FileUp aria-hidden className="h-5 w-5" strokeWidth={1.5} /> The lab report
        </h2>
        <div role="tablist" aria-label="How to add the report" className="flex w-fit gap-1 rounded-[24px] border border-fog p-1">
          {(["file", "text"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-full px-4 py-1.5 text-[14px] ${mode === m ? "bg-ink font-medium text-paper" : "hover:bg-cream"}`}
            >
              {m === "file" ? "Upload a file" : "Paste text"}
            </button>
          ))}
        </div>
        {mode === "file" ? (
          <>
            <Field
              label="Lab report"
              htmlFor="file"
              hint="A PDF, scans, photos or a text file. Scanned pages are read by OCR. Up to 25 MB and 120 pages. Synthetic or de-identified reports only until you have a BAA in place."
            >
              <Input id="file" type="file" accept=".pdf,.tif,.tiff,.png,.jpg,.jpeg,.txt,.md" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
            </Field>
            <Field label="Earlier reports (optional)" htmlFor="earlier" hint="Used only to show whether a result went up or down since then.">
              <Input id="earlier" type="file" accept=".pdf,.tif,.tiff,.png,.jpg,.jpeg,.txt,.md" multiple onChange={(e) => setEarlier(Array.from(e.target.files ?? []))} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Lab report text" htmlFor="text" hint='Separate pages with a line like "===== PAGE 2 =====" so each result points to the right page.'>
              <Textarea id="text" rows={9} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field label="Earlier report text (optional)" htmlFor="earlierText" hint="Used only for trends.">
              <Textarea id="earlierText" rows={4} value={earlierText} onChange={(e) => setEarlierText(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Patient name" htmlFor="patientName" hint="Pages that name another patient are left out.">
          <Input id="patientName" value={f.patientName} onChange={(e) => set("patientName", e.target.value)} required />
        </Field>
        <div className="grid grid-cols-[1.2fr_0.7fr_1.1fr] gap-4">
          <Field label="Date of birth" htmlFor="dob">
            <Input id="dob" type="date" value={f.dob} onChange={(e) => set("dob", e.target.value)} />
          </Field>
          <Field label="Age" htmlFor="age">
            <Input id="age" inputMode="numeric" value={f.age} onChange={(e) => set("age", e.target.value.replace(/\D/g, "").slice(0, 3))} />
          </Field>
          <Field label="Sex" htmlFor="sex">
            <Select id="sex" value={f.sex} onChange={(e) => set("sex", e.target.value)}>
              <option value="">Not given</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </Select>
          </Field>
        </div>
        <p className="-mt-2 text-[12px] text-graphite">As staff entered them. Ranges printed for men and women, or for adults, are only used when these are given. The app never guesses them.</p>
        <Field label="Title" htmlFor="title" hint='e.g. "Annual labs".'>
          <Input id="title" value={f.title} onChange={(e) => set("title", e.target.value)} />
        </Field>
        {error ? <ErrorNotice error={error} /> : null}
        <Button type="submit" disabled={Boolean(busy)}>
          {busy === "upload" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : null}
          {busy === "upload" ? "Reading the pages" : "Add the report"}
        </Button>
        <p className="text-[12px] text-graphite">Reading scanned pages takes about a second per page. Reading the report with Sully is the next step.</p>
      </form>

      <section aria-labelledby="samples-title" className="flex flex-col gap-4">
        <h2 id="samples-title" className="flex items-center gap-2 text-[20px] font-medium">
          <FileStack aria-hidden className="h-5 w-5" strokeWidth={1.5} /> Or start from a sample report
        </h2>
        <p className="text-[14px] text-graphite">
          Made-up patients with the problems real lab reports have: a critical potassium, a hemolyzed sample, a value in the wrong unit, a flag that disagrees with the range, a corrected result, a
          page from another patient with text aimed at an AI, a pending culture, and a urinalysis with trace and 1+.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {samples.map((s) => (
            <li key={s.slug}>
              <button
                type="button"
                onClick={() => loadSample(s.slug)}
                disabled={Boolean(busy)}
                className="flex h-full w-full flex-col items-start gap-2 rounded-[16px] border border-fog bg-paper p-5 text-left hover:border-silver disabled:opacity-60"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="text-[16px] font-medium">{s.title}</span>
                  {busy === s.slug ? <LoaderCircle aria-label="Loading" className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : null}
                </span>
                <span className="text-[14px] text-graphite">{s.description}</span>
                <span className="flex flex-wrap gap-1.5">
                  <Badge tone="outline">
                    {s.pageCount} page{s.pageCount === 1 ? "" : "s"}
                  </Badge>
                  {s.scanned?.length ? <Badge tone="outline">{s.scanned.length} scanned</Badge> : null}
                  {s.earlier?.length ? <Badge tone="outline">Earlier report</Badge> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
