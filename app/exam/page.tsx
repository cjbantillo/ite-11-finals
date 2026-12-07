import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ExamApp from "./ExamApp";
import { getMe, rpcAsUser } from "@/lib/session";
import type { ExamStatus } from "@/lib/types";
import ServerDown from "@/components/ServerDown";

export const metadata: Metadata = { title: "Final Mock Exam" };

export default async function ExamPage() {
  const { me, error } = await getMe();
  if (error) return <ServerDown message={error} />;
  if (!me || me.must_change_password) redirect("/login?next=/exam");
  const status = await rpcAsUser<ExamStatus>("exam_status");
  return <ExamApp me={me} initialStatus={status.data ?? null} />;
}
