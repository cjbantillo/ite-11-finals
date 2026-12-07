import Link from "next/link";
import { TOPICS, TOPIC_NUMBERS } from "@/lib/topics";

export default function GuideHeader({ active }: { active?: number }) {
  return (
    <header className="topbar">
      <Link className="brand" href="/">ITE 11 <span>Final Term Guide</span></Link>
      <nav className="topnav">
        {TOPIC_NUMBERS.map((n) => (
          <Link key={n} href={"/topics/" + n} aria-current={active === n ? "page" : undefined}>{TOPICS[n].nav}</Link>
        ))}
        <Link className="exam-link" href="/login">Mock Exam →</Link>
      </nav>
    </header>
  );
}
