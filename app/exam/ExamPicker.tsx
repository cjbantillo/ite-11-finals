"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/ui";
import { api, errMsg, toast } from "@/lib/client";
import type { ExamInfo, Me } from "@/lib/types";

/** The list of exams a student can take, with their progress in each. */
export default function ExamPicker({ me, initial, error }: { me: Me; initial: ExamInfo[] | null; error?: string }) {
  const [exams, setExams] = useState<ExamInfo[] | null>(initial);
  const isAdmin = me.role === "admin";
  const firstName = (me.full_name || me.username).split(" ")[0];

  useEffect(() => {
    if (error) toast(error, true);
    if (!initial) api<ExamInfo[]>("exam_list").then(setExams).catch((e) => toast(errMsg(e), true));
  }, [initial, error]);

  return (
    <div className="app-shell">
      <AppHeader label="Mock Exams" name={me.full_name || me.username}>
        {isAdmin && <Link className="btn ghost sm" href="/admin">Admin</Link>}
      </AppHeader>
      <main>
        <section>
          <div className="dash-hero">
            <div>
              <p className="eyebrow">ITE 11 · Final term</p>
              <h1>Hi, {firstName}.</h1>
              <p>Pick an exam. Each one has its own timer, attempts and scores.</p>
            </div>
          </div>
          {!exams && <p className="muted" style={{ padding: "30px 0" }}>Loading…</p>}
          {exams && !exams.length && <p className="muted" style={{ padding: "30px 0" }}>No exams yet. Check with your instructor.</p>}
          <div className="exam-list">
            {exams?.map((x) => {
              const left = isAdmin ? null : Math.max(x.max_attempts - x.attempts_used, 0);
              const state = !x.question_count ? "No questions yet" : x.in_progress ? "In progress: resume" : !x.exam_open ? "Closed"
                : left === 0 ? "No attempts left" : x.attempts_used ? "Take it again" : "Not started";
              return (
                <Link key={x.id} className={"exam-card" + (!x.exam_open && !x.in_progress ? " closed" : "")} href={"/exam?e=" + encodeURIComponent(x.id)}>
                  <span className="exam-card-sub">{x.subtitle}</span>
                  <b className="exam-card-title">{x.title}</b>
                  <span className="exam-card-facts">
                    {x.total_points} points · {x.question_count} questions · {x.time_limit_minutes} min · pass {x.pass_percent}%
                  </span>
                  <span className="exam-card-foot">
                    <span className={"flag" + (x.in_progress ? " warn" : x.exam_open ? " good" : "")}>{state}</span>
                    {x.best != null && <span className="muted">Best: {x.best}/{x.total_points}</span>}
                    {left != null && <span className="muted">{left} of {x.max_attempts} attempts left</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
