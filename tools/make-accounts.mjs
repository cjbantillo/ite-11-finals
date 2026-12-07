// Generates the starting accounts for the ITE 11 mock exam.
//
//   node tools/make-accounts.mjs --force                 -> rebuild from private/roster.csv
//   node tools/make-accounts.mjs --force --admin M26-094 -> set the admin's ID number
//
// Everyone signs in with their ID number.
// Class list: private/roster.csv with the header  id_number,last_name,first_name,middle_name
// (Without it, placeholder accounts student01, student02, ... are made; --count N sets how many.)
//
// Re-running is safe: anyone already in private/accounts.csv keeps the same starting password,
// and the admin keeps its ID unless --admin is given.
//
// Writes (both git-ignored, never deployed):
//   private/accounts.csv       usernames + starting passwords to hand out
//   private/seed_accounts.sql  run once in Supabase -> SQL Editor
//
// Everyone must change their password the first time they sign in.

import { randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "private");
mkdirSync(out, { recursive: true });

const args = process.argv.slice(2);
const force = args.includes("--force");
const ci = args.indexOf("--count");
const count = ci >= 0 ? parseInt(args[ci + 1], 10) : 40;
if (!(count > 0 && count <= 500)) throw new Error("--count must be 1-500");

const csvPath = join(out, "accounts.csv");
if (existsSync(csvPath) && !force) {
  console.error("private/accounts.csv already exists. Its passwords may already be in Supabase.\n" +
    "Re-run with --force only if you have NOT run seed_accounts.sql yet.");
  process.exit(1);
}

const rosterCsvPath = join(out, "roster.csv");
const rosterPath = join(out, "roster.txt");
const roster = existsSync(rosterPath)
  ? readFileSync(rosterPath, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  : [];

// Easy to read aloud and type: two pronounceable syllable pairs and 4 digits, e.g. "katu-remo-4821".
const C = "bdfgkmnprstvz", V = "aeiou";
const syl = () => C[randomInt(C.length)] + V[randomInt(V.length)];
const password = () => `${syl()}${syl()}-${syl()}${syl()}-${String(randomInt(10000)).padStart(4, "0")}`;

// Starting passwords already handed out stay the same across re-runs.
const old = new Map();
if (existsSync(csvPath)) {
  for (const l of readFileSync(csvPath, "utf8").split(/\r?\n/).slice(1)) {
    const c = l.split(",");
    if (c[0]) old.set(c[0], { role: c[c.length - 2], password: c[c.length - 1] });
  }
}
const oldAdminId = [...old].find(([, v]) => v.role === "admin")?.[0];
const ai = args.indexOf("--admin");
const adminId = (ai >= 0 ? args[ai + 1] || "" : oldAdminId || "admin").trim().toLowerCase();
if (!/^[a-z0-9_.-]{3,32}$/.test(adminId)) throw new Error("Bad --admin ID: " + adminId);
const keepPw = (u) => old.get(u)?.password || password();

// "AZURA" -> "Azura", "SEREÑO" -> "Sereño"
const title = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const fromCsv = existsSync(rosterCsvPath)
  ? readFileSync(rosterCsvPath, "utf8").split(/\r?\n/).slice(1).map((l) => l.split(",").map((x) => x.trim())).filter((c) => c[0])
  : null;

const pad = String(count).length < 2 ? 2 : String(count).length;
const adminPw = old.get(adminId)?.password || (oldAdminId && old.get(oldAdminId).password) || password();
const people = [{ username: adminId, full_name: "Instructor (Admin)", role: "admin", password: adminPw }];
if (fromCsv) {
  for (const [id, last, first, middle] of fromCsv) {
    if (!/^[a-z0-9_.-]{3,32}$/i.test(id)) throw new Error("Bad ID number in roster.csv: " + id);
    const mi = middle ? " " + middle[0].toUpperCase() + "." : "";
    people.push({ username: id.toLowerCase(), full_name: title(first) + mi + " " + title(last), role: "student", password: keepPw(id.toLowerCase()) });
  }
}
for (let i = 1; !fromCsv && i <= count; i++) {
  people.push({
    username: "student" + String(i).padStart(pad, "0"),
    full_name: roster[i - 1] || "Student " + String(i).padStart(pad, "0"),
    role: "student",
    password: keepPw("student" + String(i).padStart(pad, "0")),
  });
}

const sq = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const csvq = (s) => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

const sql = [
  "-- Starting accounts for the ITE 11 mock exam. Run once in Supabase -> SQL Editor,",
  "-- AFTER supabase/schema.sql. Existing usernames are left untouched.",
  "-- Contains starting passwords: keep this file private.",
  "insert into public.accounts (username, full_name, role, password_hash, must_change_password) values",
  people.map((p) =>
    `  (${sq(p.username)}, ${sq(p.full_name)}, ${sq(p.role)}, extensions.crypt(${sq(p.password)}, extensions.gen_salt('bf', 10)), true)`
  ).join(",\n"),
  "on conflict (username) do nothing;",
  ...(fromCsv ? [
    "",
    "-- Remove the old placeholder accounts (student01, student02, ...) that never took the exam.",
    "delete from public.accounts a where a.role = 'student' and a.username ~ '^student[0-9]+$'",
    "  and not exists (select 1 from public.exam_attempts t where t.account_id = a.id);",
  ] : []),
  ...(adminId !== "admin" ? [
    "",
    "-- The admin signs in with an ID number now: remove the old 'admin' login.",
    "delete from public.accounts where username = 'admin' and role = 'admin';",
  ] : []),
  "",
  "select role, count(*) from public.accounts group by role;",
  "",
].join("\n");

const csv = ["username,full_name,role,starting_password"]
  .concat(people.map((p) => [p.username, p.full_name, p.role, p.password].map(csvq).join(",")))
  .join("\n") + "\n";

writeFileSync(join(out, "seed_accounts.sql"), sql);
writeFileSync(csvPath, csv);
console.log(`Wrote ${people.length} accounts (1 admin + ${people.length - 1} students):`);
console.log("  private/seed_accounts.sql  -> run in Supabase SQL Editor");
console.log("  private/accounts.csv       -> hand out usernames + starting passwords");
