"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { rpc, rpcAsUser, getToken, SESSION_COOKIE, SESSION_HOURS, type RpcResult } from "@/lib/session";
import type { Role } from "@/lib/types";

// The only database functions the pages may call through `call`. Each one checks the session token itself.
const ALLOWED = new Set([
  "me", "exam_list", "exam_status", "start_exam", "save_answers", "submit_exam", "review_attempt",
  "admin_overview", "admin_update_settings", "admin_reset_password", "admin_rename",
  "admin_create_account", "admin_delete_attempt",
]);

export async function call(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult> {
  if (!ALLOWED.has(fn)) return { error: "Unknown action." };
  const r = await rpcAsUser(fn, args);
  if (r.auth) (await cookies()).delete(SESSION_COOKIE);
  return r;
}

type LoginReply = { ok: boolean; error?: string; need_password?: boolean; token?: string; role?: Role; must_change_password?: boolean };

/** Students sign in with their ID number only. The admin also needs a password (needPassword asks for it). */
export async function signIn(username: string, password?: string) {
  const r = password
    ? await rpc<LoginReply>("login", { p_username: String(username || ""), p_password: String(password) })
    : await rpc<LoginReply>("login_id", { p_username: String(username || "") });
  if (r.error !== undefined) return { ok: false as const, error: r.error };
  if (r.data.need_password) return { ok: false as const, needPassword: true as const, error: "" };
  if (!r.data.ok || !r.data.token) return { ok: false as const, error: r.data.error || "Couldn't sign in." };
  (await cookies()).set(SESSION_COOKIE, r.data.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return { ok: true as const, role: r.data.role!, mustChange: !!r.data.must_change_password };
}

export async function changePassword(oldPassword: string, newPassword: string) {
  const res = await rpcAsUser("change_password", { p_old: String(oldPassword || ""), p_new: String(newPassword || "") });
  if (res.auth) (await cookies()).delete(SESSION_COOKIE);
  return res.error !== undefined ? { ok: false as const, error: res.error, auth: !!res.auth } : { ok: true as const };
}

export async function signOut() {
  const token = await getToken();
  if (token) await rpc("logout", { p_token: token });
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
