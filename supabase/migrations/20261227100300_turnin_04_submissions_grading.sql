-- Turnin 04: submissions, versions, code runs, grading, core student/professor views

create table if not exists turnin.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','submitted','graded','returned')),
  answer_text text not null default '',
  code jsonb,
  quiz_answers jsonb,
  version int not null default 0,
  content_hash text,
  submitted_at timestamptz,
  is_late boolean not null default false,
  late_days int not null default 0,
  penalty_pct numeric not null default 0,
  receipt_hash text,
  auto_score numeric,
  score numeric,
  feedback text check (feedback is null or char_length(feedback) <= 10000),
  rubric_scores jsonb,
  grade_published_at timestamptz,
  graded_by uuid references turnin.profiles(id) on delete set null,
  graded_at timestamptz,
  returned_note text check (returned_note is null or char_length(returned_note) <= 2000),
  reopened_until timestamptz,
  excused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index if not exists submissions_student_idx on turnin.submissions (student_id);
create index if not exists submissions_assignment_idx on turnin.submissions (assignment_id, status);
alter table turnin.submissions enable row level security;

create table if not exists turnin.submission_versions (
  submission_id uuid not null references turnin.submissions(id) on delete cascade,
  version int not null,
  submitted_at timestamptz not null,
  content_hash text not null,
  receipt_hash text not null,
  snapshot jsonb not null,
  primary key (submission_id, version)
);
alter table turnin.submission_versions enable row level security;

create or replace function turnin_private.versions_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'submission_immutable';
end $$;
drop trigger if exists versions_no_change on turnin.submission_versions;
create trigger versions_no_change before update or delete on turnin.submission_versions
  for each row execute function turnin_private.versions_immutable();

create table if not exists turnin.code_runs (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  submission_id uuid references turnin.submissions(id) on delete set null,
  kind text not null check (kind in ('run','test','grade')),
  language text not null,
  content_hash text not null,
  status text not null check (status in ('ok','compile_error','runtime_error','timeout','memory','rejected')),
  passed int not null default 0,
  total int not null default 0,
  score numeric not null default 0,
  results jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists code_runs_idx on turnin.code_runs (assignment_id, student_id, kind, created_at desc);
alter table turnin.code_runs enable row level security;

-- ---------------------------------------------------------------------------
-- Pure helpers
-- ---------------------------------------------------------------------------
-- Canonical hash of a code payload: sha256(language \n name \0 content \1 name \0 content ...) with names sorted bytewise.
create or replace function turnin_private.code_hash(p_code jsonb)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(
    coalesce(p_code ->> 'language', '') || E'\n' ||
    coalesce((select string_agg(k || E'\u0002' || v, E'\u0001' order by k collate "C") from jsonb_each_text(p_code -> 'files') as t(k, v)), ''),
    'utf8')), 'hex')
$$;

create or replace function turnin_private.status_text(p_status text, p_excused boolean, p_late boolean, p_published timestamptz)
returns text language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_excused, false) then 'excused'
    when p_status is null then 'missing'
    when p_status = 'returned' then 'returned'
    when p_status in ('submitted','graded') then case when p_published is not null then 'graded' when p_late then 'late' else 'submitted' end
    else 'draft' end
$$;

create or replace function turnin_private.attachment_digest(p_submission uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(string_agg(a.id::text || ':' || coalesce(a.sha256, ''), ',' order by a.id), '')
    from turnin.attachments a where a.linked_type = 'submission' and a.linked_id = p_submission and a.status = 'ready'
$$;

create or replace function turnin_private.submission_hash(s turnin.submissions)
returns text language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(
    coalesce(s.answer_text, '') || E'\u0001' || coalesce(turnin_private.code_hash(s.code), '') || E'\u0001' ||
    coalesce(s.quiz_answers::text, '') || E'\u0001' || turnin_private.attachment_digest(s.id), 'utf8')), 'hex')
$$;

create or replace function turnin_private.norm_short(p text)
returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')))
$$;

-- ---------------------------------------------------------------------------
-- Guard triggers on submissions
-- ---------------------------------------------------------------------------
create or replace function turnin_private.submissions_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_cutoff timestamptz; v_content boolean; v_bytes bigint; v_files int; v_hash text; v_run turnin.code_runs;
  v_tp numeric; v_pen numeric;
begin
  select * into a from turnin.assignments where id = new.assignment_id;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'invalid_state'; end if;
    if not turnin_private.is_student(a.course_id, new.student_id) then raise exception 'not_member'; end if;
    new.version := 0; new.submitted_at := null; new.receipt_hash := null; new.score := null; new.grade_published_at := null;
    return new;
  end if;

  -- ownership immutability
  if new.student_id <> old.student_id or new.assignment_id <> old.assignment_id or new.id <> old.id then raise exception 'immutable_field'; end if;

  v_content := new.answer_text is distinct from old.answer_text or new.code is distinct from old.code or new.quiz_answers is distinct from old.quiz_answers;

  -- state machine
  if new.status <> old.status and not (
        (old.status = 'draft' and new.status = 'submitted')
     or (old.status = 'submitted' and new.status in ('graded','draft','returned'))
     or (old.status = 'graded' and new.status in ('returned'))
     or (old.status = 'returned' and new.status in ('draft','submitted'))) then
    raise exception 'invalid_state';
  end if;

  -- submitted/graded submissions are immutable (content)
  if v_content and old.status in ('submitted','graded') then raise exception 'submission_immutable'; end if;

  -- size limits
  if length(new.answer_text) > turnin_private.cfg_num('max_text_chars', 100000) then raise exception 'text_too_large'; end if;
  if new.code is not null then
    if jsonb_typeof(new.code) <> 'object' or jsonb_typeof(new.code -> 'files') is distinct from 'object' then raise exception 'invalid_input'; end if;
    select coalesce(sum(octet_length(value)), 0), count(*) into v_bytes, v_files from jsonb_each_text(new.code -> 'files');
    if v_bytes > turnin_private.cfg_num('max_code_bytes', 262144) then raise exception 'code_too_large'; end if;
    if v_files > turnin_private.cfg_num('max_code_files', 20) then raise exception 'too_many_files'; end if;
  end if;
  if new.quiz_answers is not null and (jsonb_typeof(new.quiz_answers) <> 'object' or pg_column_size(new.quiz_answers) > 100000) then raise exception 'invalid_input'; end if;

  -- deadline enforcement: content edits, submission and unsubmission after the cutoff are refused
  if (v_content and old.status in ('draft','returned')) or (new.status = 'submitted' and old.status <> 'submitted')
     or (new.status = 'draft' and old.status = 'submitted') then
    if a.status = 'closed' then raise exception 'assignment_closed'; end if;
    if a.status <> 'published' then raise exception 'not_open'; end if;
    v_cutoff := turnin_private.effective_cutoff(a.id, new.student_id);
    if now() > v_cutoff then raise exception 'deadline_passed'; end if;
    if new.excused then raise exception 'excused'; end if;
  end if;

  -- score bounds
  if new.score is not null and (new.score < 0 or new.score > a.points) then raise exception 'invalid_score'; end if;

  -- on submit: late policy, versioning, hash, receipt, code grade-run check
  if new.status = 'submitted' and old.status in ('draft','returned') then
    new.version := old.version + 1;
    new.submitted_at := now();
    new.is_late := a.due_at is not null and now() > a.due_at;
    new.late_days := case when new.is_late then ceil(extract(epoch from (now() - a.due_at)) / 86400.0)::int else 0 end;
    v_pen := coalesce((a.late_policy ->> 'penalty_per_day')::numeric, 0);
    new.penalty_pct := case when new.is_late then least(100, new.late_days * v_pen) else 0 end;
    new.content_hash := turnin_private.submission_hash(new);
    new.receipt_hash := encode(sha256(convert_to(new.id::text || new.version::text || new.content_hash || new.submitted_at::text, 'utf8')), 'hex');
    new.score := null; new.feedback := null; new.rubric_scores := null; new.grade_published_at := null; new.graded_by := null; new.graded_at := null;
    new.auto_score := null; new.returned_note := null;
    if a.kind = 'code' then
      v_hash := turnin_private.code_hash(new.code);
      select * into v_run from turnin.code_runs r
       where r.assignment_id = a.id and r.student_id = new.student_id and r.kind = 'grade' and r.content_hash = v_hash and r.status <> 'rejected'
       order by r.created_at desc, r.id limit 1;
      if not found then raise exception 'grade_run_required'; end if;
      select coalesce(sum(points), 0) into v_tp from turnin.test_cases where assignment_id = a.id;
      new.auto_score := round(case when v_tp > 0 then v_run.score / v_tp * a.points
                                   when v_run.total > 0 then v_run.passed::numeric / v_run.total * a.points else 0 end
                              * (1 - new.penalty_pct / 100), 2);
      update turnin.code_runs set submission_id = new.id where id = v_run.id;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists t10_submissions_guard on turnin.submissions;
create trigger t10_submissions_guard before insert or update on turnin.submissions
  for each row execute function turnin_private.submissions_guard();

-- Quiz auto-grading on submit
create or replace function turnin_private.submissions_autograde()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_earned numeric := 0; v_total numeric := 0; q record; v_given jsonb; ok boolean;
begin
  if not (new.status = 'submitted' and old.status in ('draft','returned')) then return new; end if;
  select * into a from turnin.assignments where id = new.assignment_id;
  if a.kind <> 'quiz' then return new; end if;
  for q in select qq.id, qq.kind, qq.points, k.answer from turnin.quiz_questions qq join turnin.quiz_keys k on k.question_id = qq.id where qq.assignment_id = a.id loop
    v_total := v_total + q.points;
    v_given := new.quiz_answers -> q.id::text;
    ok := false;
    if v_given is not null and jsonb_typeof(v_given) <> 'null' then
      if q.kind = 'mcq' then
        ok := jsonb_typeof(v_given) = 'number' and v_given = q.answer;
      elsif q.kind = 'multi' then
        ok := jsonb_typeof(v_given) = 'array'
          and (select coalesce(array_agg(distinct x::text order by x::text), '{}') from jsonb_array_elements(v_given) x)
            = (select coalesce(array_agg(distinct x::text order by x::text), '{}') from jsonb_array_elements(q.answer) x);
      else
        ok := jsonb_typeof(v_given) = 'string' and exists (
          select 1 from (select jsonb_array_elements_text(case when jsonb_typeof(q.answer) = 'array' then q.answer else jsonb_build_array(q.answer) end) as t) z
           where turnin_private.norm_short(z.t) = turnin_private.norm_short(v_given #>> '{}'));
      end if;
    end if;
    if ok then v_earned := v_earned + q.points; end if;
  end loop;
  new.auto_score := round(case when v_total > 0 then v_earned / v_total * a.points else 0 end * (1 - new.penalty_pct / 100), 2);
  if not coalesce((a.settings ->> 'hold_quiz_results')::boolean, false) then
    new.status := 'graded'; new.score := new.auto_score; new.graded_at := now(); new.grade_published_at := now(); new.graded_by := null;
  end if;
  return new;
end $$;
drop trigger if exists t30_submissions_autograde on turnin.submissions;
create trigger t30_submissions_autograde before update on turnin.submissions
  for each row execute function turnin_private.submissions_autograde();

-- After: version snapshot, streak, audit, notifications
create or replace function turnin_private.submissions_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; c turnin.courses; s_name text;
begin
  select * into a from turnin.assignments where id = new.assignment_id;
  select * into c from turnin.courses where id = a.course_id;

  if new.status in ('submitted','graded') and old.status in ('draft','returned') then
    insert into turnin.submission_versions (submission_id, version, submitted_at, content_hash, receipt_hash, snapshot)
    values (new.id, new.version, new.submitted_at, new.content_hash, new.receipt_hash,
            jsonb_build_object('answer_text', new.answer_text, 'code', new.code, 'quiz_answers', new.quiz_answers,
                               'attachments', turnin_private.att_json('submission', new.id), 'is_late', new.is_late));
    -- streak: on-time submit only
    if not new.is_late then
      update turnin.profiles p set
        streak_current = case when p.last_on_time_on = current_date then p.streak_current
                              when p.last_on_time_on = current_date - 1 then p.streak_current + 1 else 1 end,
        last_on_time_on = current_date
      where p.id = new.student_id;
      update turnin.profiles set streak_best = greatest(streak_best, streak_current) where id = new.student_id;
    end if;
    -- integrity row (risk recomputed by its own trigger)
    insert into turnin.integrity_stats (assignment_id, student_id) values (new.assignment_id, new.student_id)
    on conflict (assignment_id, student_id) do update set updated_at = now();
    select full_name into s_name from turnin.profiles where id = new.student_id;
    perform turnin_private.notify_course_staff(a.course_id, 'submission_received', s_name || ' submitted ' || a.title, c.code,
      jsonb_build_object('type','submission','id',new.id,'course_id',a.course_id));
  end if;

  if new.score is distinct from old.score or new.status is distinct from old.status or new.grade_published_at is distinct from old.grade_published_at
     or new.excused is distinct from old.excused then
    perform turnin_private.audit('submission_changed', 'submission', new.id,
      jsonb_build_object('old_status', old.status, 'new_status', new.status, 'old_score', old.score, 'new_score', new.score,
                         'published', new.grade_published_at is not null, 'excused', new.excused));
  end if;

  if new.graded_by is not null then
    if new.grade_published_at is not null and old.grade_published_at is null then
      perform turnin_private.notify(new.student_id, 'grade_published', 'Grade published: ' || a.title, c.code,
        jsonb_build_object('type','submission','id',new.id,'course_id',a.course_id,'assignment_id',a.id));
    elsif new.grade_published_at is not null and new.score is distinct from old.score and coalesce(current_setting('turnin.quiet', true), '') <> '1' then
      perform turnin_private.notify(new.student_id, 'grade_updated', 'Grade updated: ' || a.title, c.code,
        jsonb_build_object('type','submission','id',new.id,'course_id',a.course_id,'assignment_id',a.id));
    end if;
  end if;
  if new.status = 'returned' and old.status <> 'returned' then
    perform turnin_private.notify(new.student_id, 'submission_returned', 'Returned for rework: ' || a.title, coalesce(new.returned_note, c.code),
      jsonb_build_object('type','submission','id',new.id,'course_id',a.course_id,'assignment_id',a.id));
  end if;
  return null;
end $$;
drop trigger if exists t80_submissions_after on turnin.submissions;
create trigger t80_submissions_after after update on turnin.submissions
  for each row execute function turnin_private.submissions_after();

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
create or replace view turnin.v_courses as
select c.id, c.code, c.title, c.term, c.description, c.color, c.owner_id, o.full_name as owner_name, m.role as my_role,
       case when m.role = 'professor' then c.join_code else null end as join_code,
       (select count(*) from turnin.course_members x where x.course_id = c.id and x.role = 'student')::int as student_count,
       (select count(*) from turnin.assignments a where a.course_id = c.id and a.status = 'published' and (a.due_at is null or a.due_at > now()))::int as open_assignments,
       c.regrade_window_days, c.archived, c.enrollment_mode
  from turnin.courses c
  join turnin.course_members m on m.course_id = c.id and m.user_id = auth.uid()
  join turnin.profiles o on o.id = c.owner_id
 where turnin_private.is_member(c.id, auth.uid());

create or replace view turnin.v_agenda as
select a.course_id, c.code as course_code, 'assignment_due'::text as kind, a.id as ref_id, a.title, a.due_at as at, null::timestamptz as ends_at
  from turnin.assignments a join turnin.courses c on c.id = a.course_id
 where a.status = 'published' and a.due_at is not null and turnin_private.is_member(a.course_id, auth.uid())
union all
select p.course_id, c.code, 'schedule', p.id, p.title, p.starts_at, p.ends_at
  from turnin.course_posts p join turnin.courses c on c.id = p.course_id
 where p.kind = 'schedule' and p.starts_at is not null and turnin_private.is_member(p.course_id, auth.uid());

create or replace view turnin.v_assignments as
select a.id, a.course_id, c.code as course_code, c.title as course_title, a.kind, a.title, a.instructions, a.points, a.due_at, a.publish_at, a.status,
       jsonb_build_object('allow_late', coalesce((a.late_policy ->> 'allow_late')::boolean, false),
                          'penalty_per_day', coalesce((a.late_policy ->> 'penalty_per_day')::numeric, 0),
                          'cutoff_at', nullif(a.late_policy ->> 'cutoff_at', '')) as late_policy,
       a.allow_resubmit, a.settings, a.rubric, a.starter_files,
       turnin_private.att_json('assignment', a.id) as attachments,
       (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'stdin', t.stdin, 'expected_stdout', t.expected_stdout, 'points', t.points) order by t.ord), '[]'::jsonb)
          from turnin.test_cases t where t.assignment_id = a.id and not t.is_hidden) as visible_tests,
       (select count(*) from turnin.test_cases t where t.assignment_id = a.id and t.is_hidden)::int as hidden_test_count,
       a.created_at,
       case when st.is_student then turnin_private.status_text(s.status, s.excused, s.is_late, s.grade_published_at) end as my_status,
       case when st.is_student and s.grade_published_at is not null then s.score end as my_score,
       case when st.is_prof then (select count(*) from turnin.course_members m where m.course_id = a.course_id and m.role = 'student')::int end as student_count,
       case when st.is_prof then (select count(*) from turnin.submissions x where x.assignment_id = a.id and x.status <> 'draft')::int end as submitted_count,
       case when st.is_prof then (select count(*) from turnin.submissions x where x.assignment_id = a.id and x.status = 'graded')::int end as graded_count
  from turnin.assignments a
  join turnin.courses c on c.id = a.course_id
  cross join lateral (select turnin_private.is_prof(a.course_id, auth.uid()) as is_prof,
                             turnin_private.is_student(a.course_id, auth.uid()) as is_student,
                             turnin_private.is_member(a.course_id, auth.uid()) as is_member) st
  left join turnin.submissions s on s.assignment_id = a.id and s.student_id = auth.uid()
 where st.is_prof or (st.is_member and a.status in ('published','closed'));

create or replace view turnin.v_quiz_questions as
select q.assignment_id, q.id, q.ord, q.kind, q.prompt, q.options, q.points
  from turnin.quiz_questions q join turnin.assignments a on a.id = q.assignment_id
 where turnin_private.is_prof(a.course_id, auth.uid())
    or (turnin_private.is_member(a.course_id, auth.uid()) and a.status in ('published','closed'));

create or replace view turnin.v_quiz_keys as
select k.question_id, k.answer, k.explanation
  from turnin.quiz_keys k join turnin.quiz_questions q on q.id = k.question_id join turnin.assignments a on a.id = q.assignment_id
 where turnin_private.is_prof(a.course_id, auth.uid());

create or replace view turnin.v_test_cases_prof as
select t.id, t.assignment_id, t.ord, t.name, t.stdin, t.expected_stdout, t.is_hidden, t.points, t.compare
  from turnin.test_cases t join turnin.assignments a on a.id = t.assignment_id
 where turnin_private.is_prof(a.course_id, auth.uid());

create or replace view turnin.v_my_submissions as
select s.id, s.assignment_id, a.course_id,
       case when s.status = 'graded' and s.grade_published_at is null then 'submitted' else s.status end as status,
       turnin_private.status_text(s.status, s.excused, s.is_late, s.grade_published_at) as my_status,
       s.answer_text, s.code, s.quiz_answers, turnin_private.att_json('submission', s.id) as attachments,
       s.version, s.submitted_at, s.is_late, s.receipt_hash,
       case when s.grade_published_at is not null or coalesce((a.settings ->> 'show_hidden_results')::boolean, false) then s.auto_score end as auto_score,
       case when s.grade_published_at is not null then s.score end as score,
       case when s.grade_published_at is not null then s.feedback end as feedback,
       case when s.grade_published_at is not null then s.rubric_scores end as rubric_scores,
       s.grade_published_at, s.returned_note, s.updated_at,
       s.penalty_pct, s.late_days, s.excused, s.reopened_until
  from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id
 where s.student_id = auth.uid();

create or replace view turnin.v_submission_versions as
select v.submission_id, v.version, v.submitted_at, v.content_hash, v.receipt_hash, v.snapshot
  from turnin.submission_versions v
  join turnin.submissions s on s.id = v.submission_id
  join turnin.assignments a on a.id = s.assignment_id
 where s.student_id = auth.uid() or turnin_private.is_staff(a.course_id, auth.uid());

create or replace function turnin_private.strip_results(p_results jsonb, p_show boolean)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case
      when coalesce((e ->> 'is_hidden')::boolean, (e ->> 'hidden')::boolean, false)
        then jsonb_build_object('id', e -> 'id', 'is_hidden', true) || case when p_show then jsonb_build_object('passed', e -> 'passed') else '{}'::jsonb end
      else e end order by ord), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p_results) = 'array' then p_results else '[]'::jsonb end) with ordinality as t(e, ord)
$$;

create or replace view turnin.v_code_runs as
select r.id, r.submission_id, r.assignment_id, r.student_id, r.kind, r.language, r.status,
       case when st.staff or r.kind <> 'grade' or st.show or sp.grade_published_at is not null then r.passed end as passed,
       case when st.staff or r.kind <> 'grade' or st.show or sp.grade_published_at is not null then r.total end as total,
       case when st.staff or r.kind <> 'grade' or st.show or sp.grade_published_at is not null then r.score end as score,
       case when st.staff then r.results else turnin_private.strip_results(r.results, st.show or sp.grade_published_at is not null) end as results,
       r.created_at
  from turnin.code_runs r
  join turnin.assignments a on a.id = r.assignment_id
  cross join lateral (select turnin_private.is_staff(a.course_id, auth.uid()) as staff, coalesce((a.settings ->> 'show_hidden_results')::boolean, false) as show) st
  left join turnin.submissions sp on sp.assignment_id = r.assignment_id and sp.student_id = r.student_id
 where r.student_id = auth.uid() or st.staff;

-- ---------------------------------------------------------------------------
-- Student RPCs
-- ---------------------------------------------------------------------------
create or replace function turnin.save_draft(p_assignment uuid, p_answer_text text default null, p_code jsonb default null, p_quiz jsonb default null, p_attachment_ids uuid[] default null)
returns turnin.v_my_submissions language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); a turnin.assignments; s turnin.submissions; r turnin.v_my_submissions; v_lang text; v_langs jsonb; k text; v_max_files int;
begin
  a := turnin_private.assignment_row(p_assignment);
  if not turnin_private.is_student(a.course_id, v_uid) then raise exception 'not_member'; end if;
  perform turnin_private.rate_check('save_draft');
  if a.status = 'closed' then raise exception 'assignment_closed'; end if;
  if a.status <> 'published' then raise exception 'not_open'; end if;
  if now() > turnin_private.effective_cutoff(a.id, v_uid) then raise exception 'deadline_passed'; end if;
  if p_answer_text is not null and a.kind not in ('written','file','code') then raise exception 'invalid_input'; end if;
  if p_code is not null and a.kind <> 'code' then raise exception 'invalid_input'; end if;
  if p_quiz is not null and a.kind <> 'quiz' then raise exception 'invalid_input'; end if;
  if p_attachment_ids is not null and a.kind not in ('written','file') then raise exception 'attachments_not_allowed'; end if;
  if p_code is not null then
    if jsonb_typeof(p_code) <> 'object' or jsonb_typeof(p_code -> 'files') is distinct from 'object' then raise exception 'invalid_input'; end if;
    v_lang := p_code ->> 'language';
    if v_lang is null or not exists (select 1 from turnin.languages l where l.id = v_lang and l.enabled) then raise exception 'language_not_allowed'; end if;
    v_langs := a.settings -> 'languages';
    if jsonb_typeof(v_langs) = 'array' and jsonb_array_length(v_langs) > 0 and not (v_langs ? v_lang) then raise exception 'language_not_allowed'; end if;
    for k in select jsonb_object_keys(p_code -> 'files') loop
      if k !~ '^[A-Za-z0-9._-][A-Za-z0-9._/-]{0,99}$' or k like '%..%' or jsonb_typeof(p_code -> 'files' -> k) <> 'string' then raise exception 'invalid_input'; end if;
    end loop;
  end if;
  if p_quiz is not null and jsonb_typeof(p_quiz) = 'object' then
    for k in select jsonb_object_keys(p_quiz) loop
      if not exists (select 1 from turnin.quiz_questions q where q.assignment_id = a.id and q.id::text = k) then raise exception 'invalid_input'; end if;
    end loop;
  end if;

  insert into turnin.submissions (assignment_id, student_id) values (a.id, v_uid) on conflict (assignment_id, student_id) do nothing;
  select * into s from turnin.submissions where assignment_id = a.id and student_id = v_uid for update;
  if s.excused then raise exception 'excused'; end if;
  if s.status in ('submitted','graded') then raise exception 'already_submitted'; end if;

  v_max_files := least(turnin_private.cfg_num('max_attachments_per_submission', 10)::int, coalesce(nullif(a.settings ->> 'max_files', '')::int, 1000));
  update turnin.submissions set
    answer_text = coalesce(p_answer_text, answer_text),
    code = coalesce(p_code, code),
    quiz_answers = coalesce(p_quiz, quiz_answers),
    status = case when status = 'returned' then 'draft' else status end
  where id = s.id;
  perform turnin_private.link_attachments(p_attachment_ids, v_uid, 'submission', a.id, 'submission', s.id, v_max_files);
  select * into r from turnin.v_my_submissions where id = s.id;
  return r;
end $$;

create or replace function turnin.submit(p_assignment uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); a turnin.assignments; s turnin.submissions; v_att int; v_show boolean;
begin
  a := turnin_private.assignment_row(p_assignment);
  if not turnin_private.is_student(a.course_id, v_uid) then raise exception 'not_member'; end if;
  perform turnin_private.rate_check('submit');
  select * into s from turnin.submissions where assignment_id = a.id and student_id = v_uid for update;
  if not found then raise exception 'nothing_to_submit'; end if;
  if s.excused then raise exception 'excused'; end if;
  if s.status in ('submitted','graded') then raise exception 'already_submitted'; end if;
  select count(*) into v_att from turnin.attachments where linked_type = 'submission' and linked_id = s.id and status = 'ready';
  if a.kind = 'written' and btrim(s.answer_text) = '' and (v_att = 0 or coalesce((a.settings ->> 'require_text')::boolean, false)) then raise exception 'empty_submission'; end if;
  if a.kind = 'file' and v_att = 0 then raise exception 'empty_submission'; end if;
  if a.kind = 'code' and (s.code is null or not exists (select 1 from jsonb_each_text(s.code -> 'files') f where btrim(f.value) <> '')) then raise exception 'empty_submission'; end if;
  if a.kind = 'quiz' and (s.quiz_answers is null or s.quiz_answers = '{}'::jsonb) then raise exception 'empty_submission'; end if;
  update turnin.submissions set status = 'submitted' where id = s.id;
  select * into s from turnin.submissions where id = s.id;
  v_show := coalesce((a.settings ->> 'show_hidden_results')::boolean, false) or s.grade_published_at is not null;
  return jsonb_build_object('submission_id', s.id, 'version', s.version, 'submitted_at', s.submitted_at, 'is_late', s.is_late,
                            'receipt_hash', s.receipt_hash, 'auto_score', case when v_show then s.auto_score else null end);
end $$;

create or replace function turnin.unsubmit(p_assignment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); a turnin.assignments; s turnin.submissions;
begin
  a := turnin_private.assignment_row(p_assignment);
  select * into s from turnin.submissions where assignment_id = a.id and student_id = v_uid for update;
  if not found then raise exception 'not_found'; end if;
  if s.status = 'graded' or s.grade_published_at is not null then raise exception 'already_graded'; end if;
  if s.status <> 'submitted' then raise exception 'invalid_state'; end if;
  if not a.allow_resubmit then raise exception 'resubmit_not_allowed'; end if;
  update turnin.submissions set status = 'draft' where id = s.id;
end $$;

-- ---------------------------------------------------------------------------
-- Grading RPCs (professors and TAs grade; professors publish)
-- ---------------------------------------------------------------------------
create or replace function turnin_private.sub_for_staff(p_submission uuid, p_prof_only boolean default false)
returns turnin.submissions language plpgsql stable security definer set search_path = '' as $$
declare s turnin.submissions; v_course uuid; v_uid uuid := turnin_private.require_uid();
begin
  select * into s from turnin.submissions where id = p_submission;
  if not found then raise exception 'not_found'; end if;
  select course_id into v_course from turnin.assignments where id = s.assignment_id;
  if not (case when p_prof_only then turnin_private.is_prof(v_course, v_uid) else turnin_private.is_staff(v_course, v_uid) end) then raise exception 'forbidden'; end if;
  return s;
end $$;

create or replace function turnin.grade_submission(p_submission uuid, p_score numeric, p_feedback text default null, p_rubric_scores jsonb default null, p_publish boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare s turnin.submissions; v_uid uuid := turnin_private.require_uid(); a turnin.assignments;
begin
  s := turnin_private.sub_for_staff(p_submission);
  select * into a from turnin.assignments where id = s.assignment_id;
  if s.status not in ('submitted','graded') then raise exception 'not_submitted'; end if;
  if p_score is null or p_score < 0 or p_score > a.points then raise exception 'invalid_score'; end if;
  if p_rubric_scores is not null and (jsonb_typeof(p_rubric_scores) not in ('array','object') or pg_column_size(p_rubric_scores) > 20000) then raise exception 'invalid_input'; end if;
  if p_feedback is not null and char_length(p_feedback) > 10000 then raise exception 'invalid_input'; end if;
  update turnin.submissions set status = 'graded', score = p_score, feedback = p_feedback, rubric_scores = p_rubric_scores,
         graded_by = v_uid, graded_at = now(),
         grade_published_at = case when grade_published_at is not null then grade_published_at when coalesce(p_publish, false) then now() else null end
   where id = s.id;
end $$;

create or replace function turnin.publish_grades(p_assignment uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; n int;
begin
  a := turnin_private.assignment_row(p_assignment);
  perform turnin_private.require_prof(a.course_id);
  update turnin.submissions set grade_published_at = now() where assignment_id = p_assignment and status = 'graded' and grade_published_at is null and score is not null;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function turnin.return_submission(p_submission uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare s turnin.submissions;
begin
  s := turnin_private.sub_for_staff(p_submission);
  if s.status not in ('submitted','graded') then raise exception 'not_submitted'; end if;
  if p_note is not null and char_length(p_note) > 2000 then raise exception 'invalid_input'; end if;
  update turnin.submissions set status = 'returned', returned_note = p_note, score = null, grade_published_at = null, graded_at = null, rubric_scores = null,
         reopened_until = greatest(coalesce(reopened_until, '-infinity'::timestamptz), now() + make_interval(days => turnin_private.cfg_num('return_window_days', 7)::int))
   where id = s.id;
end $$;

create or replace function turnin.excuse_student(p_assignment uuid, p_student uuid, p_excused boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments;
begin
  a := turnin_private.assignment_row(p_assignment);
  perform turnin_private.require_prof(a.course_id);
  if not turnin_private.is_student(a.course_id, p_student) then raise exception 'not_member'; end if;
  insert into turnin.submissions (assignment_id, student_id, excused) values (p_assignment, p_student, coalesce(p_excused, true))
  on conflict (assignment_id, student_id) do update set excused = coalesce(p_excused, true);
  if coalesce(p_excused, true) then
    perform turnin_private.notify(p_student, 'excused', 'Excused: ' || a.title, '', jsonb_build_object('type','assignment','id',a.id,'course_id',a.course_id));
  end if;
end $$;

-- Service role (edge function turnin-code). code hash is computed here so clients and the runner can never disagree.
create or replace function turnin_private.record_code_run(p_student uuid, p_assignment uuid, p_kind text, p_code jsonb, p_status text,
  p_passed int, p_total int, p_score numeric, p_results jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_id uuid; v_lang text := p_code ->> 'language';
begin
  select * into a from turnin.assignments where id = p_assignment;
  if not found or a.kind <> 'code' then raise exception 'not_found'; end if;
  if not turnin_private.is_student(a.course_id, p_student) then raise exception 'not_member'; end if;
  if p_kind not in ('run','test','grade') then raise exception 'invalid_input'; end if;
  if not exists (select 1 from turnin.languages l where l.id = v_lang) then raise exception 'language_not_allowed'; end if;
  insert into turnin.code_runs (assignment_id, student_id, submission_id, kind, language, content_hash, status, passed, total, score, results)
  values (p_assignment, p_student, (select id from turnin.submissions where assignment_id = p_assignment and student_id = p_student), p_kind, v_lang,
          turnin_private.code_hash(p_code), p_status, greatest(coalesce(p_passed, 0), 0), greatest(coalesce(p_total, 0), 0), greatest(coalesce(p_score, 0), 0),
          coalesce(p_results, '[]'::jsonb))
  returning id into v_id;
  return v_id;
end $$;

