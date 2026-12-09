import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminApp from "./AdminApp";
import { getMe, rpcAsUser } from "@/lib/session";
import { examIdFrom } from "@/lib/routes";
import type { Overview } from "@/lib/types";
import ServerDown from "@/components/ServerDown";

export const metadata: Metadata = { title: "Admin · Mock Exams" };

/** /admin shows the final exam; /admin?e=worded shows another one. */
export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { me, error } = await getMe();
  if (error) return <ServerDown message={error} />;
  if (!me || me.must_change_password) redirect("/login?next=/admin");
  if (me.role !== "admin") redirect("/exam");
  const examId = examIdFrom((await searchParams).e) ?? "final";
  let overview = await rpcAsUser<Overview>("admin_overview", { p_exam: examId });
  if (overview.error !== undefined && examId !== "final") overview = await rpcAsUser<Overview>("admin_overview", { p_exam: "final" });
  return <AdminApp me={me} initial={overview.data ?? null} initialExam={overview.data?.settings.id ?? examId} />;
}
