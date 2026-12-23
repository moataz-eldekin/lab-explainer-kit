/**
 * The whole pipeline for one patient's lab report:
 *   1. pages were read at upload (PDF text layer, or OCR for scans); blank and repeated pages are marked
 *   2. Sully Text to JSON reads the pages in chunks: page headers and every result row, each with the
 *      exact words of the row. Each chunk is cached.
 *   3. plain code checks every row against its page and gives each result one status (lib/results.ts)
 *   4. Sully M1 writes one line per result for the care team, and, unless a result is Critical and
 *      nobody has recorded the call to the patient, one line per group for the patient's letter.
 *      Plain-code checks; one rewrite if a check fails; a line that still fails is replaced by plain code's line
 *   5. a person checks each result, changes a status with a reason, edits the letter, and approves
 *
 * Nothing is sent to the patient. Never runs twice at once, and never retries a billable request.
 */
import { isDemoMode, PARALLEL_CHUNKS } from "./config";
import { toAppError } from "./errors";
import { chunkPages, extractChunk, LAB_SCHEMA, reportKey, type Chunk } from "./extract";
import {
  callM1,
  chatRequest,
  chooseLetter,
  chooseTeam,
  fallbackTeam,
  finalLetterChecks,
  groupsOf,
  keyOf,
  letterIssues,
  letterMessage,
  letterSystem,
  linesFrom,
  rewriteMessage,
  teamIssues,
  teamMessage,
  teamSystem,
} from "./letter";
import { summarize } from "./checks";
import { buildResults } from "./results";
import { demoResults } from "./samples";
import { approvalBlockers, called, criticalKeys, current, effective, factsKey, inRangeRefusal, letterBlocked, letterRunning, linesKey, lowerCriticalRefusal, readRunning } from "./status";
import { getReport, updateReport } from "./store";
import { demoCall, SullyError, TEXT_TO_JSON_PATH, type ChatMessage } from "./sully";
import type { ApiCall, Issue, LabResult, Letter, Line, Report, ResultStatus } from "./types";

const STALE_MS = 10 * 60_000;

export type RunHooks = {
  /** Called before each billable call. Return false to stop (for example a daily cap). */
  allowCall?: () => Promise<boolean>;
};

function allower(demo: boolean, hooks: RunHooks) {
  const state = { limited: false };
  const allow = async () => {
    if (demo) return false;
    if (!hooks.allowCall) return true;
    const ok = await hooks.allowCall();
    if (!ok) state.limited = true;
    return ok;
  };
  return { allow, state };
}

/** Marks a step as started. Returns false if one is already running, or (for the letter) if it may not start now. */
export async function claim(id: string, step: "read" | "letterStep"): Promise<boolean> {
  return (await claimStep(id, step)).ok;
}

/**
 * Marks a step as started, with every check made under the store's lock, so nothing changes between the check and the
 * write. The callback may run more than once, so it starts from a clean answer each time.
 */
export async function claimStep(id: string, step: "read" | "letterStep"): Promise<{ ok: boolean; refused?: string }> {
  let claimed = false;
  let refused: string | undefined;
  await updateReport(id, (r) => {
    claimed = false;
    refused = undefined;
    const s = r[step];
    const running = s.status === "running" && s.startedAt && Date.now() - new Date(s.startedAt).getTime() < STALE_MS;
    if (running) {
      refused = step === "read" ? "This report is already being read." : "The letter is already being written.";
      return;
    }
    if (step === "letterStep" && r.read.status !== "done") {
      refused = r.read.status === "running" ? "The report is being read. Draft the letter when the read is done." : "Read the report first.";
      return;
    }
    if (step === "letterStep" && letterBlocked(r)) {
      refused = "A critical result needs a recorded call that covers it. Call the patient, then record the call. Then the letter can be drafted.";
      return;
    }
    r[step] = {
      ...s,
      status: "running",
      startedAt: new Date().toISOString(),
      finishedAt: undefined,
      error: undefined,
      progress: step === "read" ? "Reading the pages" : "Writing the letter",
    } as never;
    claimed = true;
  });
  return { ok: claimed, refused };
}

const STATUSES: ResultStatus[] = ["normal", "high", "low", "abnormal", "critical", "not_ready", "look"];

export async function runRead(id: string, hooks: RunHooks = {}): Promise<Report | undefined> {
  const start = await getReport(id);
  if (!start) return undefined;
  const demo = isDemoMode();
  const recorded = await demoResults(start.sample);
  const calls: ApiCall[] = [];
  const { allow, state } = allower(demo, hooks);

  try {
    // Read the pages, chunk by chunk. Cached chunks cost nothing.
    const chunks = chunkPages(start.pages);
    const cache: Record<string, unknown> = { ...(start.analysis?.chunks ?? {}) };
    const todo = chunks.filter((c) => cache[c.key] === undefined);
    let doneCount = chunks.length - todo.length;
    const progress = async () => updateReport(id, (c) => void (c.read.progress = `Reading the pages: ${doneCount} of ${chunks.length} part${chunks.length === 1 ? "" : "s"} done`));
    if (todo.length) await progress();

    const readOne = async (chunk: Chunk) => {
      const body = { text: chunk.text, schema: LAB_SCHEMA };
      const rec = recorded?.chunks[chunk.key] ?? recorded?.chunks[chunk.pages.join(",")];
      if (await allow()) {
        try {
          const r = await extractChunk(chunk);
          cache[chunk.key] = r.raw;
          calls.push(r.call);
        } catch (err) {
          if (err instanceof SullyError) calls.push(err.call);
          throw err;
        }
      } else if (rec !== undefined) {
        cache[chunk.key] = rec;
        calls.push(recordedCall(chunk.label, body, rec, TEXT_TO_JSON_PATH, demo));
      } else if (state.limited) {
        throw limitError();
      } else {
        // An unread report looks like a report with no results, so stop here.
        throw new Error("Demo mode only replays the sample reports, so these pages were not read. Add your Sully keys in .env.local to read your own reports.");
      }
      doneCount++;
      await progress();
    };
    let failure: unknown;
    for (let i = 0; i < todo.length; i += PARALLEL_CHUNKS) {
      const settled = await Promise.allSettled(todo.slice(i, i + PARALLEL_CHUNKS).map(readOne));
      failure = settled.find((r) => r.status === "rejected")?.reason;
      if (failure) break;
    }
    if (todo.length) {
      await updateReport(id, (c) => {
        c.analysis = { ...(c.analysis ?? emptyAnalysis()), chunks: { ...cache } };
        c.calls.push(...calls.splice(0));
      });
    }
    if (failure) throw failure;

    // Plain code: every row against its page, then one status per result.
    await updateReport(id, (c) => void (c.read.progress = "Checking every result"));
    const fresh = (await getReport(id))!;
    const built = buildResults(
      fresh,
      chunks.map((c) => ({ pages: c.pages, raw: cache[c.key] })),
    );
    if (!built.pages.some((p) => p.status === "ok" && p.role === "current"))
      throw new Error("No page of this report could be used. Every page is about another patient or could not be read. Check the patient name and date of birth, then try again.");

    // Keep a person's change only while plain code's answer it was made on still stands.
    const old = new Map((fresh.analysis?.results ?? []).map((r) => [`${r.page}|${r.test}|${r.value}`, r]));
    let changed = !fresh.analysis?.results.length || fresh.analysis.key !== reportKey(chunks);
    for (const r of built.results) {
      const o = old.get(`${r.page}|${r.test}|${r.value}`);
      if (o?.override && o.status === r.status && o.why === r.why) r.override = o.override;
      else if (o?.override) changed = true;
    }
    // A read that changes any status (new code, a changed limit or test list) or the set of results throws the letter
    // away: its lines were written from the old statuses.
    const statusOf = (rs: LabResult[]) =>
      rs
        .filter((r) => r.role === "current")
        .map((r) => `${r.page}|${r.test}|${r.value}|${effective(r)}`)
        .sort()
        .join("\n");
    if (statusOf(fresh.analysis?.results ?? []) !== statusOf(built.results)) changed = true;

    // M1: one line per current result for the care team.
    const now = built.results.filter((r) => r.role === "current");
    let team: { lines: Line[]; issues: Issue[] } = { lines: [], issues: [] };
    let teamSource: unknown;
    let teamKey: string | undefined;
    if (now.length) {
      await updateReport(id, (c) => void (c.read.progress = `Writing the care team lines for ${now.length} result${now.length === 1 ? "" : "s"}`));
      const ask: ChatMessage[] = [
        { role: "system", content: teamSystem() },
        { role: "user", content: teamMessage(now) },
      ];
      teamKey = keyOf(ask);
      const out = await askM1({
        ask,
        label: "Write the care team lines",
        replay: recorded?.lines?.[teamKey],
        allow,
        state,
        demo,
        calls,
        issuesOf: (raw) =>
          teamIssues(
            now,
            linesFrom(
              raw,
              "results",
              now.map((r) => r.id),
            ),
          ),
      });
      teamSource = out.raw;
      team = chooseTeam(
        now,
        linesFrom(
          out.raw,
          "results",
          now.map((r) => r.id),
        ),
      );
    }

    const counts = Object.fromEntries(STATUSES.map((s) => [s, now.filter((r) => r.status === s).length])) as Record<ResultStatus, number>;
    const saved = await updateReport(id, (c) => {
      // Overrides again, from the report as it is now, at save time: a change made while this read ran is kept, not lost.
      const atSave = new Map((c.analysis?.results ?? []).map((r) => [`${r.page}|${r.test}|${r.value}`, r]));
      const redo: LabResult[] = [];
      for (const r of built.results) {
        const o = atSave.get(`${r.page}|${r.test}|${r.value}`);
        const keep = o?.override && o.status === r.status && o.why === r.why ? o.override : undefined;
        if (JSON.stringify(keep) !== JSON.stringify(r.override)) {
          if (keep) r.override = keep;
          else delete r.override;
          redo.push(r);
        }
        if (o?.override && !keep) changed = true;
      }
      if (statusOf(c.analysis?.results ?? []) !== statusOf(built.results)) changed = true;
      c.pages = built.pages;
      c.analysis = {
        results: built.results,
        flags: built.flags,
        collected: built.collected,
        team: team.lines,
        teamChecks: summarize(team.issues, "team"),
        teamIssues: team.issues,
        teamSource,
        teamKey,
        chunks: pruneCache(cache, chunks),
        key: reportKey(chunks),
        unused: built.unused,
        at: new Date().toISOString(),
      };
      // Any new read clears the ticks on the lines the app did not use, and so the approval.
      if (c.linesRead) {
        c.linesRead = undefined;
        c.approved = undefined;
      }
      if (changed) {
        c.approved = undefined;
        c.letter = undefined;
      }
      c.read = {
        status: "done",
        startedAt: c.read.startedAt,
        finishedAt: new Date().toISOString(),
        result: { results: now.length, counts, usable: built.pages.filter((p) => p.status === "ok").length, excluded: built.pages.filter((p) => p.status !== "ok").length },
      };
      c.calls.push(...calls.splice(0));
      // A result whose override changed since the care team lines were asked for gets plain code's line, from the new status.
      for (const r of redo) refreshLines(c, r);
    });

    // The letter, unless a Critical result needs a call first.
    if (!letterBlocked(saved) && !saved.letter && (await claim(id, "letterStep"))) return await runLetter(id, hooks);
    return saved;
  } catch (err) {
    return await updateReport(id, (c) => {
      c.read = { ...c.read, status: "error", finishedAt: new Date().toISOString(), progress: undefined, error: toAppError(err) };
      c.calls.push(...calls.splice(0));
      if (err instanceof SullyError && !c.calls.some((x) => x.id === err.call.id)) c.calls.push(err.call);
    });
  }
}

/** M1 writes the patient's letter lines. Refused while a result is Critical and no call is recorded. */
export async function runLetter(id: string, hooks: RunHooks = {}): Promise<Report | undefined> {
  const start = await getReport(id);
  if (!start?.analysis) return start;
  const demo = isDemoMode();
  const recorded = await demoResults(start.sample);
  const calls: ApiCall[] = [];
  const { allow, state } = allower(demo, hooks);
  try {
    if (letterBlocked(start)) throw new Error("A critical result needs a recorded call that covers it. Call the patient, then record the call. Then the letter can be drafted.");
    // The facts the letter is written from. If they change while it is drafted, the draft is thrown away.
    const facts = factsKey(start);
    const now = current(start);
    if (!now.length) throw new Error("This report has no results to explain.");
    const groups = groupsOf(now);
    const dates = [start.analysis.collected];
    // Only results a recorded call covers may be said to have been called about.
    const calledIds = calledIdsOf(start);
    const ask: ChatMessage[] = [
      { role: "system", content: letterSystem() },
      { role: "user", content: letterMessage(groups, calledIds) },
    ];
    const key = keyOf(ask);
    const ids = groups.map((g) => g.group);
    const out = await askM1({
      ask,
      label: "Write the letter lines",
      replay: recorded?.lines?.[key],
      allow,
      state,
      demo,
      calls,
      issuesOf: (raw) => letterIssues(groups, linesFrom(raw, "groups", ids), dates, calledIds),
    });
    const chosen = chooseLetter(groups, linesFrom(out.raw, "groups", ids), dates, calledIds);
    const final = finalLetterChecks(chosen.lines, groups, dates, calledIds);
    const letter: Letter = {
      lines: chosen.lines,
      checks: final.checks,
      issues: chosen.issues,
      dropped: chosen.dropped,
      attempts: out.attempts,
      grade: final.grade,
      source: out.raw,
      key,
      facts,
      at: new Date().toISOString(),
    };
    return await updateReport(id, (c) => {
      if (factsKey(c) !== facts || letterBlocked(c)) {
        c.letter = undefined;
        c.approved = undefined;
        c.letterStep = {
          ...c.letterStep,
          status: "error",
          finishedAt: new Date().toISOString(),
          progress: undefined,
          error: { title: "Draft it again", message: "A status changed while the letter was drafted, so the draft was thrown away. Draft the letter again." },
        };
        c.calls.push(...calls.splice(0));
        return;
      }
      c.letter = letter;
      c.approved = undefined;
      c.letterStep = { status: "done", startedAt: c.letterStep.startedAt, finishedAt: new Date().toISOString(), result: { lines: letter.lines.length } };
      c.calls.push(...calls.splice(0));
    });
  } catch (err) {
    return await updateReport(id, (c) => {
      c.letterStep = { ...c.letterStep, status: "error", finishedAt: new Date().toISOString(), progress: undefined, error: toAppError(err) };
      c.calls.push(...calls.splice(0));
      if (err instanceof SullyError && !c.calls.some((x) => x.id === err.call.id)) c.calls.push(err.call);
    });
  }
}

/** One M1 request, and one rewrite if a check fails. In demo mode (or past the cap) a recorded answer is replayed. */
async function askM1(o: {
  ask: ChatMessage[];
  label: string;
  replay: unknown;
  allow: () => Promise<boolean>;
  state: { limited: boolean };
  demo: boolean;
  calls: ApiCall[];
  issuesOf: (raw: unknown) => Issue[];
}): Promise<{ raw: unknown; attempts: number }> {
  if (await o.allow()) {
    const first = await callM1(o.ask, o.label);
    o.calls.push(first.call);
    const issues = o.issuesOf(first.raw);
    if (issues.length && (await o.allow())) {
      const again = await callM1([...o.ask, { role: "assistant", content: JSON.stringify(first.raw) }, { role: "user", content: rewriteMessage(issues) }], `${o.label} (rewrite)`);
      o.calls.push(again.call);
      // Keep the rewrite only for what it fixed: the lines are checked again one by one anyway.
      return { raw: merge(first.raw, again.raw), attempts: 2 };
    }
    return { raw: first.raw, attempts: 1 };
  }
  if (o.replay !== undefined) {
    o.calls.push(recordedCall(o.label, chatRequest(o.ask), { choices: [{ message: { content: JSON.stringify(o.replay) } }] }, undefined, o.demo));
    return { raw: o.replay, attempts: 1 };
  }
  if (o.state.limited) throw limitError();
  // Demo mode with nothing recorded: plain code's lines stand in.
  return { raw: {}, attempts: 0 };
}

/** The rewrite's lines where it gave one, the first answer's lines otherwise. */
function merge(a: unknown, b: unknown): unknown {
  const out: Record<string, unknown> = { ...(a as object) };
  for (const field of ["groups", "results"]) {
    const first = (a as Record<string, unknown[]>)?.[field];
    const second = (b as Record<string, unknown[]>)?.[field];
    if (!Array.isArray(second)) continue;
    const idOf = (x: unknown) => String((x as Record<string, unknown>)?.group ?? (x as Record<string, unknown>)?.id ?? "");
    const byId = new Map(second.map((x) => [idOf(x), x]));
    out[field] = Array.isArray(first) ? first.map((x) => byId.get(idOf(x)) ?? x) : second;
  }
  return out;
}

// ---------- A person's changes ----------

/** Records that a person called the patient about the Critical results. */
/**
 * Records a call. "shown" is the Critical results' keys the person saw on the screen: when the Critical results are not
 * those now (one was raised in another tab), nothing is recorded and the answer says so.
 */
export async function recordCall(id: string, by: string, note: string, shown?: string[]): Promise<{ report: Report; refused?: string }> {
  let refused: string | undefined;
  const report = await updateReport(id, (c) => {
    refused = undefined;
    if (readRunning(c)) {
      refused = "The report is being read. Record the call when the read is done.";
      return;
    }
    const now = criticalKeys(c);
    if (shown && [...shown].sort().join("\n") !== now.join("\n")) {
      refused = "The critical results changed since this page was loaded. Look at them again, then record the call.";
      return;
    }
    // The call covers the results that are Critical now, and every result an earlier call covered.
    const covers = [...new Set([...(c.call?.covers ?? []), ...now])];
    if (c.call) c.earlierCalls = [...(c.earlierCalls ?? []), c.call];
    c.call = { by, at: new Date().toISOString(), note: note.trim().slice(0, 2000), covers };
    c.approved = undefined;
    if (c.letter) c.letter.facts = factsKey(c);
  });
  return { report, refused };
}

/**
 * Changes one result's status, with a reason. The lines about it switch to plain code's wording. Every check runs under
 * the store's lock before anything is written: when one refuses, nothing changes (no status, no audit entry) and the
 * answer says why. The callback may run more than once, so it starts from a clean answer each time.
 */
export async function setOverride(id: string, rid: string, change: { status: ResultStatus; reason: string; by: string } | null): Promise<{ report: Report; refused?: string }> {
  let refused: string | undefined;
  const report = await updateReport(id, (c) => {
    refused = undefined;
    const r = c.analysis?.results.find((x) => x.id === rid);
    if (!r || r.role !== "current") {
      refused = "That result does not exist.";
      return;
    }
    // While the report is read, statuses wait: the read would otherwise save over the change.
    if (readRunning(c)) {
      refused = "The report is being read. Change statuses when the read is done.";
      return;
    }
    // While the letter is drafted, statuses stay as they are: the letter is written from them.
    if (letterRunning(c)) {
      refused = "The letter is being drafted. Change statuses when it is done.";
      return;
    }
    if (change) {
      const no = inRangeRefusal(r, change.status) ?? lowerCriticalRefusal(c, r, change.status, change.reason);
      if (no) {
        refused = no;
        return;
      }
    }
    const from = effective(r);
    if (r.status === "critical" || from === "critical" || change?.status === "critical")
      c.audit = [
        ...(c.audit ?? []),
        {
          at: new Date().toISOString(),
          by: change?.by ?? r.override?.by ?? "",
          result: r.id,
          test: r.test,
          value: r.value,
          from,
          to: change ? change.status : "cleared",
          reason: change?.reason ?? "change undone",
          criticalBy: r.criticalBy,
          called: called(c, r),
        },
      ];
    if (change) r.override = { ...change, at: new Date().toISOString() };
    else delete r.override;
    refreshLines(c, r);
    c.approved = undefined;
  });
  return { report, refused };
}

/** The ids of the current results a recorded call covers. */
function calledIdsOf(c: Report): Set<string> {
  return new Set(
    current(c)
      .filter((r) => called(c, r))
      .map((r) => r.id),
  );
}

/** After a status change: the care team line and the letter line for that group are plain code's again. */
function refreshLines(c: Report, r: LabResult) {
  const t = c.analysis!.team.find((l) => l.about === r.id);
  if (t) Object.assign(t, { text: fallbackTeam(r), fallback: true, edited: undefined });
  // Any status change by hand throws the whole letter away, with its approval: no line written from the old facts stays.
  // The letter is drafted again from the new statuses ("Draft the letter").
  c.letter = undefined;
  c.approved = undefined;
}

/** A person rewrites one letter line. It is checked again, and any problem is shown, but a person's words stand. */
export async function editLine(id: string, group: string, text: string, by: string): Promise<{ report: Report; refused?: string }> {
  let refused: string | undefined;
  const report = await updateReport(id, (c) => {
    refused = undefined;
    if (readRunning(c) || letterRunning(c)) {
      refused = readRunning(c) ? "The report is being read. Edit the letter when the read is done." : "The letter is being drafted. Edit it when it is done.";
      return;
    }
    const line = c.letter?.lines.find((l) => l.about === group);
    if (!line) {
      refused = c.letter ? "That part of the letter does not exist." : "Draft the letter first.";
      return;
    }
    line.text = text.replace(/\s+/g, " ").trim().slice(0, 1200);
    line.edited = { by, at: new Date().toISOString() };
    recheck(c);
    c.approved = undefined;
  });
  return { report, refused };
}

function recheck(c: Report) {
  if (!c.letter || !c.analysis) return;
  const groups = groupsOf(current(c));
  const final = finalLetterChecks(c.letter.lines, groups, [c.analysis.collected], calledIdsOf(c));
  c.letter.checks = final.checks;
  c.letter.grade = final.grade;
}

export async function setPersonalNote(id: string, note: string): Promise<Report> {
  return updateReport(id, (c) => {
    c.personalNote = note.trim().slice(0, 2000) || undefined;
    c.approved = undefined;
  });
}

/** Approves the letter and the statuses. Refused while anything is open. */
/** A person ticks (or unticks) "I read these lines" for one page's lines the app did not use. */
export async function markLinesRead(id: string, by: string, page: number, read: boolean, seen: string): Promise<Report | { error: string }> {
  const r = await getReport(id);
  if (!r) return { error: "Report not found." };
  if (r.read.status !== "done" || !r.analysis?.unused) return { error: "Read the report first." };
  const p = r.analysis.unused.find((x) => x.page === page);
  if (!p || !p.lines.length) return { error: `Page ${page} has no lines the app did not use.` };
  const key = linesKey(p);
  // A tick counts only for the lines the person saw: if the report was read again since, they read the new lines first.
  if (read && seen !== key) return { error: `The lines on page ${page} changed since this screen loaded. Reload the page and read them again.` };
  let refused = "";
  const out = await updateReport(id, (c) => {
    refused = "";
    // A read saves over every tick, so a tick made while it runs would be lost.
    if (readRunning(c)) {
      refused = "The report is being read. Tick the pages when the read is done.";
      return;
    }
    const now = c.analysis?.unused?.find((x) => x.page === page);
    if (!now || linesKey(now) !== key) {
      refused = `The lines on page ${page} changed since this screen loaded. Reload the page and read them again.`;
      return;
    }
    const all = { ...(c.linesRead ?? {}) };
    if (read) all[String(page)] = { by, at: new Date().toISOString(), key };
    else {
      delete all[String(page)];
      c.approved = undefined;
    }
    c.linesRead = Object.keys(all).length ? all : undefined;
  });
  return refused ? { error: refused } : out;
}

export async function approve(id: string, by: string): Promise<Report | { error: string }> {
  const r = await getReport(id);
  if (!r) return { error: "Report not found." };
  // The check runs inside the same store update as the approval, so a change made meanwhile is seen.
  const refused = { error: "" };
  const out = await updateReport(id, (c) => {
    refused.error = "";
    // A read or a letter in progress would save over the approval.
    if (readRunning(c) || letterRunning(c)) {
      refused.error = readRunning(c) ? "The report is being read. Approve it when the read is done." : "The letter is being drafted. Approve it when it is done.";
      return;
    }
    const blockers = approvalBlockers(c);
    if (blockers.length) {
      refused.error = blockers.join(" ");
      return;
    }
    c.approved = { by, at: new Date().toISOString() };
  });
  return refused.error ? refused : out;
}

function emptyAnalysis(): NonNullable<Report["analysis"]> {
  return { results: [], flags: [], collected: null, team: [], teamChecks: [], teamIssues: [], chunks: {}, key: "", at: "" };
}

function recordedCall(label: string, body: unknown, response: unknown, path: string | undefined, demo: boolean): ApiCall {
  const call = demoCall(`${label}${demo ? "" : " (recorded)"}`, body, response, path);
  call.note = demo ? "Demo mode: this request was not sent. The response is a recorded live run." : "Today's live limit is used up, so this is a recorded live run. The request was not sent.";
  return call;
}
function limitError() {
  return new Error("Today's live limit for this demo is used up. Try a sample report, which replays a recorded run, or come back tomorrow.");
}
function pruneCache(cache: Record<string, unknown>, chunks: Chunk[]): Record<string, unknown> {
  return Object.fromEntries(chunks.filter((c) => cache[c.key] !== undefined).map((c) => [c.key, cache[c.key]]));
}
