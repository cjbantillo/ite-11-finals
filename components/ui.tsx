"use client";
import { createElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { renderIn } from "@/lib/guide/math.js";
import { TOPICS, TOPIC_NUMBERS, pct } from "@/lib/topics";
import type { ExamResult, TopicScores } from "@/lib/types";
import { signOut } from "@/app/actions";

/** Text that may contain $math$: set as plain text first (no HTML injection), then render the math. */
export function MathText({ text, as = "span", className }: { text: string | null | undefined; as?: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const n = ref.current;
    if (!n) return;
    n.textContent = text || "";
    if ((text || "").includes("$")) renderIn(n);
  }, [text]);
  return createElement(as, { ref, className });
}

export function TopicBars({ scores, className }: { scores: TopicScores | null | undefined; className?: string }) {
  return (
    <div className={"tbars" + (className ? " " + className : "")}>
      {TOPIC_NUMBERS.map((t) => {
        const ts = scores?.[t] ?? scores?.[String(t)];
        if (!ts) return null;
        return (
          <div key={t} className={"tbar t" + t}>
            <span className="tbar-l"><b>Topic {t}</b> {TOPICS[t].short}</span>
            <span className="tbar-track"><span className="tbar-fill" style={{ width: pct(ts.score, ts.total) + "%" }} /></span>
            <span className="tbar-v">{ts.score}/{ts.total}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Full answer review: every question, the choice made, the right answer and why. */
export function Review({ data, studyLinks = true }: { data: ExamResult; studyLinks?: boolean }) {
  const [onlyWrong, setOnlyWrong] = useState(false);
  if (!data.items) return <p className="muted">Your instructor has turned off the answer review for now. Your score is saved.</p>;
  const wrong = data.items.filter((q) => q.chosen !== q.answer).length;
  const out: ReactNode[] = [];
  let lastTopic: number | null = null;
  data.items.forEach((q, i) => {
    if (q.topic !== lastTopic) {
      lastTopic = q.topic;
      out.push(
        <h3 key={"t" + q.topic + "-" + i} className={"rv-topic t" + q.topic}>
          <span className="chip">Topic {q.topic}</span> {TOPICS[q.topic].name}
          {studyLinks && <Link className="rv-study" href={"/topics/" + q.topic}>Study this topic →</Link>}
        </h3>
      );
    }
    const ok = q.chosen === q.answer;
    out.push(
      <article key={q.id} className={"rv-item t" + q.topic + (ok ? " ok" : " miss")}>
        <div className="rv-head">
          <span className="qnum">{i + 1}</span>
          <span className="rv-verdict">{ok ? "✓ Correct" : q.chosen == null ? "— Not answered" : "✗ Incorrect"}</span>
        </div>
        <MathText as="p" className="q-prompt" text={q.prompt} />
        <ol className="rv-choices">
          {q.choices.map((c, ci) => (
            <li key={ci} className={(ci === q.answer ? "is-answer" : "") + (ci === q.chosen && ci !== q.answer ? " is-wrong" : "")}>
              <span className="letter">{"ABCD"[ci] || ci + 1}</span>
              <MathText className="ctext" text={c} />
              {ci === q.chosen ? <span className="tag">your answer</span> : ci === q.answer ? <span className="tag">correct answer</span> : null}
            </li>
          ))}
        </ol>
        {q.explanation && <p className="rv-why"><b>Why: </b><MathText text={q.explanation} /></p>}
      </article>
    );
  });
  return (
    <div className={onlyWrong ? "only-wrong" : undefined}>
      <div className="rv-bar">
        <label className="rv-toggle">
          <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} /> Show only the {wrong} I missed
        </label>
      </div>
      {out}
    </div>
  );
}

type DialogOpts = { title: string; body: ReactNode | ReactNode[]; ok?: string; cancel?: string | false; wide?: boolean };
type DialogState = DialogOpts & { resolve: (v: boolean) => void };

/** Promise-based modal: `if (await ask({...})) ...` resolves true on OK. */
export function useDialog(): [ReactNode, (o: DialogOpts) => Promise<boolean>] {
  const [d, setD] = useState<DialogState | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const ask = useCallback((o: DialogOpts) => new Promise<boolean>((resolve) => setD({ ...o, resolve })), []);
  const done = useCallback((v: boolean) => setD((cur) => { cur?.resolve(v); return null; }), []);
  useEffect(() => {
    if (!d) return;
    okRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && d.cancel !== false) done(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [d, done]);
  const body = d ? (Array.isArray(d.body) ? d.body : [d.body]) : [];
  const node = d ? (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className={"card" + (d.wide ? " wide" : "")}>
        <h2 id="modal-title">{d.title}</h2>
        <div id="modal-body">{body.map((n, i) => (typeof n === "string" ? <p key={i}>{n}</p> : <div key={i}>{n}</div>))}</div>
        <div className="modal-actions">
          {d.cancel !== false && <button className="btn ghost" id="modal-cancel" type="button" onClick={() => done(false)}>{d.cancel || "Cancel"}</button>}
          <button className="btn" id="modal-ok" type="button" ref={okRef} onClick={() => done(true)}>{d.ok || "OK"}</button>
        </div>
      </div>
    </div>
  ) : null;
  return [node, ask];
}

export function SignOutButton() {
  return (
    <form action={signOut} style={{ display: "contents" }}>
      <button className="btn ghost sm" id="signout" type="submit">Sign out</button>
    </form>
  );
}

export function AppHeader({ label, name, children, hidden }: { label: string; name?: string; children?: ReactNode; hidden?: boolean }) {
  return (
    <header className={"topbar" + (hidden ? " hidden" : "")}>
      <Link className="brand" href="/">ITE 11 <span>{label}</span></Link>
      {name !== undefined ? (
        <div className="who">
          <span className="name">Signed in as <b id="who-name">{name}</b></span>
          {children}
          <SignOutButton />
        </div>
      ) : (
        <nav className="topnav">{children}</nav>
      )}
    </header>
  );
}
