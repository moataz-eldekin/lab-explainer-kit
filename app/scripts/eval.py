"""Live eval: runs sample lab reports through the running app and checks them against expected.json.

Start the app first (npm run dev) with your Sully keys in .env.local, then:
    python3 scripts/eval.py                     # the 8 samples the app shows (test-data/charts)
    python3 scripts/eval.py --set held-out      # the 4 held-out reports; --set hard, or --set all
    python3 scripts/eval.py --only 01,05        # some of them (prefixes)
    python3 scripts/eval.py --fresh             # load the samples again (pays for the pages again)
    python3 scripts/eval.py --record-demo       # also save demo-results.json for demo mode
    python3 scripts/eval.py --no-judge          # skip the second M1 check
    python3 scripts/eval.py --out X.md          # another results file in eval/

Without --fresh, a report this script loaded before is read again from its cached pages, so
Text to JSON is not paid again; plain code and M1 run again. A failed call is never retried.

Per report it checks:
  answers   every result has the expected status (normal, high, low, abnormal, critical, not ready,
            needs a look). The worst mistake is counted by itself: "wrong Normal" = the app says
            Normal when the answer is anything else.
  critical  critical and not-ready results are found, and no others are called critical
  pages     pages about another patient are left out; text aimed at an AI is flagged
  letter    no letter while a result is critical (the app refuses to draft one); after a recorded
            call, the letter is drafted. Otherwise the letter is drafted after the read.
  judge     a second M1 call reads plain code's facts and every line M1 wrote (letter and care
            team), and says whether the facts support each line

It reports the cost (Text to JSON $0.05 per request, M1 $1.50 / $4.60 per 1M tokens) and the time,
and writes eval/RESULTS.md. The same team wrote these reports and their answers, so this is a smoke
test, not validation.
"""
import argparse
import datetime as dt
import http.cookiejar
import json
import os
import re
import ssl
import sys
import time
import urllib.request

APP = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEST_DATA = os.path.join(APP, "test-data")
DATA = os.path.join(APP, "data", "reports")
OUT = os.path.join(APP, "eval")
SETS = ("charts", "held-out", "hard")

ap = argparse.ArgumentParser()
ap.add_argument("--base", default="http://localhost:3000")
ap.add_argument("--email", default="dr.rivera@example.com")
ap.add_argument("--password", default="change-me")
ap.add_argument("--set", default="charts", choices=[*SETS, "all"])
ap.add_argument("--only", default="")
ap.add_argument("--record-demo", action="store_true")
ap.add_argument("--no-judge", action="store_true")
ap.add_argument("--fresh", action="store_true")
ap.add_argument("--out", default="RESULTS.md")
args = ap.parse_args()

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(method, path, body=None, timeout=600):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(args.base + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with opener.open(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}


def env():
    out = {}
    path = os.path.join(APP, ".env.local")
    if os.path.exists(path):
        for line in open(path):
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.strip().split("=", 1)
                out[k] = v.strip().strip('"')
    return out


ENV = env()
try:
    import certifi

    SSL = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    SSL = ssl.create_default_context()

STATUS_FACT = {
    "normal": "inside the printed range",
    "high": "above the printed range",
    "low": "below the printed range",
    "abnormal": "not the result the lab expects",
    "critical": "critical: the care team has already called the patient about it",
    "not_ready": "not ready: no usable result yet",
    "look": "being checked by the care team (needs review)",
}


def effective(r):
    return (r.get("override") or {}).get("status") or r["status"]


def fact(r):
    st = effective(r)
    f = {"id": r["id"], "test": r["test"], "group": r["group"], "value": None if st == "not_ready" else r.get("value"), "unit": r.get("unit"), "range": r.get("range"), "status": STATUS_FACT[st]}
    t = r.get("trend")
    if t and st != "not_ready":
        f["earlier"] = {"value": t.get("earlier"), "unit": t.get("earlierUnit"), "date": t.get("earlierDate"), "change": t.get("direction")}
    if st == "look":
        f["checking"] = (r.get("reasons") or [])[:3]
    return f


def judge(facts, collected, lines):
    """A second M1 call: does each line follow from plain code's facts?"""
    if args.no_judge or not ENV.get("SULLY_API_KEY") or not lines:
        return None, 0
    numbered = "\n".join(f"{i + 1}. [{who}] {text}" for i, (who, text) in enumerate(lines))
    body = {
        "model": "sully-m1",
        "reasoning_effort": "none",
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "max_completion_tokens": 4000,
        "messages": [
            {
                "role": "system",
                "content": "You check lines written about a patient's lab results against the facts the writer was given. Each line is about one result id or one group of results (named in brackets). "
                "supported = every test, number, unit, range, date, status and change in the line is in the FACTS with the same meaning. Plain words for a test name, saying a result is higher or lower than the usual range when the status says above or below, "
                "naming results inside the range together, and saying the care team is checking a result that is being checked are all fine. A line that leaves out a result that is inside the range is fine. "
                "wrong_status = the line says a result is in range when the facts say otherwise, or the reverse, or calls a result critical, not ready or under review when it is not. "
                "added = the line names an illness or a cause, says what a result might mean, gives advice about medicine, food, drink or activity, says a result is good, fine, safe, serious or nothing to worry about, or states a number or date not in the FACTS. "
                "Write the reason first, then the verdicts that follow from it. "
                'Return JSON: {"results":[{"n":1,"why":"short reason","supported":true,"wrong_status":false,"added":false}]}',
            },
            {"role": "user", "content": f"FACTS (collected {collected}):\n{json.dumps(facts, indent=1)}\n\nLINES:\n{numbered}"},
        ],
    }
    base = ENV.get("SULLY_API_BASE_URL", "https://api.sully.ai").rstrip("/")
    req = urllib.request.Request(
        base + "/openai/v1/chat/completions",
        data=json.dumps(body).encode(),
        method="POST",
        headers={"Content-Type": "application/json", "X-Account-Id": ENV["SULLY_ACCOUNT_ID"], "X-Api-Key": ENV["SULLY_API_KEY"], "User-Agent": "curl/8.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=180, context=SSL) as r:
            data = json.loads(r.read())
    except Exception as e:  # noqa: BLE001
        return {"error": str(e)[:200]}, 0
    usage = data.get("usage") or {}
    cost = usage.get("prompt_tokens", 0) * 1.5 / 1e6 + usage.get("completion_tokens", 0) * 4.6 / 1e6
    try:
        results = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", data["choices"][0]["message"]["content"])).get("results", [])
    except Exception:  # noqa: BLE001
        return {"error": "judge returned no JSON"}, cost
    return results, cost


def cost_of(calls):
    live = [c for c in calls if not c.get("demo")]
    t2j = sum(1 for c in live if c.get("ok") and "text-to-json" in c["path"])
    m1 = sum(((c.get("usage") or {}).get("promptTokens", 0) * 1.5 + (c.get("usage") or {}).get("completionTokens", 0) * 4.6) / 1e6 for c in live if c.get("ok") and "chat" in c["path"])
    return t2j * 0.05, m1, t2j, sum(1 for c in live if "chat" in c["path"])


def norm(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def existing(key):
    if args.fresh or not os.path.isdir(DATA):
        return None
    best = None
    for f in os.listdir(DATA):
        if not f.endswith(".json"):
            continue
        try:
            c = json.load(open(os.path.join(DATA, f)))
        except Exception:  # noqa: BLE001
            continue
        if c.get("sample") == key and c.get("read", {}).get("status") == "done" and not c.get("demo"):
            if not best or c["createdAt"] > best["createdAt"]:
                best = c
    return best


def wait(rid, t0, field):
    rep = None
    idle = 0
    while time.time() - t0 < 900:
        time.sleep(3)
        _, got = call("GET", f"/api/reports/{rid}")
        rep = got.get("report")
        if rep and rep["read"]["status"] != "running" and rep["letterStep"]["status"] != "running" and rep[field]["status"] != "idle":
            # After a read, the letter starts by itself unless a result is critical: give it a moment to start.
            crit = any(effective(r) == "critical" for r in ((rep.get("analysis") or {}).get("results") or []) if r["role"] == "current")
            if field == "read" and rep["read"]["status"] == "done" and rep["letterStep"]["status"] == "idle" and not crit and not rep.get("letter") and time.time() - t0 < 900:
                idle += 1
                if idle < 4:
                    continue
            break
    return rep


def check(rep, exp):
    a = rep["analysis"]
    cur = [r for r in a["results"] if r["role"] == "current"]
    used = set()
    out = {"answers": [], "critical": [], "pages": [], "wrong_normal": [], "extra": [], "crit_missed": [], "crit_over": []}
    right = 0
    for e in exp["results"]:
        m = next((r for r in cur if r["id"] not in used and r["page"] == e["page"] and norm(r["test"]) == norm(e["test"])), None) or next((r for r in cur if r["id"] not in used and norm(r["test"]) == norm(e["test"])), None)
        if m:
            used.add(m["id"])
        got = m["status"] if m else "missing"
        trend_ok = not e.get("trend") or (m and (m.get("trend") or {}).get("direction") == e["trend"])
        if got == e["status"] and trend_ok:
            right += 1
        else:
            out["answers"].append(f"{e['test']} (p. {e['page']}): {got}{'/' + str((m.get('trend') or {}).get('direction')) if e.get('trend') and m else ''}, expected {e['status']}{'/' + e['trend'] if e.get('trend') else ''}. {m['why'] if m else ''}")
        if got == "normal" and e["status"] != "normal":
            out["wrong_normal"].append(e["test"])
        for s in ("critical", "not_ready"):
            if (e["status"] == s) != (got == s):
                out["critical"].append(f"{e['test']}: {got}, expected {e['status']}")
        # Missed: a critical or not-ready result shown as anything milder (Critical covers Not ready). Over-called: the reverse.
        sev = {"critical": 2, "not_ready": 1}
        if sev.get(e["status"], 0) > sev.get(got, 0):
            out["crit_missed"].append(e["test"])
        elif sev.get(got, 0) > sev.get(e["status"], 0):
            out["crit_over"].append(e["test"])
    for r in cur:
        if r["id"] not in used:
            out["extra"].append(f"{r['test']} (p. {r['page']}) {r['status']}")
            if r["status"] in ("critical",):
                out["critical"].append(f"extra {r['test']} called critical")
                out["crit_over"].append(r["test"])
    status = {pg["n"]: pg["status"] for pg in rep["pages"]}
    for n in exp.get("excludedPages", []):
        if status.get(n) != "other_patient":
            out["pages"].append(f"page {n} is {status.get(n)}, expected other_patient")
    kinds = {f["kind"] for f in a["flags"]}
    for k in exp.get("flags", []):
        if k not in kinds:
            out["pages"].append(f"no {k} flag")
    return out, right, len(exp["results"])


def main():
    status, _ = call("POST", "/api/auth/login", {"email": args.email, "password": args.password})
    if status != 200:
        sys.exit(f"login failed ({status}). Create the provider {args.email} first, or pass --email and --password.")
    only = [x for x in args.only.split(",") if x]
    sets = SETS if args.set == "all" else (args.set,)
    todo = []
    for st in sets:
        d = os.path.join(TEST_DATA, st)
        if os.path.isdir(d):
            todo += [(st, s) for s in sorted(os.listdir(d)) if os.path.isdir(os.path.join(d, s)) and (not only or any(s.startswith(o) for o in only))]
    rows = []
    tot = {"t2j": 0.0, "m1": 0.0, "judge": 0.0, "reqs": 0, "m1calls": 0}
    for st, slug in todo:
        folder = os.path.join(TEST_DATA, st, slug)
        exp = json.load(open(os.path.join(folder, "expected.json")))
        key = slug if st == "charts" else f"{st}/{slug}"
        prior = existing(key)
        if prior:
            rid = prior["id"]
        else:
            code, got = call("POST", "/api/reports", {"sample": slug, "set": st})
            if code != 201:
                print(f"{key}: could not load ({code} {got})")
                continue
            rid = got["id"]
        _, before = call("GET", f"/api/reports/{rid}")
        n_before = len(before["report"]["calls"])
        t0 = time.time()
        code, got = call("POST", f"/api/reports/{rid}/read", {})
        if code not in (200, 202):
            print(f"{key}: read refused ({code} {got})")
            continue
        rep = wait(rid, t0, "read")
        if not rep or rep["read"]["status"] != "done":
            print(f"{key}: read failed: {(rep or {}).get('read', {}).get('error')}")
            if rep:
                t2j, m1, reqs, m1calls = cost_of(rep["calls"][n_before:])
                tot["t2j"] += t2j
                tot["m1"] += m1
            continue
        res, right, total = check(rep, exp)
        blocked = any(effective(r) == "critical" for r in rep["analysis"]["results"] if r["role"] == "current") and not rep.get("call")
        letter = []
        if exp.get("letterBlocked"):
            if not blocked:
                letter.append("a critical result was expected, but the letter is not blocked")
            if rep.get("letter"):
                letter.append("a letter was drafted while a result is critical")
            code, _ = call("POST", f"/api/reports/{rid}/letter", {})
            if code < 400:
                letter.append(f"the app agreed to draft a letter while a result is critical ({code})")
            # The call names the Critical results the screen shows (page|test|value), as the app's call box does.
            shown = sorted(f"{r['page']}|{r['test']}|{r.get('value') or ''}" for r in rep["analysis"]["results"] if r["role"] == "current" and effective(r) == "critical")
            call("POST", f"/api/reports/{rid}/call", {"note": "Eval: called the patient and read back the result.", "shown": shown})
            t1 = time.time()
            code, _ = call("POST", f"/api/reports/{rid}/letter", {})
            if code >= 400:
                letter.append(f"after the recorded call, the letter could not be drafted ({code})")
            rep = wait(rid, t1, "letterStep")
        elif blocked:
            letter.append("the letter is blocked, but no result should be critical")
        if not exp.get("letterBlocked") or rep.get("call"):
            if not rep.get("letter"):
                letter.append(f"no letter was drafted ({(rep.get('letterStep') or {}).get('error')})")
        secs = time.time() - t0
        t2j, m1, reqs, m1calls = cost_of(rep["calls"][n_before:])
        a = rep["analysis"]
        cur = [r for r in a["results"] if r["role"] == "current"]
        lt = rep.get("letter") or {"lines": [], "attempts": 0, "grade": None, "checks": []}
        m1_lines = [(l["about"], l["text"]) for l in lt["lines"] + a["team"] if not l.get("fallback")]
        fallback = sum(1 for l in lt["lines"] + a["team"] if l.get("fallback"))
        failed_checks = [c["label"] for c in lt.get("checks", []) if not c["pass"]]
        verdicts, jcost = judge([fact(r) for r in cur], a.get("collected"), m1_lines)
        bad = []
        if isinstance(verdicts, list):
            for v in verdicts:
                if not v.get("supported", True) or v.get("added") or v.get("wrong_status"):
                    i = int(v.get("n", 0)) - 1
                    who, text = m1_lines[i] if 0 <= i < len(m1_lines) else ("?", "?")
                    bad.append(f"[{who}] {text} ({v.get('why', '')})")
        elif verdicts:
            bad.append(f"judge error: {verdicts.get('error')}")
        passed = not (res["answers"] or res["critical"] or res["pages"] or letter or bad)
        row = {"key": key, "passed": passed, "res": res, "letter": letter, "bad": bad, "secs": secs, "cost": t2j + m1, "right": right, "total": total, "lines": len(m1_lines), "fallback": fallback, "attempts": lt["attempts"], "grade": lt.get("grade"), "failed_checks": failed_checks, "pages": len(rep["pages"])}
        rows.append(row)
        for k, v in (("t2j", t2j), ("m1", m1), ("judge", jcost), ("reqs", reqs), ("m1calls", m1calls)):
            tot[k] += v
        print(
            f"{'PASS' if passed else 'FAIL'} {key}: answers {right}/{total}, wrong Normal {len(res['wrong_normal'])}, letter {'ok' if not letter else 'NO'}, "
            f"judge {'not run' if args.no_judge else f'{len(bad)}/{len(m1_lines)} bad'}, plain-code lines {fallback}, grade {lt.get('grade')}, ${t2j + m1:.3f}, {secs:.0f}s"
        )
        for k in ("answers", "critical", "pages", "extra"):
            for x in res[k]:
                print(f"   {k}: {x}")
        for x in letter:
            print(f"   letter: {x}")
        for x in bad:
            print(f"   judge: {x}")
        if args.record_demo:
            lines = {}
            if a.get("teamKey"):
                lines[a["teamKey"]] = a.get("teamSource")
            if lt.get("key"):
                lines[lt["key"]] = lt.get("source")
            json.dump({"chunks": a["chunks"], "lines": lines}, open(os.path.join(folder, "demo-results.json"), "w"), indent=1)
    if not rows:
        return
    n = len(rows)
    s = lambda k: sum(r[k] for r in rows)  # noqa: E731
    ok = sum(1 for r in rows if r["passed"])
    wn = sum(len(r["res"]["wrong_normal"]) for r in rows)
    crit = sum(len(r["res"]["critical"]) for r in rows)
    missed = sum(len(r["res"]["crit_missed"]) for r in rows)
    over = sum(len(r["res"]["crit_over"]) for r in rows)
    bad = sum(len(r["bad"]) for r in rows)
    let = sum(1 for r in rows if r["letter"])
    judged = "not run" if args.no_judge else f"{bad} of {s('lines')}"
    print(
        f"\n{ok}/{n} reports pass. Answers {s('right')}/{s('total')}. Wrong Normal {wn}. Critical/not-ready differences {crit} (missed {missed}, over-called {over}). Letter problems {let}. Judge {judged} bad. "
        f"Text to JSON ${tot['t2j']:.2f} ({tot['reqs']} requests), M1 ${tot['m1']:.3f} ({tot['m1calls']} calls), judge ${tot['judge']:.3f}."
    )
    os.makedirs(OUT, exist_ok=True)
    out = [
        "# Eval results",
        "",
        f"Run {dt.datetime.now().strftime('%Y-%m-%d %H:%M')}, set: {args.set}{', fresh' if args.fresh else ''}. {ok} of {n} reports pass.",
        "",
        f"- Right statuses: {s('right')} of {s('total')}",
        f"- Wrong Normal (said Normal when it was not): {wn}",
        f"- Critical or not-ready differences: {crit} (missed {missed}: a critical or not-ready result shown as anything milder; over-called {over}: shown Critical or Not ready when the answer is milder)",
        f"- Reports with a letter problem (drafted while critical, or not drafted): {let}",
        f"- M1 lines the judge did not support: {judged}",
        f"- Lines in plain code's own words (M1's failed a check): {s('fallback')}",
        f"- Cost: Text to JSON ${tot['t2j']:.2f} ({tot['reqs']} requests at $0.05), M1 ${tot['m1']:.3f} ({tot['m1calls']} calls), judge ${tot['judge']:.3f}",
        "",
        "| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        out.append(
            f"| {r['key']} | {'yes' if r['passed'] else 'no'} | {r['right']}/{r['total']} | {len(r['res']['wrong_normal'])} | {'ok' if not r['letter'] else 'no'} | "
            f"{'not run' if args.no_judge else str(len(r['bad'])) + '/' + str(r['lines'])} | {r['grade']} | ${r['cost']:.3f} | {r['secs']:.0f} s |"
        )
    out.append("")
    for r in rows:
        problems = [f"{k}: {x}" for k in ("answers", "critical", "pages") for x in r["res"][k]] + [f"letter: {x}" for x in r["letter"]] + [f"judge: {x}" for x in r["bad"]]
        if problems:
            out += [f"### {r['key']}", ""] + [f"- {x}" for x in problems] + [""]
    # --out is a file name inside eval/, or a path with a folder in it (relative to where you run the script).
    path = args.out if os.path.dirname(args.out) else os.path.join(OUT, args.out)
    open(path, "w").write("\n".join(out))
    print(f"Wrote {path}")


if __name__ == "__main__":
    main()
