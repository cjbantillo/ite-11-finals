import Link from "next/link";

export default function ServerDown({ message }: { message: string }) {
  return (
    <div className="app-shell">
      <header className="topbar"><Link className="brand" href="/">ITE 11 <span>Final Mock Exam</span></Link></header>
      <main>
        <div className="notice bad" style={{ marginTop: 40 }}>
          <b>Couldn&apos;t load the exam. </b>{message}
          <div className="notice-actions"><a className="btn" href="">Try again</a></div>
        </div>
      </main>
    </div>
  );
}
