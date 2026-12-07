import type { Role } from "./types";

/** `next` may only ever be one of our own pages. */
export function safeNext(v: unknown) {
  return v === "/exam" || v === "/admin" ? v : null;
}

/** Where to send someone after signing in. */
export function homeFor(role: Role, next?: string | null) {
  if (next === "/admin" && role === "admin") return "/admin";
  if (next === "/exam") return "/exam";
  return role === "admin" ? "/admin" : "/exam";
}
