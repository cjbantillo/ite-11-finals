"use client";
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { AppHeader, MathText, Review, TopicBars, useDialog } from "@/components/ui";
import { api, errMsg, toast } from "@/lib/client";
import { TOPICS, TOPIC_NUMBERS, fmtDate, fmtDuration, pct } from "@/lib/topics";
import { EXAMS } from "@/lib/exams";
import type { ExamResult, ExamStatus, Me, Question, StartedExam } from "@/lib/types";

type Exam = { id: number; questions: Question[]; answers: Record<string, number>; flags: number[]; deadline: number };
type Shown = { data: ExamResult; title: string };

const LS = (id: number) => "ite11.exam." + id;
/** Set when the student leaves the page mid-exam, so a reload can't undo the auto-submit. */
const LEFT = (id: number) => "ite11.left." + id;
type SubmitReason = "manual" | "time" | "left";
const SUBMIT_TITLE: Record<SubmitReason, string> = {
  manual: "Submitted. Here's how you did.",
  time: "Time's up. Your exam was submitted.",
  left: "You left the exam page, so your exam was submitted.",
};

/** Points needed to pass, e.g. 60% of 200 = 120. */
const passPts = (passPercent: number, total: number) => Math.ceil((passPercent * total) / 100);
const isPass = (score: number, total: number, passPercent: number) => total > 0 && score >= passPts(passPercent, total);

function PassTag({ score, total, passPercent }: { score: number; total: number; passPercent: number }) {
  return isPass(score, total, passPercent) ? <span className="pass-tag">passed</span> : <span className="fail-tag">not passed</span>;
}

function clock(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
}

export default function ExamApp({ me, examId, initialStatus }: { me: Me; examId: string; initialStatus: ExamStatus | null }) {
  const isAdmin = me.role === "admin";
  const [status, setStatus] = useState<ExamStatus | null>(initialStatus);
  const [view, setView] = useState<"loading" | "dash" | "exam" | "result">(initialStatus ? "dash" : "loading");
  const [exam, setExamState] = useState<Exam | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [saveState, setSaveState] = useState("");
  const [secsLeft, setSecsLeft] = useState(0);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [dialog, ask] = useDialog();

  // Async work (autosave, timer, submit) reads these refs so it always sees the latest values.
  const examRef = useRef<Exam | null>(null);
  const dirty = useRef(false), saving = useRef(false), submitting = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setExam = (e: Exam | null) => { examRef.current = e; setExamState(e); };
  const persistLocal = (e: Exam) => {
    try { localStorage.setItem(LS(e.id), JSON.stringify({ answers: e.answers, flags: e.flags })); } catch { /* storage blocked */ }
  };
  const showView = (v: typeof view) => { setView(v); window.scrollTo(0, 0); };

  /* ------------------------------------------------------------ dashboard */
  const loadDash = useCallback(async () => {
    const s = await api<ExamStatus>("exam_status", { p_exam: examId });
    setStatus(s);
    setView("dash");
    window.scrollTo(0, 0);
  }, [examId]);

  useEffect(() => {
    if (!initialStatus) loadDash().catch((e) => toast(errMsg(e), true));
  }, [initialStatus, loadDash]);

  async function startOrResume() {
    if (!status) return;
    if (!status.in_progress) {
      const ok = await ask({
        title: "Start " + status.title + "?",
        body: [
          "You'll have " + status.time_limit_minutes + " minutes for " + status.question_count + " questions.",
          status.lock_tab
            ? "Stay on this page until you submit. If you switch tabs, open another app or window, or leave this page, your exam is submitted right away."
            : "The timer keeps running even if you close this page. Your answers save as you go.",
        ],
        ok: "Start now", cancel: "Not yet",
      });
      if (!ok) return;
    }
    try { beginExam(await api<StartedExam>("start_exam", { p_exam: examId })); }
    catch (e) { toast(errMsg(e), true); loadDash().catch(() => {}); }
  }

  /* ------------------------------------------------------------ taking the exam */
  function beginExam(data: StartedExam) {
    let local: { answers?: Record<string, number>; flags?: number[] } = {};
    try { local = JSON.parse(localStorage.getItem(LS(data.attempt_id)) || "{}") || {}; } catch { /* ignore */ }
    const server = data.answers || {};
    const e: Exam = {
      id: data.attempt_id,
      questions: data.questions,
      answers: { ...server, ...(local.answers || {}) },
      flags: local.flags || [],
      deadline: Date.now() + data.seconds_left * 1000,
    };
    dirty.current = Object.keys(local.answers || {}).some((k) => server[k] !== local.answers![k]);
    submitting.current = false;
    setSubmitBusy(false);
    setExam(e);
    setSecsLeft(data.seconds_left);
    showView("exam");
    setSaveState(dirty.current ? "" : "Saved ✓");
    if (dirty.current) scheduleSave(200);
    // Left the page last time (closed or reloaded it before the submit got through): submit now.
    let left = false;
    try { left = localStorage.getItem(LEFT(e.id)) === "1"; } catch { /* storage blocked */ }
    if (left && status?.lock_tab) submit("left");
  }

  function choose(qid: number, ci: number) {
    const cur = examRef.current;
    if (!cur || submitting.current) return;
    const e = { ...cur, answers: { ...cur.answers, [qid]: ci } };
    setExam(e);
    persistLocal(e);
    dirty.current = true;
    setSaveState("");
    scheduleSave(1200);
  }

  function toggleFlag(qid: number) {
    const cur = examRef.current;
    if (!cur) return;
    const e = { ...cur, flags: cur.flags.includes(qid) ? cur.flags.filter((f) => f !== qid) : [...cur.flags, qid] };
    setExam(e);
    persistLocal(e);
  }

  function scheduleSave(ms: number) {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, ms);
  }

  async function save() {
    const ex = examRef.current;
    if (!ex || !dirty.current || saving.current || submitting.current) return;
    saving.current = true; dirty.current = false;
    setSaveState("Saving…");
    try {
      const r = await api<{ seconds_left: number }>("save_answers", { p_attempt: ex.id, p_answers: examRef.current!.answers });
      if (examRef.current && examRef.current.id === ex.id) {
        examRef.current.deadline = Date.now() + r.seconds_left * 1000; // re-sync the clock with the server
      }
      setSaveState(dirty.current ? "" : "Saved ✓");
    } catch (e) {
      if (submitting.current || examRef.current?.id !== ex.id) return;
      dirty.current = true;
      if (/time is up|already submitted/i.test(errMsg(e))) submit("time");
      else { setSaveState("Offline · retrying"); scheduleSave(5000); }
    } finally {
      saving.current = false;
    }
  }

  async function confirmSubmit() {
    const e = examRef.current;
    if (!e) return;
    const unanswered = e.questions.filter((q) => e.answers[q.id] == null).length;
    const flagged = e.flags.length;
    const lines: string[] = [];
    if (unanswered) lines.push(unanswered + " question" + (unanswered > 1 ? "s are" : " is") + " unanswered and will count as wrong.");
    if (flagged) lines.push("You flagged " + flagged + " question" + (flagged > 1 ? "s" : "") + " to check again.");
    lines.push("Once you submit you can't change your answers.");
    if (await ask({ title: "Submit your answers?", body: lines, ok: "Submit", cancel: "Keep working" })) submit("manual");
  }

  async function submit(reason: SubmitReason) {
    const ex = examRef.current;
    if (submitting.current || !ex) return;
    submitting.current = true;
    setSubmitBusy(true);
    clearTimeout(saveTimer.current);
    setSaveState("Submitting…");
    try {
      const result = await api<ExamResult>("submit_exam", { p_attempt: ex.id, p_answers: ex.answers, p_left: reason === "left" });
      try { localStorage.removeItem(LS(ex.id)); localStorage.removeItem(LEFT(ex.id)); } catch { /* ignore */ }
      dirty.current = false;
      setExam(null);
      showResult(result, SUBMIT_TITLE[reason]);
    } catch (e) {
      submitting.current = false;
      setSubmitBusy(false);
      setSaveState("");
      const retry = await ask({
        title: "Couldn't submit",
        body: [errMsg(e), "Your answers are still saved on this device. Check your connection and try again."],
        ok: "Try again", cancel: false,
      });
      if (retry) submit(reason);
    }
  }

  // Countdown. The server's deadline is the real one; this only shows it and submits at zero.
  useEffect(() => {
    if (view !== "exam") return;
    const tick = () => {
      const e = examRef.current;
      if (!e) return;
      const s = Math.max(0, Math.round((e.deadline - Date.now()) / 1000));
      setSecsLeft(s);
      if (s <= 0 && !submitting.current) submit("time");
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Warn before leaving with unsaved answers; save when the tab is hidden.
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (examRef.current && !submitting.current && (dirty.current || saving.current)) { e.preventDefault(); e.returnValue = ""; }
    };
    const vis = () => { if (document.visibilityState === "hidden" && examRef.current && dirty.current) save(); };
    window.addEventListener("beforeunload", before);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("beforeunload", before); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Anti-cheating: leaving the page during the exam submits it. "blur" catches Alt+Tab and clicking
  // another window; "visibilitychange" catches switching or opening tabs, minimizing, and phone app switches;
  // "pagehide" catches closing or reloading. The LEFT flag makes it stick even if the page is closed
  // before the submit reaches the server (beginExam submits on the next visit).
  const lockTab = !!status?.lock_tab;
  useEffect(() => {
    if (view !== "exam" || !lockTab) return;
    const leave = () => {
      const e = examRef.current;
      if (!e || submitting.current || !e.questions.length) return;
      try { localStorage.setItem(LEFT(e.id), "1"); } catch { /* storage blocked */ }
      submit("left");
    };
    const vis = () => { if (document.visibilityState === "hidden") leave(); };
    window.addEventListener("blur", leave);
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("blur", leave);
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, lockTab]);

  /* ------------------------------------------------------------ results */
  function showResult(data: ExamResult, title: string) {
    setShown({ data, title });
    showView("result");
  }

  async function openReview(id: number) {
    try { showResult(await api<ExamResult>("review_attempt", { p_attempt: id }), "Attempt review"); }
    catch (e) { toast(errMsg(e), true); }
  }

  function backToDash() {
    submitting.current = false;
    setSubmitBusy(false);
    loadDash().catch((e) => toast(errMsg(e), true));
  }

  /* ------------------------------------------------------------ render */
  const taking = view === "exam" && exam;
  const firstName = (me.full_name || me.username).split(" ")[0];

  return (
    <div className="app-shell">
      <AppHeader label={status?.title || "Mock Exam"} name={me.full_name || me.username} hidden={!!taking}>
        {isAdmin && <Link className="btn ghost sm" id="admin-link" href="/admin">Admin</Link>}
      </AppHeader>

      {taking && (
        <div className="exam-bar" id="exam-bar">
          <span className="title">{status?.title || "ITE 11 Mock Exam"} <span>· {status?.subtitle}</span></span>
          <span className="progress-txt" id="progress-txt">
            {exam.questions.filter((q) => exam.answers[q.id] != null).length} / {exam.questions.length} answered
          </span>
          <span className="save-state" id="save-state" aria-live="polite">{saveState}</span>
          <span className={"timer" + (secsLeft <= 60 ? " danger" : secsLeft <= 300 ? " warn" : "")} id="timer" role="timer" aria-label="Time left">
            {clock(secsLeft)}
          </span>
          {lockTab && <span className="lock-note" title="Switching tabs or apps submits your exam">Stay on this page</span>}
          <button className="btn sm" id="submit-top" type="button" onClick={confirmSubmit} disabled={submitBusy}>Submit</button>
        </div>
      )}

      <main>
        {!taking && (
          <nav className="exam-tabs page-tabs" aria-label="Exams">
            {EXAMS.map((x) => (
              <Link key={x.id} href={x.href} className={"exam-tab" + (x.id === examId ? " on" : "")} aria-current={x.id === examId ? "page" : undefined}>{x.short}</Link>
            ))}
          </nav>
        )}
        {view === "loading" && <p className="muted" id="loading" style={{ padding: "40px 0" }}>Loading…</p>}
        {view === "dash" && status && <Dashboard status={status} isAdmin={isAdmin} firstName={firstName} onStart={startOrResume} onReview={openReview} />}
        {taking && !exam.questions.length && (
          <section style={{ padding: "40px 0" }}>
            <h2>No questions loaded</h2>
            <p className="muted">The exam has no questions yet, so there is nothing to answer. Don&apos;t submit. Your instructor needs to load the questions first.</p>
            <button className="btn" type="button" onClick={backToDash}>Back</button>
          </section>
        )}
        {taking && !!exam.questions.length && <ExamView exam={exam} onChoose={choose} onFlag={toggleFlag} onSubmit={confirmSubmit} submitBusy={submitBusy} />}
        {view === "result" && shown && <Result shown={shown} onBack={backToDash} passPercent={status?.pass_percent ?? 60} />}
      </main>
      {dialog}
    </div>
  );
}

/* ================================================================ dashboard */
function Dashboard({ status, isAdmin, firstName, onStart, onReview }: {
  status: ExamStatus; isAdmin: boolean; firstName: string; onStart: () => void; onReview: (id: number) => void;
}) {
  const best = status.attempts.reduce<ExamStatus["attempts"][number] | null>((b, a) => (a.score != null && (b == null || a.score > b.score) ? a : b), null);
  let label = status.attempts.length ? "Start a new attempt →" : "Start the exam →", disabled = false;
  if (!status.question_count) { label = "No questions loaded yet"; disabled = true; }
  else if (status.in_progress) label = "Resume my attempt →";
  else if (!status.exam_open) { label = "Exam is closed"; disabled = true; }
  else if (status.attempts_left <= 0) { label = "No attempts left"; disabled = true; }

  return (
    <section id="view-dash">
      <div className="dash-hero">
        <div>
          <p className="eyebrow">ITE 11 · Final term</p>
          <h1 id="hello">Hi, {firstName}.</h1>
          <p><b>{status.title}</b> · {status.subtitle}. Every question comes from the lecture and practice slides.</p>
        </div>
        <div id="start-wrap">
          <button className="btn lg" type="button" disabled={disabled} onClick={onStart}>{label}</button>
          {!status.question_count && <p className="muted">Your instructor still needs to load the exam questions.</p>}
          {!!status.question_count && !status.exam_open && !status.in_progress && <p className="muted">Your instructor will open it.</p>}
        </div>
      </div>

      <div className="facts">
        <div className="fact"><b id="f-q">{status.total_points}</b><span>points · {status.question_count} questions</span></div>
        <div className="fact"><b id="f-time">{status.time_limit_minutes}</b><span>minutes, one sitting</span></div>
        <div className="fact"><b id="f-left">{isAdmin ? "∞" : status.attempts_left}</b><span>{isAdmin ? "attempts (admin test mode)" : "of " + status.max_attempts + " attempts left"}</span></div>
        <div className="fact"><b id="f-best">{best ? best.score + "/" + best.total : "—"}</b><span>your best score · pass {passPts(status.pass_percent, status.total_points)}</span></div>
      </div>

      <div className="cover">
        {TOPIC_NUMBERS.filter((t) => status.topic_counts?.[t]).map((t) => (
          <Link key={t} className={"t" + t} href={"/topics/" + t}>
            <b>Topic {t}</b><span>{TOPICS[t].name}</span><small>{status.topic_counts[t]} questions · review →</small>
          </Link>
        ))}
      </div>

      <div className="rules">
        <h3>Before you start</h3>
        <ul>
          <li>Have paper and a pencil ready. Work each problem out, then pick the answer that matches yours.</li>
          {status.lock_tab ? (
            <li className="rule-warn"><b>Stay on the exam page.</b> If you switch to another tab, open a new tab or window, Alt+Tab to another app, minimize, or reload or close the page, your exam is <b>submitted immediately</b> with the answers you have so far.</li>
          ) : (
            <li>The timer starts when you press <b>Start</b> and keeps running if you close the page. Come back and press <b>Resume</b>.</li>
          )}
          <li>Your answers save automatically. When time runs out, the exam is submitted for you.</li>
          <li>Use <b>Flag</b> to mark a question you want to come back to. Unanswered questions count as wrong.</li>
          <li>Each question is worth {status.question_count ? Math.round(status.total_points / status.question_count) : 0} points. You pass with <b>{status.pass_percent}%</b>: at least <b>{passPts(status.pass_percent, status.total_points)} of {status.total_points}</b> points.</li>
        </ul>
      </div>

      <h2 className="section-h">Your attempts</h2>
      <div className="attempts" id="attempts">
        {!status.attempts.length && <p className="muted">No attempts yet. Your scores and answer reviews will show up here.</p>}
        {status.attempts.map((a, idx) => (
          <div key={a.id} className="attempt">
            <div>
              <div className="big">{a.score}<small> / {a.total} · {pct(a.score, a.total)}%</small></div>
              <div className="when">
                Attempt {status.attempts.length - idx} · {fmtDate(a.submitted_at)} · {fmtDuration(a.started_at, a.submitted_at)}
                <PassTag score={a.score} total={a.total} passPercent={status.pass_percent} />
                {a.late && <span className="late-tag">auto-submitted</span>}
                {a.left_page && <span className="late-tag">left the page</span>}
              </div>
            </div>
            <TopicBars scores={a.topic_scores} />
            <button className="btn ghost" type="button" onClick={() => onReview(a.id)}>Review answers</button>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ================================================================ exam */
function ExamView({ exam, onChoose, onFlag, onSubmit, submitBusy }: {
  exam: Exam; onChoose: (qid: number, ci: number) => void; onFlag: (qid: number) => void; onSubmit: () => void; submitBusy: boolean;
}) {
  const groups: { topic: number; items: { q: Question; n: number }[] }[] = [];
  exam.questions.forEach((q, i) => {
    const last = groups[groups.length - 1];
    if (!last || last.topic !== q.topic) groups.push({ topic: q.topic, items: [] });
    groups[groups.length - 1].items.push({ q, n: i + 1 });
  });
  const answered = exam.questions.filter((q) => exam.answers[q.id] != null).length;
  const left = exam.questions.length - answered;

  return (
    <section id="view-exam">
      <div className="exam-layout">
        <div id="questions">
          {groups.map((g) => (
            <Fragment key={g.topic}>
              <h2 className={"q-topic t" + g.topic}><span className="chip">Topic {g.topic}</span>{TOPICS[g.topic].name}</h2>
              {g.items.map(({ q, n }) => {
                const flagged = exam.flags.includes(q.id);
                return (
                  <article key={q.id} className={"q-card t" + q.topic} id={"q-" + n}>
                    <div className="q-head">
                      <span className="qnum">{n}</span>
                      <span className="muted">Question {n} of {exam.questions.length}{q.points ? " · " + q.points + " pts" : ""}</span>
                      <button className="flag-btn" type="button" aria-pressed={flagged} onClick={() => onFlag(q.id)}>⚑ Flag</button>
                    </div>
                    <MathText as="p" className="q-prompt" text={q.prompt} />
                    <div className="choices" role="radiogroup" aria-label={"Question " + n + " choices"}>
                      {q.choices.map((c, ci) => (
                        <button key={ci} className="choice" type="button" role="radio" aria-checked={exam.answers[q.id] === ci} onClick={() => onChoose(q.id, ci)}>
                          <span className="letter">{"ABCD"[ci] || ci + 1}</span>
                          <MathText className="ctext" text={c} />
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </Fragment>
          ))}
        </div>
        <aside className="qnav" id="qnav" aria-label="Question navigator">
          <h4>Questions</h4>
          {groups.map((g) => (
            <div key={g.topic} className={"qnav-group t" + g.topic}>
              <div className="lbl">Topic {g.topic} · {TOPICS[g.topic].short}</div>
              <div className="qnav-grid">
                {g.items.map(({ q, n }) => (
                  <a key={q.id} href={"#q-" + n} className={(exam.answers[q.id] != null ? "done" : "") + (exam.flags.includes(q.id) ? " flag" : "")}>{n}</a>
                ))}
              </div>
            </div>
          ))}
          <div className="qnav-legend">
            <span><i style={{ background: "var(--ink-2)" }} />answered</span>
            <span><i style={{ background: "#f59e0b", borderRadius: "50%" }} />flagged</span>
          </div>
        </aside>
      </div>
      <div className="exam-end">
        <p className="muted" id="end-note">
          {left ? left + " question" + (left > 1 ? "s" : "") + " still unanswered." : "All questions answered. Check your flagged ones, then submit."}
        </p>
        <button className="btn lg" id="submit-bottom" type="button" onClick={onSubmit} disabled={submitBusy}>Submit my answers</button>
      </div>
    </section>
  );
}

/* ================================================================ result */
function Result({ shown, onBack, passPercent }: { shown: Shown; onBack: () => void; passPercent: number }) {
  const r = shown.data;
  const p = pct(r.score, r.total);
  const pass = r.pass_percent ?? passPercent;
  const passed = isPass(r.score, r.total, pass);
  const ts = r.topic_scores || {};
  const weakest = TOPIC_NUMBERS.filter((t) => ts[t]).sort((a, b) => pct(ts[a].score, ts[a].total) - pct(ts[b].score, ts[b].total))[0];
  const sub = (r.left_page ? "This attempt was submitted automatically because you left the exam page. " : r.late ? "This attempt was submitted automatically when the time ran out. " : "") +
    (weakest && pct(ts[weakest].score, ts[weakest].total) < 100
      ? "Your lowest topic was Topic " + weakest + " (" + TOPICS[weakest].name + "). Start your review there."
      : "A perfect score in every topic.");
  const ring = { "--p": p, "--ring": passed ? "#15803d" : p >= pass - 15 ? "#b45309" : "#b42318" } as CSSProperties;

  return (
    <section id="view-result">
      <div className="result-hero">
        <div className="ring" id="ring" style={ring}><div><div><b id="r-pct">{p}%</b><span id="r-score">{r.score} / {r.total}</span></div></div></div>
        <div>
          <h1 id="r-title">{shown.title}</h1>
          <p id="r-verdict" className={"verdict " + (passed ? "pass" : "fail")}>
            {passed ? "PASSED" : "NOT YET PASSED"} · {r.score} of {r.total} points · passing is {passPts(pass, r.total)} ({pass}%)
          </p>
          <p id="r-sub">{sub}</p>
          <div id="r-bars"><TopicBars scores={r.topic_scores} /></div>
          <div className="result-actions">
            <button className="btn" id="back-dash" type="button" onClick={onBack}>← Back to my attempts</button>
          </div>
        </div>
      </div>
      <h2 className="section-h">Answer review</h2>
      <div id="review"><Review data={r} /></div>
    </section>
  );
}
