# ite-11-finals

ITE 11 final-term study guide (Topics 5–8) plus timed mock exams with class accounts.
Built with Next.js (App Router) and Supabase.

| Route | What it is |
| --- | --- |
| `/` and `/topics/5` … `/topics/8` | Study guide (static pages; topic text lives in `content/topicN.html`) |
| `/exam` | Final Mock Exam (200 points) |
| `/exam/worded` | Word Problems Mock Exam (100 points) |
| `/exam/quiz8` | Summative Quiz: Topic 8 (100 points) |
| `/login`, `/admin` | Sign-in and instructor page. The exam pages need the Supabase backend |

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
   2. `private/questions.sql`: the Final Mock Exam, 100 questions (200 points) and answer key
   3. `private/questions-worded.sql`: the Word Problems Mock Exam, 20 questions (100 points)
   4. `private/questions-quiz8.sql`: the Topic 8 Summative Quiz, 25 questions (100 points)
   5. `private/seed_accounts.sql`: the class accounts and the admin

   Not sure what you've already run? Paste `supabase/check.sql` into the SQL Editor. It changes
   nothing and lists every step as OK or MISSING, with the file to run next to each missing one.
2. **Set the environment variables** in Vercel → Project → Settings → Environment Variables
   (and in `.env.local` for local dev):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable / anon key, never the secret key)
3. **Deploy.** Commit and push; Vercel builds the Next.js app.
4. **Students sign in with their ID number only** (no password). The instructor account also needs its
   password (in `private/accounts.csv`) and must choose a new one at first sign-in; it opens `/admin`.

`private/` is git-ignored because it holds the answer key and the starting passwords. Back it up
somewhere safe.

### Accounts

- The class list is `private/roster.csv` (`id_number,last_name,first_name,middle_name`). Each student
  signs in with their ID number. After editing it, run `npm run make-accounts -- --force`, then run the
  new `private/seed_accounts.sql`. The admin keeps its starting password, accounts that already exist
  are left alone, and the old `student01`… placeholder accounts are removed if they never took the exam.
- One more student later: use **Add a student** in the admin page (username = their ID number).
- You can rename students in the admin page.

### The exams

Each exam is its own page with its own questions, settings, attempts and scores. Tabs at the top of each page switch between the three.

| Exam (id) | Questions | Points | Time | Bank |
| --- | --- | --- | --- | --- |
| Final Mock Exam (`final`) | 100 multiple choice, 25 per topic, 2 pts each | 200 | 3 h | `private/question-bank.mjs` |
| Word Problems Mock Exam (`worded`) | 20 word problems, 5 per topic (5–8), 5 pts each | 100 | 2 h | `private/worded-bank.mjs` |
| Summative Quiz: Topic 8 (`quiz8`) | 25 questions on limits and derivatives, 4 pts each | 100 | 1 h | `private/quiz8-bank.mjs` |

Passing is 60% for all three. Every question stays inside what the Topic 5–8 slides teach.

To change questions, edit the bank (the first choice of each question is the correct one), run
`npm run build-questions`, then run that exam's new SQL file in Supabase. Each file only replaces its own
exam's questions and keeps the settings you changed in the admin page. The builder shuffles the choices
and refuses math the site can't display. Question ids must be unique across all exams.

### Leaving the page submits the exam

While a student is taking an exam, switching to another tab, opening a new tab or window, Alt+Tab to
another app, minimizing, or reloading or closing the page submits the exam at once with the answers so far.
The student is warned on the exam page and before starting. If the page is closed before the submit gets
through, the browser remembers it and submits as soon as the student resumes. Such tries are marked
**left the page** for the student and in the admin page (and in the CSV). Turn it off per exam in the
admin settings ("Submit if the student leaves the page").

This is a deterrent, not proof: a student can still use a second device. It can also trigger by
accident (a notification clicked, a reload), so tell students before the exam.

### Admin page

Switch between the exams with the tabs at the top. For each exam: open or close it, set the time limit, attempts per student and passing score, and choose whether students
see the answers after submitting. You can also reset passwords, delete a try (the student gets the
attempt back), review any attempt, see which questions the class missed most, and download results as CSV.

### How it is secured

- Accounts are custom (not Supabase Auth). Students sign in with their ID number alone, through
  `login_id`, which refuses instructor accounts. The instructor's password is bcrypt-hashed, and after
  5 wrong tries the account locks for 10 minutes.
- The session token is kept in an httpOnly cookie, set by a Next.js server action, so browser
  JavaScript never sees it. Pages and server actions call Supabase from the server only.
- Every table has row-level security with no policies, so the publishable key cannot read any table.
  The app can only call the functions in `supabase/schema.sql`, and each one checks the session first.
- The answer key is only sent back after an attempt is submitted.
- The time limit is enforced on the server: answers sent after the deadline (plus 2 minutes of grace)
  are ignored, and the last autosaved answers are graded instead.
