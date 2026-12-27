-- Turnin 03: assignments, quiz questions/keys, test cases

create table if not exists turnin.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references turnin.courses(id) on delete cascade,
  kind text not null check (kind in ('written','file','code','quiz')),
  title text not null check (char_length(title) between 1 and 200),
  instructions text not null default '' check (char_length(instructions) <= 20000),
  points numeric not null default 100 check (points >= 0 and points <= 10000),
  due_at timestamptz,
  publish_at timestamptz,
  status text not null default 'draft' check (status in ('draft','scheduled','published','closed')),
  late_policy jsonb not null default '{"allow_late":false,"penalty_per_day":0,"cutoff_at":null}'::jsonb,
  allow_resubmit boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  rubric jsonb not null default '[]'::jsonb,
  starter_files jsonb not null default '{}'::jsonb,
  created_by uuid not null references turnin.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  closed_at timestamptz,
  similarity_queued_at timestamp with time zone,
  check (jsonb_typeof(late_policy) = 'object' and jsonb_typeof(settings) = 'object' and jsonb_typeof(rubric) = 'array' and jsonb_typeof(starter_files) = 'object'),
  check (pg_column_size(settings) < 20000 and pg_column_size(rubric) < 20000 and pg_column_size(starter_files) < 400000),
  check (status <> 'scheduled' or publish_at is not null)
);
create index if not exists assignments_course_idx on turnin.assignments (course_id, status, due_at);
alter table turnin.assignments enable row level security;

create table if not exists turnin.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  ord int not null,
  kind text not null check (kind in ('mcq','multi','short')),
  prompt text not null check (char_length(prompt) between 1 and 4000),
  options jsonb not null default '[]'::jsonb,
  points numeric not null default 1 check (points > 0 and points <= 1000),
  unique (assignment_id, ord)
);
alter table turnin.quiz_questions enable row level security;

create table if not exists turnin.quiz_keys (
  question_id uuid primary key references turnin.quiz_questions(id) on delete cascade,
  answer jsonb not null,
  explanation text not null default '' check (char_length(explanation) <= 4000)
);
alter table turnin.quiz_keys enable row level security;

create table if not exists turnin.test_cases (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  ord int not null,
  name text not null check (char_length(name) between 1 and 120),
  stdin text not null default '' check (octet_length(stdin) <= 65536),
  expected_stdout text not null default '' check (octet_length(expected_stdout) <= 65536),
  is_hidden boolean not null default false,
  points numeric not null default 1 check (points >= 0 and points <= 1000),
  compare text not null default 'trim' check (compare in ('exact','trim','tokens')),
  unique (assignment_id, ord)
);
alter table turnin.test_cases enable row level security;

-- ---------------------------------------------------------------------------
-- Deadline / cutoff helpers
-- ---------------------------------------------------------------------------
-- Last instant at which `p_student` may still change / submit. 'infinity' when no deadline binds.
create or replace function turnin_private.effective_cutoff(p_assignment uuid, p_student uuid default null)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare a turnin.assignments; v_base timestamptz; v_re timestamptz;
begin
  select * into a from turnin.assignments where id = p_assignment;
  if not found then return '-infinity'::timestamptz; end if;
  v_base := case when a.due_at is null then 'infinity'::timestamptz
                 when not coalesce((a.late_policy ->> 'allow_late')::boolean, false) then a.due_at
                 else coalesce(nullif(a.late_policy ->> 'cutoff_at', '')::timestamptz, 'infinity'::timestamptz) end;
  select s.reopened_until into v_re from turnin.submissions s where s.assignment_id = a.id and s.student_id = p_student;
  return greatest(v_base, coalesce(v_re, '-infinity'::timestamptz));
end $$;

create or replace function turnin_private.assignment_row(p_id uuid)
returns turnin.assignments language plpgsql stable security definer set search_path = '' as $$
declare a turnin.assignments;
begin
  select * into a from turnin.assignments where id = p_id;
  if not found then raise exception 'not_found'; end if;
  return a;
end $$;

-- ---------------------------------------------------------------------------
-- Guard trigger: state machine, validation, kind immutability
-- ---------------------------------------------------------------------------
create or replace function turnin_private.assignments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_cutoff timestamptz; v_pen numeric;
begin
  if tg_op = 'UPDATE' then
    if new.kind <> old.kind or new.course_id <> old.course_id then raise exception 'immutable_field'; end if;
    if new.status <> old.status and not (
         (old.status = 'draft' and new.status in ('scheduled','published'))
      or (old.status = 'scheduled' and new.status in ('draft','published'))
      or (old.status = 'published' and new.status = 'closed')
      or (old.status = 'closed' and new.status = 'published')) then
      raise exception 'invalid_state';
    end if;
  end if;
  if new.late_policy ? 'penalty_per_day' then
    v_pen := (new.late_policy ->> 'penalty_per_day')::numeric;
    if v_pen < 0 or v_pen > 100 then raise exception 'invalid_input'; end if;
  end if;
  if coalesce(nullif(new.late_policy ->> 'cutoff_at', ''), '') <> '' and new.due_at is not null then
    v_cutoff := (new.late_policy ->> 'cutoff_at')::timestamptz;
    if v_cutoff < new.due_at then raise exception 'invalid_input'; end if;
  end if;
  if new.status in ('scheduled','published') and new.kind = 'quiz'
     and not exists (select 1 from turnin.quiz_questions q where q.assignment_id = new.id) then
    raise exception 'quiz_needs_questions';
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := coalesce(new.published_at, now());
  end if;
  if new.status = 'closed' and (tg_op = 'INSERT' or old.status <> 'closed') then new.closed_at := now(); end if;
  if tg_op = 'UPDATE' and new.status = 'published' and old.status = 'closed' then new.closed_at := null; end if;
  new.updated_at := now();
  return new;
exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_input';
end $$;
drop trigger if exists t10_assignments_guard on turnin.assignments;
create trigger t10_assignments_guard before insert or update on turnin.assignments
  for each row execute function turnin_private.assignments_guard();

-- Fan-out: published / due date changed
create or replace function turnin_private.assignments_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c turnin.courses;
begin
  select * into c from turnin.courses where id = new.course_id;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status in ('draft','scheduled')) then
    perform turnin_private.notify_course_students(new.course_id, 'assignment_published', 'New assignment: ' || new.title,
      c.code || case when new.due_at is not null then ' - due ' || to_char(new.due_at at time zone 'UTC', 'DD Mon HH24:MI "UTC"') else '' end,
      jsonb_build_object('type','assignment','id',new.id,'course_id',new.course_id));
  elsif tg_op = 'UPDATE' and new.status = 'published' and new.due_at is distinct from old.due_at then
    perform turnin_private.notify_course_students(new.course_id, 'assignment_due_changed', 'Deadline changed: ' || new.title,
      c.code || case when new.due_at is not null then ' - now due ' || to_char(new.due_at at time zone 'UTC', 'DD Mon HH24:MI "UTC"') else ' - no deadline' end,
      jsonb_build_object('type','assignment','id',new.id,'course_id',new.course_id));
  end if;
  return null;
end $$;
drop trigger if exists t90_assignments_notify on turnin.assignments;
create trigger t90_assignments_notify after insert or update on turnin.assignments
  for each row execute function turnin_private.assignments_notify();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function turnin_private.parse_ts(p jsonb, k text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
begin
  if not (p ? k) or jsonb_typeof(p -> k) = 'null' then return null; end if;
  return (p ->> k)::timestamptz;
exception when others then raise exception 'invalid_input';
end $$;

create or replace function turnin_private.check_files_size(p jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare t bigint;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'invalid_input'; end if;
  select coalesce(sum(octet_length(value #>> '{}')), 0) into t from jsonb_each(p) where jsonb_typeof(value) = 'string';
  if t > 262144 or (select count(*) from jsonb_each(p) where jsonb_typeof(value) <> 'string') > 0 or (select count(*) from jsonb_object_keys(p)) > 20 then raise exception 'invalid_input'; end if;
end $$;

create or replace function turnin.create_assignment(p_course uuid, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); v_id uuid; p jsonb := p_payload; c turnin.courses; v_status text; k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('kind','title','instructions','points','due_at','publish_at','late_policy','allow_resubmit','settings','rubric','starter_files','attachment_ids','status') then raise exception 'invalid_input'; end if;
  end loop;
  c := turnin_private.course_row(p_course);
  if c.archived then raise exception 'course_archived'; end if;
  v_status := coalesce(p ->> 'status', 'draft');
  if v_status not in ('draft','scheduled','published') then raise exception 'invalid_input'; end if;
  if p ? 'starter_files' then perform turnin_private.check_files_size(p -> 'starter_files'); end if;
  insert into turnin.assignments (course_id, kind, title, instructions, points, due_at, publish_at, status, late_policy, allow_resubmit, settings, rubric, starter_files, created_by)
  values (p_course, coalesce(p ->> 'kind', 'written'), turnin_private.chk_text(p ->> 'title', 1, 200), coalesce(p ->> 'instructions', ''),
          coalesce((p ->> 'points')::numeric, 100), turnin_private.parse_ts(p, 'due_at'), turnin_private.parse_ts(p, 'publish_at'), v_status,
          coalesce(p -> 'late_policy', '{"allow_late":false,"penalty_per_day":0,"cutoff_at":null}'::jsonb),
          coalesce((p ->> 'allow_resubmit')::boolean, true), coalesce(p -> 'settings', '{}'::jsonb), coalesce(p -> 'rubric', '[]'::jsonb),
          coalesce(p -> 'starter_files', '{}'::jsonb), v_uid)
  returning id into v_id;
  if p ? 'attachment_ids' then
    perform turnin_private.link_attachments(array(select jsonb_array_elements_text(p -> 'attachment_ids'))::uuid[], v_uid, 'assignment', p_course, 'assignment', v_id, 10);
  end if;
  return v_id;
exception when check_violation or invalid_text_representation or not_null_violation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;

create or replace function turnin.update_assignment(p_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_uid uuid; k text; p jsonb := p_patch;
begin
  a := turnin_private.assignment_row(p_id);
  v_uid := turnin_private.require_prof(a.course_id);
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('title','instructions','points','due_at','publish_at','late_policy','allow_resubmit','settings','rubric','starter_files','attachment_ids') then raise exception 'invalid_input'; end if;
  end loop;
  if p ? 'starter_files' then perform turnin_private.check_files_size(p -> 'starter_files'); end if;
  update turnin.assignments set
    title = case when p ? 'title' then turnin_private.chk_text(p ->> 'title', 1, 200) else title end,
    instructions = case when p ? 'instructions' then coalesce(p ->> 'instructions', '') else instructions end,
    points = case when p ? 'points' then (p ->> 'points')::numeric else points end,
    due_at = case when p ? 'due_at' then turnin_private.parse_ts(p, 'due_at') else due_at end,
    publish_at = case when p ? 'publish_at' then turnin_private.parse_ts(p, 'publish_at') else publish_at end,
    late_policy = case when p ? 'late_policy' then p -> 'late_policy' else late_policy end,
    allow_resubmit = case when p ? 'allow_resubmit' then (p ->> 'allow_resubmit')::boolean else allow_resubmit end,
    settings = case when p ? 'settings' then p -> 'settings' else settings end,
    rubric = case when p ? 'rubric' then p -> 'rubric' else rubric end,
    starter_files = case when p ? 'starter_files' then p -> 'starter_files' else starter_files end
  where id = p_id;
  if p ? 'attachment_ids' then
    perform turnin_private.link_attachments(array(select jsonb_array_elements_text(p -> 'attachment_ids'))::uuid[], a.created_by, 'assignment', a.course_id, 'assignment', p_id, 10);
  end if;
  perform turnin_private.audit('assignment_updated', 'assignment', p_id, jsonb_build_object('keys', (select jsonb_agg(x) from jsonb_object_keys(p) x)));
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;

create or replace function turnin.publish_assignment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments;
begin
  a := turnin_private.assignment_row(p_id);
  perform turnin_private.require_prof(a.course_id);
  if a.status = 'published' then return; end if;
  if a.status = 'closed' then raise exception 'invalid_state'; end if;
  update turnin.assignments set status = 'published' where id = p_id;
end $$;

create or replace function turnin.close_assignment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments;
begin
  a := turnin_private.assignment_row(p_id);
  perform turnin_private.require_prof(a.course_id);
  if a.status <> 'published' then raise exception 'invalid_state'; end if;
  update turnin.assignments set status = 'closed' where id = p_id;
end $$;

create or replace function turnin.delete_assignment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments;
begin
  a := turnin_private.assignment_row(p_id);
  perform turnin_private.require_prof(a.course_id);
  if exists (select 1 from turnin.submissions s where s.assignment_id = p_id and s.status <> 'draft') then raise exception 'has_submissions'; end if;
  update turnin.attachments set status = 'removed', linked_type = null, linked_id = null where linked_type = 'assignment' and linked_id = p_id;
  delete from turnin.assignments where id = p_id;
  perform turnin_private.audit('assignment_deleted', 'assignment', p_id, jsonb_build_object('title', a.title));
end $$;

create or replace function turnin.set_quiz_questions(p_assignment uuid, p_questions jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; q jsonb; n int := 0; v_id uuid; v_kind text; v_opts jsonb; v_ans jsonb; v_cnt int;
begin
  a := turnin_private.assignment_row(p_assignment);
  perform turnin_private.require_prof(a.course_id);
  if a.kind <> 'quiz' then raise exception 'invalid_input'; end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) not between 1 and 100 then raise exception 'invalid_input'; end if;
  if exists (select 1 from turnin.submissions s where s.assignment_id = p_assignment and s.status <> 'draft') then raise exception 'has_submissions'; end if;
  delete from turnin.quiz_questions where assignment_id = p_assignment;
  for q in select value from jsonb_array_elements(p_questions) loop
    n := n + 1;
    v_kind := q ->> 'kind'; v_opts := coalesce(q -> 'options', '[]'::jsonb); v_ans := q -> 'answer';
    if v_kind not in ('mcq','multi','short') or jsonb_typeof(q) <> 'object' or v_ans is null then raise exception 'invalid_input'; end if;
    if v_kind in ('mcq','multi') then
      if jsonb_typeof(v_opts) <> 'array' then raise exception 'invalid_input'; end if;
      v_cnt := jsonb_array_length(v_opts);
      if v_cnt not between 2 and 12 or exists (select 1 from jsonb_array_elements(v_opts) o where jsonb_typeof(o) <> 'string') then raise exception 'invalid_input'; end if;
      if v_kind = 'mcq' and (jsonb_typeof(v_ans) <> 'number' or (v_ans #>> '{}')::numeric not between 0 and v_cnt - 1) then raise exception 'invalid_input'; end if;
      if v_kind = 'multi' and (jsonb_typeof(v_ans) <> 'array' or jsonb_array_length(v_ans) = 0
           or exists (select 1 from jsonb_array_elements(v_ans) x where jsonb_typeof(x) <> 'number' or (x #>> '{}')::numeric not between 0 and v_cnt - 1)) then raise exception 'invalid_input'; end if;
    else
      v_opts := '[]'::jsonb;
      if not (jsonb_typeof(v_ans) = 'string' or (jsonb_typeof(v_ans) = 'array' and jsonb_array_length(v_ans) > 0)) then raise exception 'invalid_input'; end if;
    end if;
    insert into turnin.quiz_questions (assignment_id, ord, kind, prompt, options, points)
    values (p_assignment, n, v_kind, turnin_private.chk_text(q ->> 'prompt', 1, 4000), v_opts, coalesce((q ->> 'points')::numeric, 1)) returning id into v_id;
    insert into turnin.quiz_keys (question_id, answer, explanation) values (v_id, v_ans, coalesce(q ->> 'explanation', ''));
  end loop;
  perform turnin_private.audit('quiz_set', 'assignment', p_assignment, jsonb_build_object('questions', n));
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;

create or replace function turnin.set_test_cases(p_assignment uuid, p_tests jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; t jsonb; n int := 0;
begin
  a := turnin_private.assignment_row(p_assignment);
  perform turnin_private.require_prof(a.course_id);
  if a.kind <> 'code' then raise exception 'invalid_input'; end if;
  if p_tests is null or jsonb_typeof(p_tests) <> 'array' or jsonb_array_length(p_tests) > 100 then raise exception 'invalid_input'; end if;
  delete from turnin.test_cases where assignment_id = p_assignment;
  for t in select value from jsonb_array_elements(p_tests) loop
    n := n + 1;
    if jsonb_typeof(t) <> 'object' then raise exception 'invalid_input'; end if;
    insert into turnin.test_cases (assignment_id, ord, name, stdin, expected_stdout, is_hidden, points, compare)
    values (p_assignment, n, turnin_private.chk_text(coalesce(t ->> 'name', 'Test ' || n), 1, 120), coalesce(t ->> 'stdin', ''), coalesce(t ->> 'expected_stdout', ''),
            coalesce((t ->> 'is_hidden')::boolean, false), coalesce((t ->> 'points')::numeric, 1), coalesce(t ->> 'compare', 'trim'));
  end loop;
  perform turnin_private.audit('tests_set', 'assignment', p_assignment, jsonb_build_object('tests', n));
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;
