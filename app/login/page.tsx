import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/ui";
import LoginForm from "./LoginForm";
import { getMe } from "@/lib/session";
import { homeFor, safeNext } from "@/lib/routes";
import { supabaseConfigured } from "@/utils/supabase/server";

export const metadata: Metadata = { title: "Sign in · Mock Exams" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const { me } = await getMe();
  if (me && !me.must_change_password) redirect(homeFor(me.role, next));

  return (
    <div className="app-shell">
      <AppHeader label="Final Term Guide">
        <a href="/">← Back to the study guide</a>
      </AppHeader>
      <main>
        <div className="auth-wrap">
          <section className="auth-intro">
            <p className="eyebrow">ITE 11 · Final term</p>
            <h1>Final <em>mock</em> exams.</h1>
            <p>Three exams on what the Topic 5–8 slides covered: the final mock exam (200 points), a word-problems mock exam (100 points) and a Topic 8 summative quiz (100 points). You pass each with 60%. Sign in with your ID number to start.</p>
            <div className="topic-strip">
              <span className="t5">5 · Equations</span>
              <span className="t6">6 · Systems &amp; Matrices</span>
              <span className="t7">7 · Graphs &amp; Functions</span>
              <span className="t8">8 · Limits &amp; Derivatives</span>
            </div>
          </section>
          <section>
            <LoginForm
              next={next}
              configured={supabaseConfigured}
              expired={sp.r === "expired"}
              changeRole={me?.must_change_password ? me.role : null}
            />
          </section>
        </div>
      </main>
      <footer className="foot">ITE 11 Mathematical Applications for ITE · Final mock exams.</footer>
    </div>
  );
}
