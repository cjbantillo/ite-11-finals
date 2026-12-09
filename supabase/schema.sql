-- ITE 11 Final Mock Exam: accounts + exam backend for Supabase.
-- Run this whole file once in Supabase -> SQL Editor (it is safe to run again).
-- Then run private/questions.sql (and the other private/questions-*.sql exams) and private/seed_accounts.sql.
--
-- Security model: every table has RLS on and NO policies, and anon has no
-- table privileges, so the browser can never read a table directly.
-- The site only calls the SECURITY DEFINER functions below (via /rest/v1/rpc),
-- which check a session token first. The answer key never leaves the database
-- until an attempt is submitted.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables
create table if not exists public.accounts (
  id                   bigint generated always as identity primary key,
  username             text not null unique check (username ~ '^[a-z0-9_.-]{3,32}$'),
  full_name            text not null default '',
  role                 text not null default 'student' check (role in ('student', 'admin')),
  password_hash        text not null,
  must_change_password boolean not null default true,
  failed_logins        int not null default 0,
  locked_until         timestamptz,
  created_at           timestamptz not null default now()
);

create table if not exists public.sessions (
  token_hash  bytea primary key,
  account_id  bigint not null references public.accounts(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.exam_settings (
  id                 int primary key default 1 check (id = 1),
  exam_open          boolean not null default true,
  time_limit_minutes int not null default 90 check (time_limit_minutes between 5 and 600),
  max_attempts       int not null default 3 check (max_attempts between 1 and 50),
  show_review        boolean not null default true
);
insert into public.exam_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.exam_questions (
  id          int primary key,
  topic       int not null check (topic between 5 and 8),
  prompt      text not null,
  choices     jsonb not null check (jsonb_typeof(choices) = 'array'),
  answer      int not null,
  explanation text not null default ''
);

create table if not exists public.exam_attempts (
  id           bigint generated always as identity primary key,
  account_id   bigint not null references public.accounts(id) on delete cascade,
  started_at   timestamptz not null default now(),
  deadline     timestamptz not null,
  submitted_at timestamptz,
  answers      jsonb not null default '{}'::jsonb,
  score        int,
  total        int,
  topic_scores jsonb,
  late         boolean not null default false
);
create index if not exists exam_attempts_account_idx on public.exam_attempts(account_id);

-- Added later (safe on a database that already has the tables):
-- each question is worth `points`, and the pass mark is a percent of the total points.
alter table public.exam_questions add column if not exists points int not null default 1 check (points between 1 and 100);
alter table public.exam_settings add column if not exists pass_percent int not null default 60 check (pass_percent between 1 and 100);

-- Added later: more than one exam. Each exam has its own settings, questions and attempts.
-- The original exam becomes 'final' and keeps the settings it had in exam_settings
-- (that table is no longer read). The other exams are created by their questions-*.sql file.
create table if not exists public.exams (
  id                 text primary key check (id ~ '^[a-z0-9-]{2,32}$'),
  title              text not null,
  subtitle           text not null default '',
  sort               int not null default 0,
  exam_open          boolean not null default true,
  time_limit_minutes int not null default 90 check (time_limit_minutes between 5 and 600),
  max_attempts       int not null default 3 check (max_attempts between 1 and 50),
  show_review        boolean not null default true,
  pass_percent       int not null default 60 check (pass_percent between 1 and 100),
  -- Submit the exam as soon as the student leaves the page (another tab, another app, Alt+Tab).
  lock_tab           boolean not null default true
);
insert into public.exams (id, title, subtitle, sort, exam_open, time_limit_minutes, max_attempts, show_review, pass_percent)
select 'final', 'Final Mock Exam', 'Topics 5–8 · multiple choice', 1,
       s.exam_open, s.time_limit_minutes, s.max_attempts, s.show_review, s.pass_percent
  from public.exam_settings s where s.id = 1
on conflict (id) do nothing;
-- The other two exam pages (/exam/worded and /exam/quiz8). Their questions come from
-- private/questions-worded.sql and private/questions-quiz8.sql; until those are run the
-- pages load and say the exam has no questions yet.
insert into public.exams (id, title, subtitle, sort, time_limit_minutes, pass_percent) values
  ('worded', 'Word Problems Mock Exam', 'Topics 5–8 · word problems', 2, 120, 60),
  ('quiz8', 'Summative Quiz: Topic 8', 'Limits & Derivatives', 3, 60, 60)
on conflict (id) do nothing;

alter table public.exam_questions add column if not exists exam_id text not null default 'final'
  references public.exams(id) on delete cascade;
alter table public.exam_attempts add column if not exists exam_id text not null default 'final'
  references public.exams(id) on delete cascade;
-- true when the attempt was submitted because the student left the exam page
alter table public.exam_attempts add column if not exists left_page boolean not null default false;
create index if not exists exam_questions_exam_idx on public.exam_questions(exam_id);
create index if not exists exam_attempts_account_exam_idx on public.exam_attempts(account_id, exam_id);

alter table public.accounts       enable row level security;
alter table public.sessions       enable row level security;
alter table public.exam_settings  enable row level security;
alter table public.exams          enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts  enable row level security;

revoke all on public.accounts, public.sessions, public.exam_settings, public.exams,
              public.exam_questions, public.exam_attempts
  from anon, authenticated;

-- Old single-exam signatures, replaced below by versions that take the exam id.
drop function if exists public.exam_status(text);
drop function if exists public.start_exam(text);
drop function if exists public.submit_exam(text, bigint, jsonb);
drop function if exists public.admin_overview(text);
drop function if exists public.admin_update_settings(text, boolean, int, int, boolean, int);

-- ---------------------------------------------------------------- helpers (not callable from the site)
create or replace function public._auth(p_token text, p_role text default null)
returns public.accounts
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts;
begin
  select acc.* into a
    from public.sessions s join public.accounts acc on acc.id = s.account_id
   where s.token_hash = digest(coalesce(p_token, ''), 'sha256') and s.expires_at > now();
  if not found then
    raise exception 'Your session has expired. Please sign in again.' using errcode = 'P0001', hint = 'AUTH';
  end if;
  if p_role is not null and a.role <> p_role then
    raise exception 'You are not allowed to do that.' using errcode = 'P0001';
  end if;
  return a;
end $$;

-- Grade one attempt from its saved answers and store the result.
create or replace function public._grade(p_attempt bigint, p_late boolean default false)
returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_answers jsonb; v_exam text; v_score int; v_total int; v_topics jsonb;
begin
  select answers, exam_id into v_answers, v_exam from public.exam_attempts where id = p_attempt;

  with marked as (
    select q.topic, q.points,
           (case when (v_answers ->> q.id::text) ~ '^[0-9]+$'
                 then (v_answers ->> q.id::text)::int end) = q.answer as ok
      from public.exam_questions q
     where q.exam_id = v_exam
  ), per_topic as (
    select topic, coalesce(sum(points) filter (where ok), 0) as s, sum(points) as t from marked group by topic
  )
  select coalesce(sum(s), 0), coalesce(sum(t), 0),
         coalesce(jsonb_object_agg(topic::text, jsonb_build_object('score', s, 'total', t)), '{}'::jsonb)
    into v_score, v_total, v_topics
    from per_topic;

  update public.exam_attempts
     set score = v_score, total = v_total, topic_scores = v_topics,
         submitted_at = coalesce(submitted_at, now()), late = p_late
   where id = p_attempt;
end $$;

-- Auto-submit any attempt of this account whose time (plus 2 min grace) is over.
create or replace function public._close_expired(p_account bigint)
returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  for r in select id from public.exam_attempts
            where account_id = p_account and submitted_at is null
              and now() > deadline + interval '2 minutes'
  loop
    perform public._grade(r.id, true);
  end loop;
end $$;

create or replace function public._check_password(p text)
returns void language plpgsql as $$
begin
  if p is null or length(p) < 8 then
    raise exception 'The new password must be at least 8 characters.' using errcode = 'P0001';
  end if;
  if length(p) > 72 then
    raise exception 'The new password is too long (72 characters max).' using errcode = 'P0001';
  end if;
end $$;

-- ---------------------------------------------------------------- sign in / out
-- Returns json instead of raising, so the failed-login counter is not rolled back.
create or replace function public.login(p_username text, p_password text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; v_token text;
begin
  select * into a from public.accounts where username = lower(trim(coalesce(p_username, '')));
  if not found then
    perform pg_sleep(0.4);
    return json_build_object('ok', false, 'error', 'Wrong username or password.');
  end if;

  if a.locked_until is not null and a.locked_until > now() then
    return json_build_object('ok', false, 'error',
      'Too many wrong tries. Wait ' || ceil(extract(epoch from a.locked_until - now()) / 60)::int || ' minute(s) and try again.');
  end if;

  if a.password_hash <> crypt(coalesce(p_password, ''), a.password_hash) then
    update public.accounts
       set failed_logins = case when failed_logins + 1 >= 5 then 0 else failed_logins + 1 end,
           locked_until  = case when failed_logins + 1 >= 5 then now() + interval '10 minutes' else null end
     where id = a.id;
    perform pg_sleep(0.4);
    return json_build_object('ok', false, 'error', 'Wrong username or password.');
  end if;

  update public.accounts set failed_logins = 0, locked_until = null where id = a.id;
  delete from public.sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.sessions (token_hash, account_id, expires_at)
  values (digest(v_token, 'sha256'), a.id, now() + interval '12 hours');

  return json_build_object('ok', true, 'token', v_token, 'username', a.username,
    'full_name', a.full_name, 'role', a.role, 'must_change_password', a.must_change_password);
end $$;

create or replace function public.logout(p_token text)
returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.sessions where token_hash = digest(coalesce(p_token, ''), 'sha256');
$$;

create or replace function public.me(p_token text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts;
begin
  a := public._auth(p_token);
  return json_build_object('username', a.username, 'full_name', a.full_name,
    'role', a.role, 'must_change_password', a.must_change_password);
end $$;

create or replace function public.change_password(p_token text, p_old text, p_new text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts;
begin
  a := public._auth(p_token);
  if a.password_hash <> crypt(coalesce(p_old, ''), a.password_hash) then
    raise exception 'Your current password is not correct.' using errcode = 'P0001';
  end if;
  perform public._check_password(p_new);
  if p_new = p_old then
    raise exception 'Pick a new password that is different from the old one.' using errcode = 'P0001';
  end if;
  update public.accounts
     set password_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false
   where id = a.id;
  -- sign out every other device
  delete from public.sessions
   where account_id = a.id and token_hash <> digest(p_token, 'sha256');
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- student: exams
-- The exam row, or an error if there is no such exam.
create or replace function public._exam(p_exam text)
returns public.exams
language plpgsql security definer set search_path = public, extensions as $$
declare e public.exams;
begin
  select * into e from public.exams where id = coalesce(p_exam, 'final');
  if not found then
    raise exception 'That exam does not exist.' using errcode = 'P0001';
  end if;
  return e;
end $$;

-- Every exam, with this student's progress in each. Used for the exam picker.
create or replace function public.exam_list(p_token text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; v json;
begin
  a := public._auth(p_token);
  perform public._close_expired(a.id);
  select coalesce(json_agg(json_build_object(
           'id', e.id, 'title', e.title, 'subtitle', e.subtitle,
           'exam_open', e.exam_open or a.role = 'admin',
           'time_limit_minutes', e.time_limit_minutes, 'pass_percent', e.pass_percent, 'lock_tab', e.lock_tab,
           'max_attempts', e.max_attempts,
           'question_count', (select count(*) from public.exam_questions q where q.exam_id = e.id),
           'total_points', (select coalesce(sum(points), 0) from public.exam_questions q where q.exam_id = e.id),
           'attempts_used', (select count(*) from public.exam_attempts t
                              where t.account_id = a.id and t.exam_id = e.id and t.submitted_at is not null),
           'best', (select max(t.score) from public.exam_attempts t
                     where t.account_id = a.id and t.exam_id = e.id and t.submitted_at is not null),
           'in_progress', exists (select 1 from public.exam_attempts t
                                   where t.account_id = a.id and t.exam_id = e.id and t.submitted_at is null))
         order by e.sort, e.id), '[]'::json)
    into v from public.exams e;
  return v;
end $$;

create or replace function public.exam_status(p_token text, p_exam text default 'final')
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; st public.exams; v_used int; v_open bigint; v_attempts json; v_qcount int; v_points int; v_topics json;
begin
  a := public._auth(p_token);
  st := public._exam(p_exam);
  perform public._close_expired(a.id);
  select count(*) into v_used from public.exam_attempts
   where account_id = a.id and exam_id = st.id and submitted_at is not null;
  select id into v_open from public.exam_attempts
   where account_id = a.id and exam_id = st.id and submitted_at is null
   order by started_at desc limit 1;
  select count(*), coalesce(sum(points), 0) into v_qcount, v_points from public.exam_questions where exam_id = st.id;
  select coalesce(json_object_agg(topic::text, n), '{}'::json) into v_topics
    from (select topic, count(*) as n from public.exam_questions where exam_id = st.id group by topic) x;
  select coalesce(json_agg(json_build_object('id', id, 'started_at', started_at, 'submitted_at', submitted_at,
           'score', score, 'total', total, 'topic_scores', topic_scores, 'late', late, 'left_page', left_page)
           order by started_at desc), '[]'::json)
    into v_attempts
    from public.exam_attempts where account_id = a.id and exam_id = st.id and submitted_at is not null;

  return json_build_object(
    'id', st.id,
    'title', st.title,
    'subtitle', st.subtitle,
    'lock_tab', st.lock_tab,
    'exam_open', st.exam_open or a.role = 'admin',
    'time_limit_minutes', st.time_limit_minutes,
    'max_attempts', st.max_attempts,
    'attempts_used', v_used,
    'attempts_left', case when a.role = 'admin' then 999 else greatest(st.max_attempts - v_used, 0) end,
    'in_progress', v_open,
    'question_count', v_qcount,
    'total_points', v_points,
    'topic_counts', v_topics,
    'pass_percent', st.pass_percent,
    'show_review', st.show_review,
    'attempts', v_attempts);
end $$;

create or replace function public.start_exam(p_token text, p_exam text default 'final')
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; st public.exams; t public.exam_attempts; v_used int; v_questions json;
begin
  a := public._auth(p_token);
  st := public._exam(p_exam);
  perform public._close_expired(a.id);

  -- Never hand out an empty exam (it happens when its questions file has not been run yet).
  if not exists (select 1 from public.exam_questions where exam_id = st.id) then
    raise exception 'This exam has no questions yet. Your instructor needs to load them.' using errcode = 'P0001';
  end if;

  select * into t from public.exam_attempts
   where account_id = a.id and exam_id = st.id and submitted_at is null
   order by started_at desc limit 1;

  if not found then
    if not st.exam_open and a.role <> 'admin' then
      raise exception 'This exam is closed right now. Check with your instructor.' using errcode = 'P0001';
    end if;
    select count(*) into v_used from public.exam_attempts
     where account_id = a.id and exam_id = st.id and submitted_at is not null;
    if v_used >= st.max_attempts and a.role <> 'admin' then
      raise exception 'You have used all % attempts.', st.max_attempts using errcode = 'P0001';
    end if;
    insert into public.exam_attempts (account_id, exam_id, deadline)
    values (a.id, st.id, now() + make_interval(mins => st.time_limit_minutes))
    returning * into t;
  end if;

  select coalesce(json_agg(json_build_object('id', id, 'topic', topic, 'prompt', prompt, 'choices', choices, 'points', points)
           order by topic, id), '[]'::json)
    into v_questions from public.exam_questions where exam_id = st.id;

  return json_build_object(
    'attempt_id', t.id,
    'seconds_left', greatest(0, floor(extract(epoch from t.deadline - now())))::int,
    'time_limit_minutes', st.time_limit_minutes,
    'answers', t.answers,
    'questions', v_questions);
end $$;

create or replace function public.save_answers(p_token text, p_attempt bigint, p_answers jsonb)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; t public.exam_attempts;
begin
  a := public._auth(p_token);
  select * into t from public.exam_attempts where id = p_attempt and account_id = a.id;
  if not found then raise exception 'Attempt not found.' using errcode = 'P0001'; end if;
  if t.submitted_at is not null then raise exception 'This attempt was already submitted.' using errcode = 'P0001'; end if;
  if now() > t.deadline + interval '1 minute' then
    raise exception 'Time is up for this attempt.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then
    raise exception 'Bad answer data.' using errcode = 'P0001';
  end if;
  update public.exam_attempts set answers = p_answers where id = t.id;
  return json_build_object('ok', true, 'seconds_left', greatest(0, floor(extract(epoch from t.deadline - now())))::int);
end $$;

-- p_left: the page submitted it because the student left the exam tab.
create or replace function public.submit_exam(p_token text, p_attempt bigint, p_answers jsonb, p_left boolean default false)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; t public.exam_attempts; v_late boolean;
begin
  a := public._auth(p_token);
  select * into t from public.exam_attempts where id = p_attempt and account_id = a.id for update;
  if not found then raise exception 'Attempt not found.' using errcode = 'P0001'; end if;

  if t.submitted_at is null then
    -- Answers sent after the deadline (+2 min grace for slow connections) are ignored;
    -- the last autosaved answers are graded instead.
    v_late := now() > t.deadline + interval '2 minutes';
    if not v_late and p_answers is not null and jsonb_typeof(p_answers) = 'object'
       and length(p_answers::text) <= 20000 then
      update public.exam_attempts set answers = p_answers where id = t.id;
    end if;
    if coalesce(p_left, false) then
      update public.exam_attempts set left_page = true where id = t.id;
    end if;
    perform public._grade(t.id, v_late);
  end if;

  return public.review_attempt(p_token, p_attempt);
end $$;

create or replace function public.review_attempt(p_token text, p_attempt bigint)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; t public.exam_attempts; st public.exams; v_items json; v_show boolean;
begin
  a := public._auth(p_token);
  select * into t from public.exam_attempts
   where id = p_attempt and (account_id = a.id or a.role = 'admin');
  if not found or t.submitted_at is null then
    raise exception 'Attempt not found or not submitted yet.' using errcode = 'P0001';
  end if;
  st := public._exam(t.exam_id);
  v_show := st.show_review or a.role = 'admin';

  if v_show then
    select json_agg(json_build_object(
             'id', q.id, 'topic', q.topic, 'prompt', q.prompt, 'choices', q.choices, 'points', q.points,
             'answer', q.answer, 'explanation', q.explanation,
             'chosen', case when (t.answers ->> q.id::text) ~ '^[0-9]+$'
                            then (t.answers ->> q.id::text)::int end)
           order by q.topic, q.id)
      into v_items from public.exam_questions q where q.exam_id = t.exam_id;
  end if;

  return json_build_object('attempt_id', t.id, 'exam_id', t.exam_id, 'exam_title', st.title,
    'score', t.score, 'total', t.total,
    'topic_scores', t.topic_scores, 'late', t.late, 'left_page', t.left_page, 'submitted_at', t.submitted_at,
    'started_at', t.started_at, 'show_review', v_show, 'pass_percent', st.pass_percent, 'items', v_items);
end $$;

-- ---------------------------------------------------------------- admin
create or replace function public.admin_overview(p_token text, p_exam text default 'final')
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; st public.exams; v_students json; v_qstats json; v_exams json;
begin
  a := public._auth(p_token, 'admin');
  st := public._exam(p_exam);
  -- close every expired attempt so the numbers are current
  perform public._grade(id, true) from public.exam_attempts
    where submitted_at is null and now() > deadline + interval '2 minutes';

  select coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'subtitle', e.subtitle, 'exam_open', e.exam_open)
           order by e.sort, e.id), '[]'::json)
    into v_exams from public.exams e;

  select coalesce(json_agg(x order by x.role desc, x.username), '[]'::json) into v_students from (
    select acc.username, acc.full_name, acc.role, acc.must_change_password,
           (acc.locked_until is not null and acc.locked_until > now()) as locked,
           (select count(*) from public.exam_attempts e
             where e.account_id = acc.id and e.exam_id = st.id and e.submitted_at is not null) as attempts,
           (select max(e.score) from public.exam_attempts e where e.account_id = acc.id and e.exam_id = st.id) as best,
           (select e.score from public.exam_attempts e
             where e.account_id = acc.id and e.exam_id = st.id and e.submitted_at is not null
             order by e.submitted_at desc limit 1) as last_score,
           (select max(e.submitted_at) from public.exam_attempts e where e.account_id = acc.id and e.exam_id = st.id) as last_submitted,
           exists (select 1 from public.exam_attempts e
                    where e.account_id = acc.id and e.exam_id = st.id and e.submitted_at is null) as in_progress,
           exists (select 1 from public.exam_attempts e
                    where e.account_id = acc.id and e.exam_id = st.id and e.left_page) as left_page,
           (select coalesce(json_agg(json_build_object('id', e.id, 'score', e.score, 'total', e.total,
                     'topic_scores', e.topic_scores, 'started_at', e.started_at, 'submitted_at', e.submitted_at,
                     'late', e.late, 'left_page', e.left_page)
                     order by e.started_at), '[]'::json)
              from public.exam_attempts e where e.account_id = acc.id and e.exam_id = st.id) as history
      from public.accounts acc
  ) x;

  select coalesce(json_agg(y order by y.topic, y.id), '[]'::json) into v_qstats from (
    select q.id, q.topic, q.prompt,
           count(e.id) as answered,
           count(e.id) filter (where (e.answers ->> q.id::text) ~ '^[0-9]+$'
                                 and (e.answers ->> q.id::text)::int = q.answer) as correct
      from public.exam_questions q
      left join public.exam_attempts e on e.submitted_at is not null and e.exam_id = q.exam_id
     where q.exam_id = st.id
     group by q.id, q.topic, q.prompt
  ) y;

  return json_build_object('exam', row_to_json(st), 'settings', row_to_json(st), 'exams', v_exams,
    'students', v_students, 'question_stats', v_qstats,
    'question_count', (select count(*) from public.exam_questions where exam_id = st.id),
    'total_points', (select coalesce(sum(points), 0) from public.exam_questions where exam_id = st.id));
end $$;

create or replace function public.admin_update_settings(p_token text, p_exam text, p_open boolean, p_minutes int,
  p_max_attempts int, p_show_review boolean, p_pass_percent int default null, p_lock_tab boolean default null)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare st public.exams;
begin
  perform public._auth(p_token, 'admin');
  st := public._exam(p_exam);
  update public.exams
     set exam_open = coalesce(p_open, exam_open),
         time_limit_minutes = coalesce(p_minutes, time_limit_minutes),
         max_attempts = coalesce(p_max_attempts, max_attempts),
         show_review = coalesce(p_show_review, show_review),
         pass_percent = coalesce(p_pass_percent, pass_percent),
         lock_tab = coalesce(p_lock_tab, lock_tab)
   where id = st.id;
  return (select row_to_json(e) from public.exams e where id = st.id);
end $$;

create or replace function public.admin_reset_password(p_token text, p_username text, p_new_password text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_id bigint;
begin
  perform public._auth(p_token, 'admin');
  perform public._check_password(p_new_password);
  update public.accounts
     set password_hash = crypt(p_new_password, gen_salt('bf', 10)),
         must_change_password = true, failed_logins = 0, locked_until = null
   where username = lower(trim(p_username))
  returning id into v_id;
  if v_id is null then raise exception 'No account named %.', p_username using errcode = 'P0001'; end if;
  delete from public.sessions where account_id = v_id;
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_rename(p_token text, p_username text, p_full_name text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._auth(p_token, 'admin');
  update public.accounts set full_name = left(trim(coalesce(p_full_name, '')), 80)
   where username = lower(trim(p_username));
  if not found then raise exception 'No account named %.', p_username using errcode = 'P0001'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_create_account(p_token text, p_username text, p_full_name text, p_password text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._auth(p_token, 'admin');
  perform public._check_password(p_password);
  if exists (select 1 from public.accounts where username = lower(trim(p_username))) then
    raise exception 'That username is already taken.' using errcode = 'P0001';
  end if;
  if lower(trim(p_username)) !~ '^[a-z0-9_.-]{3,32}$' then
    raise exception 'Usernames use 3-32 lowercase letters, numbers, dots, dashes or underscores.' using errcode = 'P0001';
  end if;
  insert into public.accounts (username, full_name, role, password_hash, must_change_password)
  values (lower(trim(p_username)), left(trim(coalesce(p_full_name, '')), 80), 'student',
          crypt(p_password, gen_salt('bf', 10)), true);
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_delete_attempt(p_token text, p_attempt bigint)
returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._auth(p_token, 'admin');
  delete from public.exam_attempts where id = p_attempt;
  if not found then raise exception 'Attempt not found.' using errcode = 'P0001'; end if;
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- ID-only sign-in
-- Students sign in with just their ID number (it's a mock exam). Admins still need
-- their password: this returns need_password for them and never creates their session.
create or replace function public.login_id(p_username text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare a public.accounts; v_token text;
begin
  select * into a from public.accounts where username = lower(trim(coalesce(p_username, '')));
  if not found then
    perform pg_sleep(0.3);
    return json_build_object('ok', false, 'error', 'No student with that ID number. Check it and try again.');
  end if;
  if a.role <> 'student' then
    return json_build_object('ok', false, 'need_password', true);
  end if;

  update public.accounts set must_change_password = false, failed_logins = 0, locked_until = null where id = a.id;
  delete from public.sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.sessions (token_hash, account_id, expires_at)
  values (digest(v_token, 'sha256'), a.id, now() + interval '12 hours');

  return json_build_object('ok', true, 'token', v_token, 'username', a.username,
    'full_name', a.full_name, 'role', a.role, 'must_change_password', false);
end $$;

-- ---------------------------------------------------------------- permissions
-- Supabase grants EXECUTE on new public functions to anon by default. The
-- helpers must never be callable from the site, so take that away from them.
revoke execute on function
  public._auth(text, text),
  public._grade(bigint, boolean),
  public._close_expired(bigint),
  public._check_password(text),
  public._exam(text)
from public, anon, authenticated;

-- The site's API: callable with the public (anon/publishable) key only.
revoke execute on function
  public.login(text, text),
  public.login_id(text),
  public.logout(text),
  public.me(text),
  public.change_password(text, text, text),
  public.exam_list(text),
  public.exam_status(text, text),
  public.start_exam(text, text),
  public.save_answers(text, bigint, jsonb),
  public.submit_exam(text, bigint, jsonb, boolean),
  public.review_attempt(text, bigint),
  public.admin_overview(text, text),
  public.admin_update_settings(text, text, boolean, int, int, boolean, int, boolean),
  public.admin_reset_password(text, text, text),
  public.admin_rename(text, text, text),
  public.admin_create_account(text, text, text, text),
  public.admin_delete_attempt(text, bigint)
from public, authenticated;

grant execute on function
  public.login(text, text),
  public.login_id(text),
  public.logout(text),
  public.me(text),
  public.change_password(text, text, text),
  public.exam_list(text),
  public.exam_status(text, text),
  public.start_exam(text, text),
  public.save_answers(text, bigint, jsonb),
  public.submit_exam(text, bigint, jsonb, boolean),
  public.review_attempt(text, bigint),
  public.admin_overview(text, text),
  public.admin_update_settings(text, text, boolean, int, int, boolean, int, boolean),
  public.admin_reset_password(text, text, text),
  public.admin_rename(text, text, text),
  public.admin_create_account(text, text, text, text),
  public.admin_delete_attempt(text, bigint)
to anon;
