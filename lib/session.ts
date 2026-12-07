// Server-only helpers: the exam session lives in an httpOnly cookie, so browser JavaScript never sees the token.
import { cookies } from "next/headers";
import { createClient, supabaseConfigured } from "@/utils/supabase/server";
import type { Me } from "./types";

export const SESSION_COOKIE = "ite11_session";
export const SESSION_HOURS = 12; // matches the session expiry in supabase/schema.sql

export type RpcResult<T = unknown> = { data: T; error?: undefined; auth?: undefined } | { data?: undefined; error: string; auth?: boolean };

/** Call one of the database functions from supabase/schema.sql. Never throws. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  if (!supabaseConfigured) return { error: "The exam server isn't set up yet: add the Supabase URL and key to the environment variables." };
  try {
    const supabase = createClient(await cookies());
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
      if (error.hint === "AUTH") return { error: error.message, auth: true };
      if (/fetch failed|network/i.test(error.message)) return { error: "Can't reach the exam server. Try again in a moment." };
      return { error: error.message || "Something went wrong." };
    }
    return { data: data as T };
  } catch {
    return { error: "Can't reach the exam server. Try again in a moment." };
  }
}

export async function getToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** rpc() with the signed-in user's token added as p_token. */
export async function rpcAsUser<T>(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  const token = await getToken();
  if (!token) return { error: "Please sign in.", auth: true };
  return rpc<T>(fn, { p_token: token, ...args });
}

/** The signed-in account, or null. `error` is set when the server couldn't be reached. */
export async function getMe(): Promise<{ me: Me | null; error?: string }> {
  if (!(await getToken())) return { me: null };
  const r = await rpcAsUser<Me>("me");
  if (r.error !== undefined) return { me: null, error: r.auth ? undefined : r.error };
  return { me: r.data };
}
