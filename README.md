# ite-11-finals

ITE 11 final-term study guide (Topics 5–8) plus a timed final mock exam with class accounts.
Built with Next.js (App Router) and Supabase.

| Route | What it is |
| --- | --- |
| `/` and `/topics/5` … `/topics/8` | Study guide (static pages; topic text lives in `content/topicN.html`) |
| `/login`, `/exam`, `/admin` | Mock exam (needs the Supabase backend) |

Old addresses such as `/topic5.html` or `/login.html` redirect to the new ones.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # http://localhost:3000
```

## Mock exam setup (one time)

1. **Create the database.** In Supabase → SQL Editor, run these files in order:
   1. `supabase/schema.sql`: tables and functions (safe to run again)
   2. `private/questions.sql`: the 40 questions and answer key
   3. `private/seed_accounts.sql`: 40 students and 1 admin
2. **Set the environment variables** in Vercel → Project → Settings → Environment Variables
   (and in `.env.local` for local dev):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable / anon key, never the secret key)
3. **Deploy.** Commit and push; Vercel builds the Next.js app.
4. **Hand out accounts.** `private/accounts.csv` lists each username with its starting password.
   Everyone must choose a new password at first sign-in. Sign in as `admin` to open `/admin`.

`private/` is git-ignored because it holds the answer key and the starting passwords. Back it up
somewhere safe.

### Accounts

- Real names: put them in `private/roster.txt` (one per line, in class order) **before** running
  `npm run make-accounts -- --force`. You can also rename students in the admin page.
- More students: use **Add a student** in the admin page, or `npm run make-accounts -- --count 45 --force`
  (only before the seed has been run).

### Admin page

Open or close the exam, set the time limit and attempts per student, and choose whether students
see the answers after submitting. You can also reset passwords, delete a try (the student gets the
attempt back), review any attempt, see which questions the class missed most, and download results as CSV.

### How it is secured

- Accounts are custom (not Supabase Auth). Passwords are bcrypt-hashed, and after 5 wrong tries an
  account locks for 10 minutes.
- The session token is kept in an httpOnly cookie, set by a Next.js server action, so browser
  JavaScript never sees it. Pages and server actions call Supabase from the server only.
- Every table has row-level security with no policies, so the publishable key cannot read any table.
  The app can only call the functions in `supabase/schema.sql`, and each one checks the session first.
- The answer key is only sent back after an attempt is submitted.
- The time limit is enforced on the server: answers sent after the deadline (plus 2 minutes of grace)
  are ignored, and the last autosaved answers are graded instead.
