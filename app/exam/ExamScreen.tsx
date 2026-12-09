import { redirect } from "next/navigation";
import ExamApp from "./ExamApp";
import { getMe, rpcAsUser } from "@/lib/session";
import type { ExamStatus } from "@/lib/types";
import ServerDown from "@/components/ServerDown";

/** One exam's page: sign-in check, then the exam app with that exam's status. */
export default async function ExamScreen({ examId, path }: { examId: string; path: string }) {
  const { me, error } = await getMe();
  if (error) return <ServerDown message={error} />;
  if (!me || me.must_change_password) redirect("/login?next=" + encodeURIComponent(path));
  const status = await rpcAsUser<ExamStatus>("exam_status", { p_exam: examId });
  if (status.error !== undefined && !status.auth) return <ServerDown message={status.error} />;
  return <ExamApp key={examId} me={me} examId={examId} initialStatus={status.data ?? null} />;
}
