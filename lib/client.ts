"use client";
import { call } from "@/app/actions";

/** Call a database function through the server. A dead session sends the user back to sign in. */
export async function api<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let r;
  try {
    r = await call(fn, args);
  } catch {
    throw new Error("Can't reach the exam server. Check your internet connection and try again.");
  }
  if (r.error !== undefined) {
    if (r.auth) location.href = "/login?next=" + encodeURIComponent(location.pathname) + "&r=expired";
    throw new Error(r.error);
  }
  return r.data as T;
}

export function toast(text: string, bad?: boolean) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 3200);
}

/** Same style as tools/make-accounts.mjs, e.g. "katu-remo-4821". */
export function newPassword() {
  const C = "bdfgkmnprstvz", V = "aeiou", r = new Uint32Array(9);
  crypto.getRandomValues(r);
  const s = (i: number) => C[r[i] % C.length] + V[r[i + 1] % V.length];
  return s(0) + s(2) + "-" + s(4) + s(6) + "-" + String(r[8] % 10000).padStart(4, "0");
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
