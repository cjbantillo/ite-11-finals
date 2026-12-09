-- Setup check. Paste into the Supabase SQL Editor and run.
-- Read-only: it changes nothing. Every row should say OK.
-- A row that says MISSING tells you which file to run.
-- If it stops with  relation "public.exams" does not exist , run supabase/schema.sql first.

with exp(exam_id, title, want_q, want_pts, file) as (values
  ('final',  'Final Mock Exam',          100, 200, 'private/questions.sql'),
  ('worded', 'Word Problems Mock Exam',   20, 100, 'private/questions-worded.sql'),
  ('quiz8',  'Summative Quiz: Topic 8',   25, 100, 'private/questions-quiz8.sql')
),
checks(sort, item, ok, fix) as (
  -- schema.sql
  select 1, 'table exams', to_regclass('public.exams') is not null, 'supabase/schema.sql'
  union all
  select 2, 'column exam_attempts.left_page',
         exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'exam_attempts' and column_name = 'left_page'),
         'supabase/schema.sql'
  union all
  select 3, 'function ' || f,
         exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.oid::regprocedure::text = f),
         'supabase/schema.sql'
    from unnest(array[
      'exam_status(text,text)',
      'start_exam(text,text)',
      'submit_exam(text,bigint,jsonb,boolean)',
      'admin_overview(text,text)',
      'admin_update_settings(text,text,boolean,integer,integer,boolean,integer,boolean)'
    ]) f
  union all
  select 4, 'old function versions removed',
         not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.oid::regprocedure::text in (
                        'exam_status(text)', 'start_exam(text)', 'submit_exam(text,bigint,jsonb)',
                        'admin_overview(text)', 'admin_update_settings(text,boolean,integer,integer,boolean,integer)')),
         'supabase/schema.sql'
  union all
  -- one row per exam: does it exist, and are its questions loaded?
  select 5, 'exam "' || x.exam_id || '" exists',
         exists (select 1 from public.exams e where e.id = x.exam_id),
         'supabase/schema.sql'
    from exp x
  union all
  select 6, 'exam "' || x.exam_id || '" questions: '
            || coalesce(q.n, 0) || '/' || x.want_q || ', points: ' || coalesce(q.pts, 0) || '/' || x.want_pts,
         coalesce(q.n, 0) = x.want_q and coalesce(q.pts, 0) = x.want_pts,
         x.file
    from exp x
    left join (select exam_id, count(*) n, sum(points) pts from public.exam_questions group by exam_id) q
      on q.exam_id = x.exam_id
  union all
  select 7, 'accounts loaded (' || (select count(*) from public.accounts where role = 'student') || ' students, '
            || (select count(*) from public.accounts where role = 'admin') || ' admin)',
         exists (select 1 from public.accounts where role = 'admin')
           and exists (select 1 from public.accounts where role = 'student'),
         'private/seed_accounts.sql'
)
select case when ok then 'OK' else 'MISSING' end as status,
       item,
       case when ok then '' else 'run ' || fix end as fix
  from checks
 order by ok, sort, item;
