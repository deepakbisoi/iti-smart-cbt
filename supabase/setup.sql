-- ITI SMART CBT : complete database setup
-- Paste this WHOLE file into Supabase > SQL Editor and press Run.
-- Safe to run more than once. It keeps your existing rows.
-- NOTE: it replaces all security policies on the app tables with the ones below.
-- It runs in one transaction: if anything fails, nothing is changed.

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- 1. Tables (created only if missing) --------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'student',
  trade text
);
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  trade text, year text, subject text,
  duration_minutes integer not null default 60
);
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  question_text text not null,
  options jsonb not null,
  correct_option text not null
);
create table if not exists public.exam_access_codes (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  code_hash text not null
);
create table if not exists public.exam_questions (
  exam_id uuid not null references public.exams(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  sort_order integer not null default 1,
  primary key (exam_id, question_id)
);
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade
);
create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id)
);

-- 2. Remove old policies (re-created in section 6) -------------------------
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
    where schemaname='public' and tablename in
      ('profiles','exams','questions','exam_access_codes','exam_questions','attempts','attempt_answers','proctor_events')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- 3. Add any missing columns -----------------------------------------------
alter table public.profiles
  add column if not exists full_name text,
  add column if not exists role text default 'student',
  add column if not exists trade text,
  add column if not exists student_code text,
  add column if not exists created_at timestamptz default now();
alter table public.exams
  add column if not exists trade text,
  add column if not exists year text,
  add column if not exists subject text,
  add column if not exists duration_minutes integer default 60,
  add column if not exists total_questions integer default 0,
  add column if not exists marks_per_question numeric default 1,
  add column if not exists negative_marks numeric default 0,
  add column if not exists is_published boolean default false,
  add column if not exists show_review boolean not null default false,
  add column if not exists created_at timestamptz default now();
alter table public.questions
  add column if not exists approval_status text default 'approved',
  add column if not exists section text,
  add column if not exists image_url text,
  add column if not exists explanation text,
  add column if not exists created_at timestamptz default now();
alter table public.exam_access_codes
  add column if not exists is_active boolean default true,
  add column if not exists expires_at timestamptz,
  add column if not exists used_count integer default 0,
  add column if not exists max_uses integer default 100,
  add column if not exists label text,
  add column if not exists created_at timestamptz default now();
alter table public.exam_questions
  add column if not exists sort_order integer default 1;
alter table public.attempts
  add column if not exists status text default 'in_progress',
  add column if not exists total_questions integer default 0,
  add column if not exists started_at timestamptz default now(),
  add column if not exists ends_at timestamptz,
  add column if not exists submitted_at timestamptz,
  add column if not exists score numeric,
  add column if not exists correct_count integer,
  add column if not exists wrong_count integer,
  add column if not exists unanswered_count integer,
  add column if not exists percentage numeric,
  add column if not exists draft_answers jsonb not null default '{}'::jsonb;
alter table public.attempt_answers
  add column if not exists selected_option text,
  add column if not exists is_correct boolean default false,
  add column if not exists marks_awarded numeric default 0;

alter table public.exams
  add column if not exists kind text not null default 'official',
  add column if not exists owner_id uuid,
  add column if not exists proctor_camera boolean not null default false,
  add column if not exists proctor_mic boolean not null default false,
  add column if not exists max_warnings integer not null default 3;
alter table public.questions
  add column if not exists year integer,
  add column if not exists module text,
  add column if not exists practice_ok boolean not null default true;
alter table public.attempts
  add column if not exists warnings integer not null default 0,
  add column if not exists terminated_reason text;
create table if not exists public.proctor_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);

-- 4. Make older column types and rules compatible --------------------------
do $$
declare r record; c record;
begin
  for r in
    select col.table_name t, col.column_name n, col.data_type d, col.column_default def
    from information_schema.columns col
    join (values ('profiles','role'),('profiles','trade'),('exams','trade'),('exams','year'),
                 ('exams','subject'),('questions','approval_status'),('questions','correct_option'),
                 ('attempts','status'),('attempt_answers','selected_option')) w(t,n)
      on w.t=col.table_name and w.n=col.column_name
    where col.table_schema='public'
  loop
    -- drop CHECK rules on these columns (the app controls the values)
    for c in
      select con.conname from pg_constraint con
      join pg_attribute a on a.attrelid=con.conrelid and a.attnum=any(con.conkey)
      where con.contype='c' and con.conrelid=format('public.%I',r.t)::regclass and a.attname=r.n
    loop
      execute format('alter table public.%I drop constraint if exists %I', r.t, c.conname);
    end loop;
    if r.d not in ('text','character varying') then
      execute format('alter table public.%I alter column %I drop default', r.t, r.n);
      execute format('alter table public.%I alter column %I type text using %I::text', r.t, r.n, r.n);
    end if;
  end loop;

  if exists (select 1 from information_schema.columns where table_schema='public'
             and table_name='questions' and column_name='options' and data_type='json') then
    alter table public.questions alter column options type jsonb using options::jsonb;
  end if;

  -- default ids
  for r in select table_name t from information_schema.columns
    where table_schema='public' and column_name='id' and data_type='uuid' and column_default is null
      and table_name in ('exams','questions','exam_access_codes','exam_questions','attempts','attempt_answers')
  loop
    execute format('alter table public.%I alter column id set default gen_random_uuid()', r.t);
  end loop;
end $$;

alter table public.profiles alter column role set default 'student';
alter table public.attempts alter column status set default 'in_progress';
alter table public.attempts alter column started_at set default now();
alter table public.questions alter column approval_status set default 'approved';
alter table public.exams alter column total_questions set default 0;

-- Extra columns from an older design must not block saving
do $$
declare r record;
begin
  for r in
    select col.table_name t, col.column_name n, col.data_type d
    from information_schema.columns col
    where col.table_schema='public' and col.is_nullable='NO' and col.column_default is null
      and col.is_identity='NO'
      and col.table_name in ('profiles','exams','questions','exam_access_codes','exam_questions','attempts','attempt_answers')
      and col.column_name not in ('id','exam_id','question_id','student_id','attempt_id','full_name','role',
        'title','question_text','options','correct_option','code_hash')
      and not exists (
        select 1 from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey)
        where i.indisprimary and i.indrelid=format('public.%I',col.table_name)::regclass and a.attname=col.column_name)
  loop
    if r.d='uuid' and r.n in ('created_by','instructor_id','owner_id','created_by_id') then
      execute format('alter table public.%I alter column %I set default auth.uid()', r.t, r.n);
    else
      execute format('alter table public.%I alter column %I drop not null', r.t, r.n);
      raise notice 'Made optional: %.%', r.t, r.n;
    end if;
  end loop;
end $$;

create unique index if not exists attempt_answers_attempt_question_uq on public.attempt_answers(attempt_id, question_id);
create unique index if not exists exam_questions_exam_question_uq on public.exam_questions(exam_id, question_id);
create index if not exists attempts_student_exam_idx on public.attempts(student_id, exam_id);

-- 5. Admin check ------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

-- 6. Row Level Security -----------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','exams','questions','exam_access_codes','exam_questions','attempts','attempt_answers','proctor_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());
create policy own_attempts on public.attempts for select to authenticated using (student_id = auth.uid());
create policy visible_exams on public.exams for select to authenticated using (
  (is_published = true and kind = 'official') or owner_id = auth.uid() or exists (select 1 from public.attempts a where a.exam_id = exams.id and a.student_id = auth.uid()));

-- 7. Exam functions ---------------------------------------------------------
drop function if exists public.start_exam(uuid, text);
drop function if exists public.get_attempt_questions(uuid);
drop function if exists public.submit_exam_attempt(uuid, jsonb);

-- internal: score an attempt from its saved answers
create or replace function public._finalize_attempt(p_attempt_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.attempts%rowtype; v_marks numeric; v_neg numeric; r record; v_choice text; v_ok boolean;
  v_total int := 0; v_correct int := 0; v_wrong int := 0; v_blank int := 0; v_score numeric := 0;
begin
  select * into a from public.attempts where id = p_attempt_id for update;
  if not found or a.status <> 'in_progress' then return; end if;
  select coalesce(marks_per_question,1), coalesce(negative_marks,0) into v_marks, v_neg
    from public.exams where id = a.exam_id;
  for r in
    select q.id, q.correct_option from public.exam_questions eq
    join public.questions q on q.id = eq.question_id
    where eq.exam_id = a.exam_id and q.approval_status = 'approved'
  loop
    v_total := v_total + 1;
    v_choice := lower(nullif(a.draft_answers ->> r.id::text, ''));
    v_ok := coalesce(v_choice = lower(r.correct_option), false);
    if v_choice is null then v_blank := v_blank + 1;
    elsif v_ok then v_correct := v_correct + 1; v_score := v_score + v_marks;
    else v_wrong := v_wrong + 1; v_score := v_score - v_neg;
    end if;
    insert into public.attempt_answers(attempt_id, question_id, selected_option, is_correct, marks_awarded)
    values (a.id, r.id, v_choice, v_ok,
      case when v_choice is null then 0 when v_ok then v_marks else -v_neg end)
    on conflict (attempt_id, question_id) do update set
      selected_option = excluded.selected_option, is_correct = excluded.is_correct, marks_awarded = excluded.marks_awarded;
  end loop;
  update public.attempts set
    status = 'submitted', submitted_at = least(now(), coalesce(ends_at, now())),
    total_questions = v_total, score = greatest(v_score, 0),
    correct_count = v_correct, wrong_count = v_wrong, unanswered_count = v_blank,
    percentage = coalesce(round(greatest(v_score,0) / nullif(v_total * v_marks, 0) * 100, 2), 0)
  where id = a.id;
end $$;

-- close attempts whose time is over (own attempts; admin closes all)
create or replace function public.finalize_expired() returns void
language plpgsql security definer set search_path = public as $$
declare r record; v_admin boolean := public.is_admin();
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  for r in select id from public.attempts
    where status = 'in_progress' and (ends_at is null or ends_at < now() - interval '60 seconds')
      and (v_admin or student_id = auth.uid())
  loop perform public._finalize_attempt(r.id); end loop;
end $$;

create function public.start_exam(p_exam_id uuid, p_code text default '') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user uuid := auth.uid(); v_exam public.exams%rowtype; v_code uuid;
  a public.attempts%rowtype; v_count int;
begin
  if v_user is null then raise exception 'Please log in first'; end if;
  if not exists (select 1 from public.profiles where id = v_user and role = 'student') then
    raise exception 'Only a student account can take an examination';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_user::text || p_exam_id::text));

  select * into a from public.attempts where exam_id = p_exam_id and student_id = v_user
    order by (status = 'in_progress') asc, started_at desc limit 1;
  if found then
    if a.status <> 'in_progress' then raise exception 'You have already submitted this examination'; end if;
    if a.ends_at is null or a.ends_at <= now() then
      perform public._finalize_attempt(a.id);
      return jsonb_build_object('attempt_id', a.id, 'finished', true);
    end if;
    return jsonb_build_object('attempt_id', a.id, 'ends_at', a.ends_at, 'server_now', now(),
      'answers', a.draft_answers, 'finished', false);
  end if;

  select * into v_exam from public.exams where id = p_exam_id and is_published = true and kind = 'official';
  if not found then raise exception 'This examination is not published'; end if;

  select id into v_code from public.exam_access_codes
  where exam_id = p_exam_id and coalesce(is_active, true)
    and code_hash = encode(extensions.digest(upper(trim(coalesce(p_code,''))), 'sha256'), 'hex')
    and (expires_at is null or expires_at > now())
    and coalesce(used_count,0) < coalesce(max_uses,100)
  limit 1 for update;
  if v_code is null then raise exception 'Invalid or expired examination code'; end if;

  select count(*) into v_count from public.exam_questions eq
    join public.questions q on q.id = eq.question_id
    where eq.exam_id = p_exam_id and q.approval_status = 'approved';
  if v_count = 0 then raise exception 'No approved questions in this examination'; end if;

  insert into public.attempts(exam_id, student_id, total_questions, status, started_at, ends_at)
  values (p_exam_id, v_user, v_count, 'in_progress', now(), now() + make_interval(mins => v_exam.duration_minutes))
  returning * into a;
  update public.exam_access_codes set used_count = coalesce(used_count,0) + 1 where id = v_code;
  return jsonb_build_object('attempt_id', a.id, 'ends_at', a.ends_at, 'server_now', now(),
    'answers', a.draft_answers, 'finished', false);
end $$;

create function public.get_attempt_questions(p_attempt_id uuid)
returns table(id uuid, question_text text, options jsonb, sort_order integer, section text, image_url text)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.attempts a where a.id = p_attempt_id and a.student_id = auth.uid()
    and a.status = 'in_progress' and a.ends_at > now()) then
    raise exception 'Attempt not found, expired or not authorised';
  end if;
  return query
    select q.id, q.question_text::text, q.options, eq.sort_order::integer, q.section::text, q.image_url::text
    from public.attempts a
    join public.exam_questions eq on eq.exam_id = a.exam_id
    join public.questions q on q.id = eq.question_id
    where a.id = p_attempt_id and q.approval_status = 'approved'
    order by eq.sort_order;
end $$;

create or replace function public.save_answers(p_attempt_id uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.attempts set draft_answers = coalesce(p_answers, '{}'::jsonb)
  where id = p_attempt_id and student_id = auth.uid() and status = 'in_progress'
    and ends_at > now() - interval '15 seconds';
  if not found then raise exception 'Answers can no longer be saved'; end if;
end $$;

create function public.submit_exam_attempt(p_attempt_id uuid, p_answers jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.attempts%rowtype;
begin
  select * into a from public.attempts where id = p_attempt_id and student_id = auth.uid() for update;
  if not found then raise exception 'Attempt not found'; end if;
  if a.status = 'in_progress' then
    -- answers arriving more than 60 seconds late are ignored; saved answers count
    if p_answers is not null and a.ends_at > now() - interval '60 seconds' then
      update public.attempts set draft_answers = p_answers where id = a.id;
    end if;
    perform public._finalize_attempt(a.id);
  end if;
  return a.id;
end $$;

create or replace function public.get_attempt_review(p_attempt_id uuid)
returns table(sort_order integer, question_text text, options jsonb, image_url text,
  selected_option text, correct_option text, explanation text)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.attempts a join public.exams e on e.id = a.exam_id
    where a.id = p_attempt_id and a.status <> 'in_progress'
      and (public.is_admin() or (a.student_id = auth.uid() and e.show_review))
  ) then return; end if;
  return query
    select eq.sort_order::integer, q.question_text::text, q.options, q.image_url::text,
      aa.selected_option::text, lower(q.correct_option)::text, q.explanation::text
    from public.attempts a
    join public.attempt_answers aa on aa.attempt_id = a.id
    join public.questions q on q.id = aa.question_id
    join public.exam_questions eq on eq.exam_id = a.exam_id and eq.question_id = q.id
    where a.id = p_attempt_id order by eq.sort_order;
end $$;

-- warnings from exam monitoring; the server counts them and ends the attempt at the limit
create or replace function public.log_violation(p_attempt_id uuid, p_kind text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.attempts%rowtype; v_max int; v_end boolean;
begin
  select * into a from public.attempts where id = p_attempt_id and student_id = auth.uid() for update;
  if not found then raise exception 'Attempt not found'; end if;
  select max_warnings into v_max from public.exams
    where id = a.exam_id and (proctor_camera or proctor_mic) and kind = 'official';
  if v_max is null then raise exception 'This examination is not monitored'; end if;
  if a.status <> 'in_progress' then
    return jsonb_build_object('warnings', a.warnings, 'max', v_max, 'terminated', a.terminated_reason is not null);
  end if;
  if p_kind not in ('tab_switch','fullscreen_exit','no_face','multiple_faces','movement','camera_off','talking') then
    raise exception 'Unknown warning type';
  end if;
  insert into public.proctor_events(attempt_id, kind) values (a.id, p_kind);
  v_end := a.warnings + 1 >= v_max;
  update public.attempts set warnings = warnings + 1,
    terminated_reason = case when v_end then p_kind else terminated_reason end,
    draft_answers = case when p_answers is not null and ends_at > now() - interval '15 seconds' then p_answers else draft_answers end
  where id = a.id;
  if v_end then perform public._finalize_attempt(a.id); end if;
  return jsonb_build_object('warnings', a.warnings + 1, 'max', v_max, 'terminated', v_end);
end $$;

-- true when a question is in a published official exam: it is then hidden from practice
create or replace function public._in_live_exam(p_question_id uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.exam_questions eq join public.exams e on e.id = eq.exam_id
   where eq.question_id = p_question_id and e.kind = 'official' and e.is_published) $$;
revoke all on function public._in_live_exam(uuid) from public, anon, authenticated;

-- self practice: students see only module names and counts, never the answers in advance
create or replace function public.practice_catalog()
returns table(year integer, section text, module text, available integer)
language sql stable security definer set search_path = public as $$
  select q.year::integer, q.section::text, q.module::text, count(*)::integer from public.questions q
  where auth.uid() is not null and q.approval_status = 'approved' and q.practice_ok and not public._in_live_exam(q.id)
    and q.module is not null and q.section is not null
  group by 1,2,3 order by 1,2,3 $$;

-- p_parts: [{"modules": ["..."], "count": 10}, ...]
create or replace function public.start_practice(p_title text, p_parts jsonb, p_minutes int, p_marks numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_exam uuid; part jsonb; r record; n int := 0;
begin
  if not exists (select 1 from public.profiles where id = v_user and role = 'student') then
    raise exception 'Only a student account can practise';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 180 or p_marks not in (1, 2)
     or jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) > 20 then
    raise exception 'Invalid practice settings';
  end if;
  perform pg_advisory_xact_lock(hashtext('practice' || v_user::text));
  if (select count(*) from public.exams where owner_id = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Daily practice limit reached. Please try again tomorrow.';
  end if;
  insert into public.exams(title, trade, subject, duration_minutes, marks_per_question, negative_marks,
    is_published, show_review, kind, owner_id, created_at)
  values (left(coalesce(nullif(trim(p_title),''),'Practice test'), 120), 'Turner', 'Practice', p_minutes, p_marks, 0,
    false, true, 'practice', v_user, now()) returning id into v_exam;
  for part in select * from jsonb_array_elements(p_parts) loop
    for r in select q.id from public.questions q
      where q.approval_status = 'approved' and q.practice_ok and not public._in_live_exam(q.id)
        and q.module in (select jsonb_array_elements_text(part->'modules'))
        and not exists (select 1 from public.exam_questions eq where eq.exam_id = v_exam and eq.question_id = q.id)
      order by random() limit least(greatest(coalesce((part->>'count')::int, 0), 0), 150)
    loop
      n := n + 1; exit when n > 150;
      insert into public.exam_questions(exam_id, question_id, sort_order) values (v_exam, r.id, n);
    end loop;
  end loop;
  if n = 0 then raise exception 'No practice questions are available for this choice'; end if;
  n := least(n, 150);
  update public.exams set total_questions = n where id = v_exam;
  insert into public.attempts(exam_id, student_id, total_questions, status, started_at, ends_at)
  values (v_exam, v_user, n, 'in_progress', now(), now() + make_interval(mins => p_minutes));
  return v_exam;
end $$;

create or replace function public.admin_purge_student(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if not exists (select 1 from public.profiles where id = p_id and role = 'student') then raise exception 'Student not found'; end if;
  delete from public.proctor_events where attempt_id in (select id from public.attempts where student_id = p_id);
  delete from public.attempt_answers where attempt_id in (select id from public.attempts where student_id = p_id);
  delete from public.attempts where student_id = p_id;
  delete from public.exam_questions where exam_id in (select id from public.exams where owner_id = p_id);
  delete from public.exams where owner_id = p_id;
  delete from public.profiles where id = p_id;
end $$;

-- 8. Admin functions --------------------------------------------------------
create or replace function public.admin_set_exam_questions(p_exam_id uuid, p_question_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int := coalesce(array_length(p_question_ids, 1), 0);
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if exists (select 1 from public.attempts where exam_id = p_exam_id) then
    raise exception 'Students have already attempted this exam. Create a new exam, or delete its attempts first.';
  end if;
  delete from public.exam_questions where exam_id = p_exam_id;
  insert into public.exam_questions(exam_id, question_id, sort_order)
    select p_exam_id, x.id, x.ord::int from unnest(p_question_ids) with ordinality as x(id, ord);
  update public.exams set total_questions = n, is_published = (is_published and n > 0) where id = p_exam_id;
  return n;
end $$;

create or replace function public.admin_create_code(p_exam_id uuid, p_code text, p_max_uses int, p_expires_at timestamptz)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_code text := upper(trim(p_code)); v_hash text;
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  if length(v_code) < 4 then raise exception 'Code must have at least 4 characters'; end if;
  v_hash := encode(extensions.digest(v_code, 'sha256'), 'hex');
  update public.exam_access_codes set is_active = true, max_uses = p_max_uses, expires_at = p_expires_at, used_count = 0
    where exam_id = p_exam_id and code_hash = v_hash;
  if not found then
    insert into public.exam_access_codes(exam_id, code_hash, is_active, max_uses, used_count, expires_at, label)
    values (p_exam_id, v_hash, true, p_max_uses, 0, p_expires_at, left(v_code, 2) || '****');
  end if;
end $$;

create or replace function public.admin_delete_attempt(p_attempt_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  delete from public.attempt_answers where attempt_id = p_attempt_id;
  delete from public.attempts where id = p_attempt_id;
end $$;

create or replace function public.admin_delete_exam(p_exam_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin only'; end if;
  delete from public.attempt_answers where attempt_id in (select id from public.attempts where exam_id = p_exam_id);
  delete from public.attempts where exam_id = p_exam_id;
  delete from public.exam_questions where exam_id = p_exam_id;
  delete from public.exam_access_codes where exam_id = p_exam_id;
  delete from public.exams where id = p_exam_id;
end $$;

-- 9. Who may call the functions ---------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'is_admin()','finalize_expired()','start_exam(uuid,text)','get_attempt_questions(uuid)',
    'save_answers(uuid,jsonb)','submit_exam_attempt(uuid,jsonb)','get_attempt_review(uuid)',
    'admin_set_exam_questions(uuid,uuid[])','admin_create_code(uuid,text,int,timestamptz)',
    'admin_delete_attempt(uuid)','admin_delete_exam(uuid)','log_violation(uuid,text,jsonb)',
    'practice_catalog()','start_practice(text,jsonb,int,numeric)','admin_purge_student(uuid)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public._finalize_attempt(uuid) from public, anon, authenticated;
end $$;

-- 10. Picture storage for image-based questions -----------------------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('question-images','question-images',true)
      on conflict (id) do nothing;
    execute 'drop policy if exists question_images_admin on storage.objects';
    execute 'create policy question_images_admin on storage.objects for all to authenticated
      using (bucket_id = ''question-images'' and public.is_admin())
      with check (bucket_id = ''question-images'' and public.is_admin())';
  end if;
exception when others then
  raise notice 'Picture storage was not set up (%). Create a public bucket named question-images by hand.', sqlerrm;
end $$;

notify pgrst, 'reload schema';
commit;

-- FIRST ADMIN (only if you do not have one yet): create the user in
-- Authentication > Users, then run these lines with your email:
--
-- insert into public.profiles (id, full_name, role)
-- select id, 'Dipak Bisoi', 'admin' from auth.users where email = 'YOUR-EMAIL'
-- on conflict (id) do update set role = 'admin';
