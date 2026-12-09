import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ExamApp from "./ExamApp";
import ExamPicker from "./ExamPicker";
import { getMe, rpcAsUser } from "@/lib/session";
import { examIdFrom } from "@/lib/routes";
import type { ExamInfo, ExamStatus } from "@/lib/types";
import ServerDown from "@/components/ServerDown";

export const metadata: Metadata = { title: "Mock Exams" };

/** /exam lists every exam; /exam?e=worded opens one of them. */
export default async function ExamPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { me, error } = await getMe();
  if (error) return <ServerDown message={error} />;
  if (!me || me.must_change_password) redirect("/login?next=/exam");

  const examId = examIdFrom((await searchParams).e);
  if (!examId) {
    const list = await rpcAsUser<ExamInfo[]>("exam_list");
    return <ExamPicker me={me} initial={list.data ?? null} error={list.error} />;
  }
  const status = await rpcAsUser<ExamStatus>("exam_status", { p_exam: examId });
  if (status.error !== undefined && !status.auth) redirect("/exam");
  return <ExamApp key={examId} me={me} examId={examId} initialStatus={status.data ?? null} />;
}
