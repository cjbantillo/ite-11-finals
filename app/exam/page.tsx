import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ExamScreen from "./ExamScreen";
import { EXAMS, examHref } from "@/lib/exams";

export const metadata: Metadata = { title: EXAMS[0].title };

/** /exam is the Final Mock Exam. The other two exams are /exam/worded and /exam/quiz8. */
export default async function ExamPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const e = (await searchParams).e;
  if (typeof e === "string" && e !== "final" && examHref(e) !== "/exam") redirect(examHref(e)); // old ?e= links
  return <ExamScreen examId="final" path="/exam" />;
}
