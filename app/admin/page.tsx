import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AdminApp from "./AdminApp";
import { getMe, rpcAsUser } from "@/lib/session";
import type { Overview } from "@/lib/types";
import ServerDown from "@/components/ServerDown";

export const metadata: Metadata = { title: "Admin · Final Mock Exam" };

export default async function AdminPage() {
  const { me, error } = await getMe();
  if (error) return <ServerDown message={error} />;
  if (!me || me.must_change_password) redirect("/login?next=/admin");
  if (me.role !== "admin") redirect("/exam");
  const overview = await rpcAsUser<Overview>("admin_overview");
  return <AdminApp me={me} initial={overview.data ?? null} />;
}
