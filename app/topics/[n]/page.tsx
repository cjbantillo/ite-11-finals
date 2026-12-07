import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import GuideHeader from "@/components/GuideHeader";
import TopicEnhancer from "@/components/TopicEnhancer";
import { TOPICS } from "@/lib/topics";

type Props = { params: Promise<{ n: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return ["5", "6", "7", "8"].map((n) => ({ n }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params;
  return { title: TOPICS[+n].title + " · Study Guide" };
}

// The topic text lives in content/topicN.html (written with $math$, so it stays as HTML rather than JSX).
export default async function TopicPage({ params }: Props) {
  const { n } = await params;
  const html = await readFile(path.join(process.cwd(), "content", `topic${n}.html`), "utf8");
  return (
    <div className={"guide-root theme-t" + n}>
      <GuideHeader active={+n} />
      <div id="topic-body" key={n} style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />
      <TopicEnhancer key={"e" + n} target="topic-body" />
    </div>
  );
}
