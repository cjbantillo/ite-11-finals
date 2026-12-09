import Link from "next/link";
import { EXAMS } from "@/lib/exams";
import GuideHeader from "@/components/GuideHeader";

const CARDS = [
  { n: 5, cls: "", title: "Linear & Quadratic Equations", items: ["Linear equations & LCD method", "Variables in the denominator (no-solution cases)", "Factoring, square root property", "Completing the square, quadratic formula"] },
  { n: 6, cls: " tc6", title: "Systems of Equations & Matrices", items: ["Substitution & elimination (2 and 3 variables)", "Augmented matrices / Gauss-Jordan", "Determinants & Cramer's Rule", "Matrix operations, transpose, inverse"] },
  { n: 7, cls: " tc7", title: "Graphing & Functions", items: ["Graphing, intercepts, slope, lines", "Parallel / perpendicular lines, circles", "Functions, notation, piecewise, domain", "Combining functions & inverses"] },
  { n: 8, cls: " tc8", title: "Limits & Derivatives", items: ["Secant → tangent slope", "Limits: tables, algebra, one-sided, at infinity", "Derivative from the definition", "Power, product & quotient rules"] },
];

const STEPS: [string, string][] = [
  ["Read the big idea", "One sentence at the top tells you what the topic is about."],
  ["Learn the clues", "\"If you see this, use that.\" It helps you pick the right method."],
  ["Open a method", "3 short steps plus a slide example, with the reason for every line."],
  ["Check the mistakes", "Each common error is paired with the fix."],
  ["Practice, then reveal", "Solve on paper, then click a problem to check your answer."],
  ["Think it through", "Pick the method, find the error, read the graph: quick quizzes that train careful reading."],
  ["Paper exercises", "Work full problems on paper, then click to see the complete step-by-step solution. You can also print a worksheet."],
];

export default function Home() {
  return (
    <div className="guide-root">
      <GuideHeader />
      <section className="home-hero">
        <p className="eyebrow">ITE 11 · Mathematical Applications for ITE · Final term</p>
        <h1>Four topics, <em>one</em> study guide.</h1>
        <p>Everything here comes from the Topic 5–8 lecture and practice slides. Each topic page has the key ideas in plain words, how to recognise which method a problem needs, step-by-step worked examples, the mistakes students usually make, and practice problems with hidden answers. A simple graph on each page shows what the algebra means.</p>
      </section>

      <div className="topic-grid">
        {CARDS.map((c) => (
          <Link key={c.n} className={"tcard" + c.cls} href={"/topics/" + c.n}>
            <span className="lab-count">1 graph</span>
            <span className="big">0{c.n}</span>
            <h2>{c.title}</h2>
            <ul>{c.items.map((i) => <li key={i}>{i}</li>)}</ul>
            <span className="go">Study Topic {c.n} →</span>
          </Link>
        ))}
      </div>

      <section className="exam-cta">
        {EXAMS.map((x) => (
          <Link key={x.id} href={"/login?next=" + encodeURIComponent(x.href)}>
            <div><b>{x.title}</b><span>{x.blurb}. Timed, passing is 60%. Sign in with your ID number to see your score by topic and review every answer.</span></div>
            <span className="go">Start →</span>
          </Link>
        ))}
      </section>

      <section className="how">
        <h2>How to use each page</h2>
        <div className="how-steps">
          {STEPS.map(([b, s]) => <div key={b}><b>{b}</b><span>{s}</span></div>)}
        </div>
      </section>

      <footer className="foot">ITE 11 Mathematical Applications for ITE · Final-term study guide.</footer>
    </div>
  );
}
