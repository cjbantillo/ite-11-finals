// Generates the starting accounts for the ITE 11 mock exam.
//
//   node tools/make-accounts.mjs            -> 40 students + 1 admin
//   node tools/make-accounts.mjs --count 45 -> a different number of students
//   node tools/make-accounts.mjs --force    -> overwrite existing output
//
// Optional: put real names in private/roster.txt, one per line, in class order.
// Line 1 becomes student01, line 2 student02, and so on.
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

const rosterPath = join(out, "roster.txt");
const roster = existsSync(rosterPath)
  ? readFileSync(rosterPath, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
  : [];

// Easy to read aloud and type: two pronounceable syllable pairs and 4 digits, e.g. "katu-remo-4821".
const C = "bdfgkmnprstvz", V = "aeiou";
const syl = () => C[randomInt(C.length)] + V[randomInt(V.length)];
const password = () => `${syl()}${syl()}-${syl()}${syl()}-${String(randomInt(10000)).padStart(4, "0")}`;

const pad = String(count).length < 2 ? 2 : String(count).length;
const people = [{ username: "admin", full_name: "Instructor (Admin)", role: "admin", password: password() }];
for (let i = 1; i <= count; i++) {
  people.push({
    username: "student" + String(i).padStart(pad, "0"),
    full_name: roster[i - 1] || "Student " + String(i).padStart(pad, "0"),
    role: "student",
    password: password(),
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
  "",
  "select role, count(*) from public.accounts group by role;",
  "",
].join("\n");

const csv = ["username,full_name,role,starting_password"]
  .concat(people.map((p) => [p.username, p.full_name, p.role, p.password].map(csvq).join(",")))
  .join("\n") + "\n";

writeFileSync(join(out, "seed_accounts.sql"), sql);
writeFileSync(csvPath, csv);
console.log(`Wrote ${people.length} accounts (1 admin + ${count} students):`);
console.log("  private/seed_accounts.sql  -> run in Supabase SQL Editor");
console.log("  private/accounts.csv       -> hand out usernames + starting passwords");
