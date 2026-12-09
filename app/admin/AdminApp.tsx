"use client";
import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppHeader, MathText, Review, TopicBars, useDialog } from "@/components/ui";
import { api, errMsg, newPassword, toast } from "@/lib/client";
import { fmtDate, pct } from "@/lib/topics";
import { ID_PATTERN } from "@/lib/routes";
import { examHref } from "@/lib/exams";
import type { ExamResult, HistoryRow, Me, Overview, StudentRow, TopicScores } from "@/lib/types";

type SortKey = "username" | "full_name" | "status" | "attempts" | "best" | "last_submitted";
const COLS: [SortKey, string, string?][] = [
  ["username", "ID number"], ["full_name", "Name"], ["status", "Status"],
  ["attempts", "Tries", "num"], ["best", "Best", "num"], ["last_submitted", "Last submitted"],
];

const statusOf = (s: StudentRow) => (s.in_progress ? "live" : s.attempts > 0 ? "done" : "none");
const bestTry = (s: StudentRow) => s.history.filter((h) => h.score != null).sort((a, b) => b.score! - a.score!)[0];
const Pw = ({ text }: { text: string }) => <p className="pw-show">{text}</p>;

export default function AdminApp({ me, initial, initialExam }: { me: Me; initial: Overview | null; initialExam: string }) {
  const [data, setData] = useState<Overview | null>(initial);
  const [examId, setExamId] = useState(initialExam);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: number }>({ key: "username", dir: 1 });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [setMsg, setSetMsg] = useState<{ text: string; ok?: boolean }>({ text: "" });
  const [addMsg, setAddMsg] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [dialog, ask] = useDialog();

  const load = useCallback(async (id?: string) => {
    setData(await api<Overview>("admin_overview", { p_exam: id ?? examId }));
  }, [examId]);
  useEffect(() => { if (!initial) load().catch((e) => toast(errMsg(e), true)); }, [initial, load]);

  function switchExam(id: string) {
    if (id === examId) return;
    setExamId(id);
    setOpen(new Set());
    setSetMsg({ text: "" });
    history.replaceState(null, "", id === "final" ? "/admin" : "/admin?e=" + encodeURIComponent(id));
    load(id).catch((e) => toast(errMsg(e), true));
  }
  useEffect(() => { setShareUrl(location.origin + "/login"); }, []);

  const total = data?.total_points || data?.question_count || 0;
  const passPercent = data?.settings.pass_percent ?? 60;
  const passPts = Math.ceil((passPercent * total) / 100);
  const passed = (s: StudentRow) => s.best != null && s.best >= passPts;
  const students = useMemo(() => (data ? data.students.filter((s) => s.role === "student") : []), [data]);
  const took = students.filter((s) => s.attempts > 0);

  // Topic averages from each student's best attempt.
  const topicAvg = useMemo(() => {
    const sums: TopicScores = {};
    took.forEach((s) => {
      const b = bestTry(s);
      if (!b?.topic_scores) return;
      Object.entries(b.topic_scores).forEach(([t, v]) => {
        sums[t] = sums[t] || { score: 0, total: 0 };
        sums[t].score += v.score; sums[t].total += v.total;
      });
    });
    return sums;
  }, [took]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const val = (s: StudentRow, k: SortKey) => (k === "status" ? statusOf(s) : s[k]);
    return data.students.filter((s) => {
      if (q && !(s.username + " " + s.full_name).toLowerCase().includes(q)) return false;
      if (filter === "locked") return s.locked;
      if (filter !== "all") return statusOf(s) === filter;
      return true;
    }).sort((a, b) => {
      const va = val(a, sort.key), vb = val(b, sort.key);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    });
  }, [data, search, filter, sort]);

  /* ------------------------------------------------------------ actions */
  async function saveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSetMsg({ text: "" });
    try {
      await api("admin_update_settings", {
        p_exam: examId, p_lock_tab: f.get("lock") === "on",
        p_open: f.get("open") === "on", p_minutes: +String(f.get("minutes")),
        p_max_attempts: +String(f.get("max")), p_show_review: f.get("review") === "on",
        p_pass_percent: +String(f.get("pass")),
      });
      setSetMsg({ text: "Saved.", ok: true });
      load();
    } catch (err) { setSetMsg({ text: errMsg(err) }); }
  }

  async function addStudent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const u = String(f.get("user") || "").trim().toLowerCase(), n = String(f.get("name") || "").trim();
    setAddMsg("");
    if (!ID_PATTERN.test(u)) return setAddMsg("Enter the student's ID number, for example 261-00000.");
    const pw = newPassword(); // students sign in with their ID only; this password is never used
    try {
      await api("admin_create_account", { p_username: u, p_full_name: n, p_password: pw });
      form.reset();
      toast("Added " + u.toUpperCase() + ". They can sign in with that ID now.");
      load();
    } catch (err) { setAddMsg(errMsg(err)); }
  }

  async function rename(s: StudentRow, input: HTMLInputElement) {
    const v = input.value.trim();
    if (v === s.full_name) return;
    try {
      await api("admin_rename", { p_username: s.username, p_full_name: v });
      s.full_name = v;
      toast("Saved name for " + s.username);
    } catch (e) { toast(errMsg(e), true); input.value = s.full_name; }
  }

  async function resetPassword(s: StudentRow) {
    const pw = newPassword();
    const ok = await ask({
      title: "Reset password for " + s.username + "?",
      body: [(s.full_name || s.username) + " will be signed out and will have to choose a new password at the next sign-in. Their new starting password will be:", <Pw key="p" text={pw} />],
      ok: "Reset password",
    });
    if (!ok) return;
    try {
      await api("admin_reset_password", { p_username: s.username, p_new_password: pw });
      try { await navigator.clipboard.writeText(pw); } catch { /* clipboard not allowed */ }
      await ask({ title: "Password reset", body: ["Give this to " + (s.full_name || s.username) + " (it's also copied to your clipboard):", <Pw key="p" text={s.username + "  ·  " + pw} />], ok: "Done", cancel: false });
      load();
    } catch (e) { toast(errMsg(e), true); }
  }

  async function deleteAttempt(s: StudentRow, h: HistoryRow) {
    const ok = await ask({
      title: "Delete this try?",
      body: [
        "Delete " + (s.full_name || s.username) + "'s try" + (h.score != null ? " (score " + h.score + "/" + h.total + ")" : " that's in progress") + ".",
        "The score is removed for good and the student gets that attempt back.",
      ],
      ok: "Delete", cancel: "Keep it",
    });
    if (!ok) return;
    try { await api("admin_delete_attempt", { p_attempt: h.id }); toast("Deleted."); load(); }
    catch (e) { toast(errMsg(e), true); }
  }

  async function review(s: StudentRow, id: number) {
    try {
      const r = await api<ExamResult>("review_attempt", { p_attempt: id });
      ask({
        title: "Attempt review",
        body: (
          <div>
            <p>{(s.full_name || s.username) + " · " + r.score + "/" + r.total + " (" + pct(r.score, r.total) + "%) · " + fmtDate(r.submitted_at) + (r.left_page ? " · submitted because they left the page" : "")}</p>
            <TopicBars scores={r.topic_scores} />
            <Review data={r} studyLinks={false} />
          </div>
        ),
        ok: "Close", cancel: false, wide: true,
      });
    } catch (e) { toast(errMsg(e), true); }
  }

  function exportCsv() {
    if (!data) return;
    const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ["username", "full_name", "attempts", "best_score", "best_percent", "last_score", "last_submitted",
      "best_topic5", "best_topic6", "best_topic7", "best_topic8", "passed", "left_page"];
    const lines = [head.join(",")];
    students.forEach((s) => {
      const b = bestTry(s);
      const t = (n: number) => (b?.topic_scores?.[n] ? b.topic_scores[n].score + "/" + b.topic_scores[n].total : "");
      lines.push([s.username, s.full_name, s.attempts, s.best, s.best == null ? "" : pct(s.best, total), s.last_score,
        s.last_submitted ? new Date(s.last_submitted).toISOString() : "", t(5), t(6), t(7), t(8), s.best == null ? "" : passed(s) ? "yes" : "no", s.left_page ? "yes" : ""].map(esc).join(","));
    });
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ite11-" + examId + "-results-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const toggleOpen = (u: string) => setOpen((o) => { const n = new Set(o); if (n.has(u)) n.delete(u); else n.add(u); return n; });

  /* ------------------------------------------------------------ render */
  const header = (
    <AppHeader label="Mock Exam · Admin" name={me.full_name || me.username}>
      <Link className="btn ghost sm" href={examHref(examId)}>Take this exam (test)</Link>
    </AppHeader>
  );
  if (!data) return <div className="app-shell">{header}<main><p className="muted" style={{ padding: "40px 0" }}>Loading…</p></main></div>;

  const st = data.settings;
  const qstats = data.question_stats.map((q, i) => ({ ...q, n: i + 1 }));
  const anyAnswered = qstats.some((q) => q.answered > 0);
  qstats.sort((a, b) => pct(a.correct, a.answered) - pct(b.correct, b.answered));

  return (
    <div className="app-shell">
      {header}
      <main>
        <div id="app">
          <div className="admin-head">
            <div>
              <p className="eyebrow">Instructor dashboard</p>
              <h1>{st.title}</h1>
              <p className="muted" style={{ margin: "4px 0 0" }}>{st.subtitle} · {data.question_count} questions · {total} points</p>
            </div>
            <div className="toolbar" style={{ margin: 0 }}>
              <button className="btn ghost" id="refresh" type="button" onClick={() => load().then(() => toast("Up to date.")).catch((e) => toast(errMsg(e), true))}>↻ Refresh</button>
              <button className="btn" id="export" type="button" onClick={exportCsv}>Download results (CSV)</button>
            </div>
          </div>

          {data.exams?.length > 1 && (
            <div className="exam-tabs" role="tablist" aria-label="Choose an exam">
              {data.exams.map((x) => (
                <button key={x.id} type="button" role="tab" aria-selected={x.id === examId} className={"exam-tab" + (x.id === examId ? " on" : "")} onClick={() => switchExam(x.id)}>
                  {x.title}<span className={"status-pill " + (x.exam_open ? "open" : "closed")}>{x.exam_open ? "Open" : "Closed"}</span>
                </button>
              ))}
            </div>
          )}
          {!data.question_count && <p className="form-msg">This exam has no questions yet. Run its questions SQL file in Supabase (see the README).</p>}

          <div className="stats">
            <div className="stat"><b>{students.length}</b><span>student accounts</span></div>
            <div className="stat"><b>{took.filter(passed).length}/{took.length}</b><span>passed / submitted (pass = {passPts} of {total})</span></div>
            <div className="stat"><b>{took.length ? pct(took.reduce((a, s) => a + (s.best || 0), 0), took.length * total) + "%" : "—"}</b><span>average best score</span></div>
            <div className="stat"><b>{students.filter((s) => s.in_progress).length}</b><span>taking it right now</span></div>
          </div>

          <div className="admin-grid">
            <aside>
              {/* key: re-mount the form with fresh defaults whenever the saved settings change */}
              <form className="panel" id="settings-form" onSubmit={saveSettings} key={JSON.stringify(st)}>
                <h2>Exam settings <span className={"status-pill " + (st.exam_open ? "open" : "closed")} id="open-pill">{st.exam_open ? "Open" : "Closed"}</span></h2>
                <div className="row"><label htmlFor="set-open">Students can start the exam</label><span className="switch"><input type="checkbox" id="set-open" name="open" defaultChecked={st.exam_open} /><span /></span></div>
                <div className="row"><label htmlFor="set-min">Time limit (minutes)</label><input type="number" id="set-min" name="minutes" min={5} max={600} required defaultValue={st.time_limit_minutes} /></div>
                <div className="row"><label htmlFor="set-max">Attempts per student</label><input type="number" id="set-max" name="max" min={1} max={50} required defaultValue={st.max_attempts} /></div>
                <div className="row"><label htmlFor="set-pass">Passing score (%)</label><input type="number" id="set-pass" name="pass" min={1} max={100} required defaultValue={st.pass_percent ?? 60} /></div>
                <div className="row"><label htmlFor="set-review">Show answers after submitting</label><span className="switch"><input type="checkbox" id="set-review" name="review" defaultChecked={st.show_review} /><span /></span></div>
                <div className="row"><label htmlFor="set-lock">Submit if the student leaves the page (new tab, Alt+Tab)</label><span className="switch"><input type="checkbox" id="set-lock" name="lock" defaultChecked={st.lock_tab ?? true} /><span /></span></div>
                <p className={"form-msg" + (setMsg.ok ? " ok" : "")} id="set-msg">{setMsg.text}</p>
                <button className="btn" type="submit">Save settings</button>
              </form>

              <div className="panel">
                <h2>Class average by topic</h2>
                <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>From each student&apos;s best attempt.</p>
                <div id="topic-avg">{Object.keys(topicAvg).length ? <TopicBars scores={topicAvg} /> : <p className="muted">No submissions yet.</p>}</div>
              </div>

              <form className="panel" id="add-form" onSubmit={addStudent}>
                <h2>Add a student</h2>
                <label className="field"><span>ID number</span><input id="add-user" name="user" placeholder="261-00000" autoCapitalize="none" spellCheck={false} required /></label>
                <label className="field"><span>Full name</span><input id="add-name" name="name" placeholder="Juan Dela Cruz" /></label>
                <p className="form-msg" id="add-msg">{addMsg}</p>
                <button className="btn" type="submit">Create account</button>
              </form>

              <div className="panel">
                <h2>Share with students</h2>
                <p style={{ fontSize: 14.5, marginTop: 0 }}>Students sign in here with their ID number (no password):</p>
                <p className="pw-show" style={{ fontSize: 14 }} id="share-link">{shareUrl}</p>
              </div>
            </aside>

            <section>
              <div className="toolbar">
                <input type="search" id="search" placeholder="Search by name or username…" aria-label="Search students" value={search} onChange={(e) => setSearch(e.target.value)} />
                <select id="filter" aria-label="Filter students" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="all">Everyone</option>
                  <option value="none">Not started</option>
                  <option value="live">Taking it now</option>
                  <option value="done">Submitted</option>
                  <option value="locked">Locked out</option>
                </select>
              </div>
              <div className="table-wrap">
                <table className="data" id="students">
                  <thead>
                    <tr>
                      {COLS.map(([k, label, cls]) => (
                        <th key={k} data-k={k} className={cls} aria-sort={sort.key === k ? (sort.dir > 0 ? "ascending" : "descending") : "none"}
                          onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? -s.dir : 1 }))}>{label}</th>
                      ))}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {!rows.length && <tr><td className="muted" colSpan={7}>Nobody matches.</td></tr>}
                    {rows.map((s) => {
                      const stv = statusOf(s);
                      const isOpen = open.has(s.username) && s.history.length > 0;
                      return (
                        <Fragment key={s.username}>
                          <tr>
                            <td className="uname">{s.username}</td>
                            <td>
                              <div className="name-cell">
                                <input key={s.full_name} defaultValue={s.full_name} aria-label={"Name for " + s.username}
                                  onBlur={(e) => rename(s, e.currentTarget)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") e.currentTarget.blur();
                                    if (e.key === "Escape") { e.currentTarget.value = s.full_name; e.currentTarget.blur(); }
                                  }} />
                              </div>
                            </td>
                            <td>
                              <div className="flags">
                                {s.role === "admin" && <span className="flag">admin</span>}
                                <span className={"flag " + (stv === "live" ? "warn" : stv === "done" ? "good" : "")}>{stv === "live" ? "taking now" : stv === "done" ? "submitted" : "not started"}</span>
                                {s.locked && <span className="flag bad">locked 10 min</span>}
                                {s.left_page && <span className="flag bad" title="At least one try was submitted because they left the exam page">left page</span>}
                              </div>
                            </td>
                            <td className="num">{s.attempts}</td>
                            <td className="num">{s.best == null ? "—" : s.best + "/" + total + " (" + pct(s.best, total) + "%)"}{s.best != null && <span className={passed(s) ? "pass-tag" : "fail-tag"}>{passed(s) ? "pass" : "fail"}</span>}</td>
                            <td>{fmtDate(s.last_submitted)}</td>
                            <td>
                              <div className="actions">
                                <button className="btn ghost sm" type="button" disabled={!s.history.length} onClick={() => toggleOpen(s.username)}>{isOpen ? "Hide tries" : "Tries"}</button>
                                {s.role === "admin" && <button className="btn ghost sm" type="button" onClick={() => resetPassword(s)}>Reset pw</button>}
                              </div>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="sub">
                              <td colSpan={7}>
                                <div className="hist">
                                  {s.history.map((h, i) => (
                                    <div key={h.id} className="hist-row">
                                      <b>{h.score == null ? "in progress" : h.score + "/" + h.total}</b>
                                      <span className="muted">#{i + 1} · {fmtDate(h.submitted_at || h.started_at)}{h.left_page ? " · left the page" : h.late ? " · auto" : ""}</span>
                                      {h.topic_scores ? <TopicBars scores={h.topic_scores} /> : <span className="muted">Deadline: in progress</span>}
                                      <div className="actions">
                                        {h.submitted_at && <button className="btn ghost sm" type="button" onClick={() => review(s, h.id)}>Review</button>}
                                        <button className="btn ghost sm danger" type="button" title="Delete this try so the student gets the attempt back" onClick={() => deleteAttempt(s, h)}>Delete</button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="panel" style={{ marginTop: 22 }}>
                <h2>Questions by % correct</h2>
                <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>Every submitted attempt counts. The hardest questions are at the top: go over these in class.</p>
                <div id="qstats">
                  {!anyAnswered ? <p className="muted">No submissions yet.</p> : qstats.map((q) => (
                    <div key={q.id} className={"qstat t" + q.topic}>
                      <span className="qnum">{q.n}</span>
                      <MathText as="p" className="q-prompt" text={q.prompt} />
                      <div className="tbar" style={{ gridTemplateColumns: "1fr 44px" }}>
                        <span className="tbar-track"><span className="tbar-fill" style={{ width: pct(q.correct, q.answered) + "%" }} /></span>
                        <span className="tbar-v">{pct(q.correct, q.answered)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
      {dialog}
    </div>
  );
}
