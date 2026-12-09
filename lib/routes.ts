import type { Role } from "./types";
import { isExamPath } from "./exams";

/** `next` may only ever be one of our own pages. */
export function safeNext(v: unknown) {
  return isExamPath(v) || v === "/admin" ? v : null;
}

/** Where to send someone after signing in. */
export function homeFor(role: Role, next?: string | null) {
  if (next === "/admin" && role === "admin") return "/admin";
  if (isExamPath(next)) return next;
  return role === "admin" ? "/admin" : "/exam";
}

/** ID numbers look like 261-01909 (students) or M26-094 (instructor). */
export const ID_PATTERN = /^[a-z0-9]{2,6}-[0-9]{3,6}$/i;

/** Exam ids look like "final", "worded", "quiz8". Anything else is ignored. */
export const examIdFrom = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{2,32}$/.test(v) ? v : null);
