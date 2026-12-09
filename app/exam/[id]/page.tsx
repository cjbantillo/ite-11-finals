import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ExamScreen from "../ExamScreen";
import { EXAMS } from "@/lib/exams";

type Props = { params: Promise<{ id: string }> };

const find = (id: string) => EXAMS.find((e) => e.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: find((await params).id)?.title ?? "Exam" };
}

/** /exam/worded (Word Problems Mock Exam) and /exam/quiz8 (Summative Quiz: Topic 8). */
export default async function OtherExamPage({ params }: Props) {
  const exam = find((await params).id);
  if (!exam) notFound();
  if (exam.href === "/exam") redirect("/exam");
  return <ExamScreen examId={exam.id} path={exam.href} />;
}
