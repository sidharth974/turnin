-- Turnin 05: editor telemetry, revisions, integrity stats + risk, similarity, cases

create table if not exists turnin.editor_sessions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_event_at timestamptz not null default now()
);
create index if not exists editor_sessions_idx on turnin.editor_sessions (assignment_id, student_id);
alter table turnin.editor_sessions enable row level security;

create table if not exists turnin.integrity_stats (
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  typed_chars bigint not null default 0,
  blocked_paste_chars bigint not null default 0,
  paste_attempts int not null default 0,
  unexplained_chars bigint not null default 0,
  blur_count int not null default 0,
  blur_seconds int not null default 0,
  revisions int not null default 0,
  active_seconds int not null default 0,
  run_count int not null default 0,
  key_burst_count int not null default 0,
  risk text not null default 'low' check (risk in ('low','medium','high')),
  reasons text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
alter table turnin.integrity_stats enable row level security;

create table if not exists turnin.editor_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references turnin.editor_sessions(id) on delete cascade,
  assignment_id uuid not null,
  student_id uuid not null,
  client_t bigint,
  type text not null check (type in ('paste_blocked','blur','focus','run','key_burst')),
  n int not null default 0 check (n >= 0),
  at timestamptz not null default now()
);
create index if not exists editor_events_session_idx on turnin.editor_events (session_id);
alter table turnin.editor_events enable row level security;

create table if not exists turnin.draft_revisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references turnin.editor_sessions(id) on delete cascade,
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  seq int not null,
  at timestamptz not null default now(),
  content jsonb not null,
  total_chars int not null default 0,
  inserted_chars int not null default 0,
  typed_chars int not null default 0,
  blocked_paste_chars int not null default 0,
  unexplained_chars int not null default 0,
  unique (assignment_id, student_id, seq)
);
alter table turnin.draft_revisions enable row level security;

-- ---------------------------------------------------------------------------
-- Similarity + cases
-- ---------------------------------------------------------------------------
create table if not exists turnin.similarity_queue (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  requested_by uuid references turnin.profiles(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts int not null default 0,
  requested_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text
);
create index if not exists similarity_queue_idx on turnin.similarity_queue (status, requested_at);
alter table turnin.similarity_queue enable row level security;

create table if not exists turnin.similarity_matches (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  submission_a uuid not null references turnin.submissions(id) on delete cascade,
  submission_b uuid not null references turnin.submissions(id) on delete cascade,
  score numeric not null check (score >= 0 and score <= 1),
  kind text not null check (kind in ('code','text')),
  ranges jsonb not null default '{"a":[],"b":[]}'::jsonb,
  status text not null default 'open' check (status in ('open','dismissed','confirmed')),
  note text check (note is null or char_length(note) <= 2000),
  decided_by uuid references turnin.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (submission_a < submission_b),
  unique (submission_a, submission_b, kind)
);
create index if not exists similarity_matches_assignment_idx on turnin.similarity_matches (assignment_id, score desc);
alter table turnin.similarity_matches enable row level security;

create table if not exists turnin.integrity_cases (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  match_id uuid references turnin.similarity_matches(id) on delete set null,
  submission_id uuid not null references turnin.submissions(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  status text not null default 'open' check (status in ('open','responded','resolved')),
  professor_note text check (professor_note is null or char_length(professor_note) <= 4000),
  student_response text check (student_response is null or char_length(student_response) <= 5000),
  outcome text check (outcome is null or outcome in ('cleared','warning','penalty','referred')),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 4000),
  opened_by uuid references turnin.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  resolved_at timestamptz
);
create unique index if not exists integrity_cases_open_uq on turnin.integrity_cases (submission_id) where status <> 'resolved';
alter table turnin.integrity_cases enable row level security;

-- ---------------------------------------------------------------------------
-- Risk scoring (thresholds from app_config.risk_thresholds)
-- ---------------------------------------------------------------------------
create or replace function turnin_private.integrity_risk()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t jsonb := turnin_private.cfg('risk_thresholds', '{}'::jsonb); v_risk int := 0; v_reasons text[] := '{}'; v_sim numeric; v_conf boolean; v_len int; v_ratio numeric;
begin
  -- helper: 0 low, 1 medium, 2 high
  if new.unexplained_chars >= coalesce((t ->> 'unexplained_high')::numeric, 500) then v_risk := 2; v_reasons := array_append(v_reasons, 'unexplained_chars_high');
  elsif new.unexplained_chars >= coalesce((t ->> 'unexplained_medium')::numeric, 150) then v_risk := greatest(v_risk, 1); v_reasons := array_append(v_reasons, 'unexplained_chars_medium'); end if;
  if new.paste_attempts >= coalesce((t ->> 'paste_attempts_high')::numeric, 20) then v_risk := 2; v_reasons := array_append(v_reasons, 'paste_attempts_high');
  elsif new.paste_attempts >= coalesce((t ->> 'paste_attempts_medium')::numeric, 5) then v_risk := greatest(v_risk, 1); v_reasons := array_append(v_reasons, 'paste_attempts_medium'); end if;
  if new.blur_count >= coalesce((t ->> 'blur_count_high')::numeric, 100) or new.blur_seconds >= coalesce((t ->> 'blur_seconds_high')::numeric, 5400) then v_risk := 2; v_reasons := array_append(v_reasons, 'focus_loss_high');
  elsif new.blur_count >= coalesce((t ->> 'blur_count_medium')::numeric, 30) or new.blur_seconds >= coalesce((t ->> 'blur_seconds_medium')::numeric, 1800) then v_risk := greatest(v_risk, 1); v_reasons := array_append(v_reasons, 'focus_loss_medium'); end if;

  select max(m.score), bool_or(m.status = 'confirmed') into v_sim, v_conf
    from turnin.similarity_matches m
    join turnin.submissions sa on sa.id = m.submission_a join turnin.submissions sb on sb.id = m.submission_b
   where m.assignment_id = new.assignment_id and m.status <> 'dismissed'
     and (sa.student_id = new.student_id or sb.student_id = new.student_id);
  if coalesce(v_conf, false) then v_risk := 2; v_reasons := array_append(v_reasons, 'similarity_confirmed');
  elsif v_sim >= coalesce((t ->> 'similarity_high')::numeric, 0.85) then v_risk := 2; v_reasons := array_append(v_reasons, 'similarity_high');
  elsif v_sim >= coalesce((t ->> 'similarity_medium')::numeric, 0.6) then v_risk := greatest(v_risk, 1); v_reasons := array_append(v_reasons, 'similarity_medium'); end if;

  select coalesce(length(s.answer_text), 0) + coalesce((select sum(length(value)) from jsonb_each_text(s.code -> 'files')), 0)
    into v_len from turnin.submissions s where s.assignment_id = new.assignment_id and s.student_id = new.student_id and s.status <> 'draft';
  if v_len is not null and v_len >= coalesce((t ->> 'low_typing_min_chars')::numeric, 200) and new.revisions > 0 then
    v_ratio := new.typed_chars::numeric / v_len;
    if v_ratio < coalesce((t ->> 'low_typing_ratio')::numeric, 0.2) then v_risk := greatest(v_risk, 1); v_reasons := array_append(v_reasons, 'low_typing_ratio'); end if;
  end if;
  new.risk := case v_risk when 2 then 'high' when 1 then 'medium' else 'low' end;
  new.reasons := v_reasons;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists t10_integrity_risk on turnin.integrity_stats;
create trigger t10_integrity_risk before insert or update on turnin.integrity_stats
  for each row execute function turnin_private.integrity_risk();

-- Event aggregation
create or replace function turnin_private.editor_event_agg()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into turnin.integrity_stats (assignment_id, student_id) values (new.assignment_id, new.student_id) on conflict do nothing;
  update turnin.integrity_stats set
    blocked_paste_chars = blocked_paste_chars + case when new.type = 'paste_blocked' then new.n else 0 end,
    paste_attempts = paste_attempts + case when new.type = 'paste_blocked' then 1 else 0 end,
    blur_count = blur_count + case when new.type = 'blur' then 1 else 0 end,
    blur_seconds = blur_seconds + case when new.type = 'blur' then least(new.n, 3600) else 0 end,
    run_count = run_count + case when new.type = 'run' then 1 else 0 end,
    key_burst_count = key_burst_count + case when new.type = 'key_burst' then 1 else 0 end
  where assignment_id = new.assignment_id and student_id = new.student_id;
  update turnin.editor_sessions set last_event_at = now() where id = new.session_id;
  return null;
end $$;
drop trigger if exists t50_editor_event_agg on turnin.editor_events;
create trigger t50_editor_event_agg after insert on turnin.editor_events
  for each row execute function turnin_private.editor_event_agg();

-- Revisions: net inserted chars vs reported typed chars
create or replace function turnin_private.revision_before()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_prev record; v_base int := 0; a turnin.assignments;
begin
  new.total_chars := coalesce(length(new.content ->> 'text'), 0)
                   + coalesce((select sum(length(value)) from jsonb_each_text(case when jsonb_typeof(new.content -> 'files') = 'object' then new.content -> 'files' else '{}'::jsonb end)), 0)::int;
  select seq, total_chars, at into v_prev from turnin.draft_revisions r
   where r.assignment_id = new.assignment_id and r.student_id = new.student_id order by seq desc limit 1;
  if v_prev.seq is null then
    select * into a from turnin.assignments where id = new.assignment_id;
    select coalesce(sum(length(value)), 0)::int into v_base from jsonb_each_text(coalesce(a.starter_files, '{}'::jsonb));
    new.seq := 1;
    v_prev.total_chars := v_base;
  else
    new.seq := v_prev.seq + 1;
  end if;
  if new.seq > 3000 then raise exception 'too_many_revisions'; end if;
  new.inserted_chars := greatest(0, new.total_chars - v_prev.total_chars);
  new.unexplained_chars := greatest(0, new.inserted_chars - new.typed_chars);
  return new;
end $$;
drop trigger if exists t10_revision_before on turnin.draft_revisions;
create trigger t10_revision_before before insert on turnin.draft_revisions
  for each row execute function turnin_private.revision_before();

create or replace function turnin_private.revision_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_prev timestamptz;
begin
  select max(at) into v_prev from turnin.draft_revisions r where r.assignment_id = new.assignment_id and r.student_id = new.student_id and r.seq = new.seq - 1;
  insert into turnin.integrity_stats (assignment_id, student_id) values (new.assignment_id, new.student_id) on conflict do nothing;
  update turnin.integrity_stats set
    typed_chars = typed_chars + new.typed_chars,
    unexplained_chars = unexplained_chars + new.unexplained_chars,
    revisions = revisions + 1,
    active_seconds = active_seconds + case when v_prev is null then 0 else least(300, greatest(0, extract(epoch from (new.at - v_prev))::int)) end
  where assignment_id = new.assignment_id and student_id = new.student_id;
  return null;
end $$;
drop trigger if exists t50_revision_after on turnin.draft_revisions;
create trigger t50_revision_after after insert on turnin.draft_revisions
  for each row execute function turnin_private.revision_after();

-- ---------------------------------------------------------------------------
-- Student telemetry RPCs
-- ---------------------------------------------------------------------------
create or replace function turnin_private.open_session(p_session uuid, p_uid uuid)
returns turnin.editor_sessions language plpgsql stable security definer set search_path = '' as $$
declare s turnin.editor_sessions; a turnin.assignments;
begin
  select * into s from turnin.editor_sessions where id = p_session and student_id = p_uid;
  if not found then raise exception 'not_found'; end if;
  select * into a from turnin.assignments where id = s.assignment_id;
  if a.status <> 'published' then raise exception 'not_open'; end if;
  if now() > turnin_private.effective_cutoff(a.id, p_uid) then raise exception 'deadline_passed'; end if;
  return s;
end $$;

create or replace function turnin.start_editor_session(p_assignment uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); a turnin.assignments; v_id uuid;
begin
  a := turnin_private.assignment_row(p_assignment);
  if not turnin_private.is_student(a.course_id, v_uid) then raise exception 'not_member'; end if;
  if a.kind not in ('written','code') then raise exception 'invalid_input'; end if;
  if a.status <> 'published' then raise exception 'not_open'; end if;
  if now() > turnin_private.effective_cutoff(a.id, v_uid) then raise exception 'deadline_passed'; end if;
  perform turnin_private.rate_check('editor_session');
  insert into turnin.editor_sessions (assignment_id, student_id) values (p_assignment, v_uid) returning id into v_id;
  return v_id;
end $$;

create or replace function turnin.log_editor_events(p_session uuid, p_events jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); s turnin.editor_sessions; e jsonb; v_type text; v_n numeric;
begin
  s := turnin_private.open_session(p_session, v_uid);
  perform turnin_private.rate_check('editor_events');
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 200 then raise exception 'invalid_input'; end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(e) <> 'object' then raise exception 'invalid_input'; end if;
    v_type := e ->> 'type';
    if v_type not in ('paste_blocked','blur','focus','run','key_burst') then raise exception 'invalid_input'; end if;
    begin v_n := coalesce((e ->> 'n')::numeric, 0); exception when others then raise exception 'invalid_input'; end;
    insert into turnin.editor_events (session_id, assignment_id, student_id, client_t, type, n)
    values (s.id, s.assignment_id, v_uid, case when (e ->> 't') ~ '^[0-9]{1,15}$' then (e ->> 't')::bigint end, v_type, least(greatest(v_n, 0), 10000000)::int);
  end loop;
end $$;

create or replace function turnin.save_revision(p_session uuid, p_content jsonb, p_typed_chars int default 0, p_blocked_paste_chars int default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); s turnin.editor_sessions;
begin
  s := turnin_private.open_session(p_session, v_uid);
  perform turnin_private.rate_check('revision');
  if p_content is null or jsonb_typeof(p_content) <> 'object' or pg_column_size(p_content) > 450000 then raise exception 'invalid_input'; end if;
  if coalesce(p_typed_chars, 0) < 0 or coalesce(p_blocked_paste_chars, 0) < 0 or coalesce(p_typed_chars, 0) > 10000000 then raise exception 'invalid_input'; end if;
  insert into turnin.draft_revisions (session_id, assignment_id, student_id, content, typed_chars, blocked_paste_chars)
  values (s.id, s.assignment_id, v_uid, p_content, coalesce(p_typed_chars, 0), least(coalesce(p_blocked_paste_chars, 0), 10000000));
end $$;

-- ---------------------------------------------------------------------------
-- Similarity (service role writes; professors read/decide)
-- ---------------------------------------------------------------------------
create or replace function turnin_private.store_similarity(p_assignment uuid, p_matches jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare m jsonb; v_a uuid; v_b uuid; v_ra jsonb; v_rb jsonb; n int := 0; v_min numeric := turnin_private.cfg_num('similarity_min_score', 0.3); v_score numeric; v_kind text; r record;
begin
  if p_matches is null or jsonb_typeof(p_matches) <> 'array' then raise exception 'invalid_input'; end if;
  for m in select value from jsonb_array_elements(p_matches) loop
    v_a := (m ->> 'submission_a')::uuid; v_b := (m ->> 'submission_b')::uuid; v_score := (m ->> 'score')::numeric; v_kind := m ->> 'kind';
    if v_a = v_b or v_score is null or v_score < 0 or v_score > 1 or v_kind not in ('code','text') then raise exception 'invalid_input'; end if;
    if v_score < v_min then continue; end if;
    if (select count(*) from turnin.submissions where id in (v_a, v_b) and assignment_id = p_assignment and status <> 'draft') <> 2 then raise exception 'invalid_input'; end if;
    v_ra := coalesce(m #> '{ranges,a}', '[]'::jsonb); v_rb := coalesce(m #> '{ranges,b}', '[]'::jsonb);
    if v_a::text > v_b::text then
      declare t uuid := v_a; tr jsonb := v_ra; begin v_a := v_b; v_b := t; v_ra := v_rb; v_rb := tr; end;
    end if;
    insert into turnin.similarity_matches (assignment_id, submission_a, submission_b, score, kind, ranges)
    values (p_assignment, v_a, v_b, v_score, v_kind, jsonb_build_object('a', v_ra, 'b', v_rb))
    on conflict (submission_a, submission_b, kind) do update set score = excluded.score, ranges = excluded.ranges;
    n := n + 1;
  end loop;
  for r in select distinct sx.student_id from turnin.submissions sx
            where sx.assignment_id = p_assignment and sx.status <> 'draft' loop
    insert into turnin.integrity_stats (assignment_id, student_id) values (p_assignment, r.student_id)
    on conflict (assignment_id, student_id) do update set updated_at = now();
  end loop;
  update turnin.similarity_queue set status = 'done', finished_at = now(), error = null where assignment_id = p_assignment and status in ('queued','running');
  update turnin.assignments set similarity_queued_at = coalesce(similarity_queued_at, now()) where id = p_assignment;
  return n;
exception when invalid_text_representation then raise exception 'invalid_input';
end $$;

create or replace function turnin.request_similarity_run(p_assignment uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_uid uuid; v_id uuid;
begin
  a := turnin_private.assignment_row(p_assignment);
  v_uid := turnin_private.require_prof(a.course_id);
  perform turnin_private.rate_check('similarity');
  if a.kind not in ('written','code') then raise exception 'invalid_input'; end if;
  select id into v_id from turnin.similarity_queue where assignment_id = p_assignment and status in ('queued','running') limit 1;
  if v_id is null then
    insert into turnin.similarity_queue (assignment_id, requested_by) values (p_assignment, v_uid) returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function turnin_private.match_for_prof(p_match uuid)
returns turnin.similarity_matches language plpgsql stable security definer set search_path = '' as $$
declare m turnin.similarity_matches; v_course uuid;
begin
  select * into m from turnin.similarity_matches where id = p_match;
  if not found then raise exception 'not_found'; end if;
  select course_id into v_course from turnin.assignments where id = m.assignment_id;
  perform turnin_private.require_prof(v_course);
  return m;
end $$;

create or replace function turnin.decide_match(p_match uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m turnin.similarity_matches;
begin
  m := turnin_private.match_for_prof(p_match);
  if p_status not in ('open','dismissed','confirmed') or (p_note is not null and char_length(p_note) > 2000) then raise exception 'invalid_input'; end if;
  update turnin.similarity_matches set status = p_status, note = p_note, decided_by = auth.uid(), decided_at = now() where id = p_match;
  perform turnin_private.audit('match_' || p_status, 'similarity_match', p_match, jsonb_build_object('score', m.score));
  insert into turnin.integrity_stats (assignment_id, student_id)
    select m.assignment_id, s.student_id from turnin.submissions s where s.id in (m.submission_a, m.submission_b)
  on conflict (assignment_id, student_id) do update set updated_at = now();
end $$;

create or replace function turnin.open_case(p_match uuid, p_submission uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m turnin.similarity_matches; s turnin.submissions; a turnin.assignments; v_id uuid;
begin
  if p_match is not null then
    m := turnin_private.match_for_prof(p_match);
    if p_submission not in (m.submission_a, m.submission_b) then raise exception 'invalid_input'; end if;
  end if;
  select * into s from turnin.submissions where id = p_submission;
  if not found then raise exception 'not_found'; end if;
  select * into a from turnin.assignments where id = s.assignment_id;
  perform turnin_private.require_prof(a.course_id);
  if p_match is not null and m.assignment_id <> s.assignment_id then raise exception 'invalid_input'; end if;
  if s.status = 'draft' then raise exception 'not_submitted'; end if;
  if p_note is not null and char_length(p_note) > 4000 then raise exception 'invalid_input'; end if;
  insert into turnin.integrity_cases (assignment_id, match_id, submission_id, student_id, professor_note, opened_by)
  values (s.assignment_id, p_match, s.id, s.student_id, p_note, auth.uid()) returning id into v_id;
  perform turnin_private.audit('case_opened', 'integrity_case', v_id, jsonb_build_object('submission', s.id));
  perform turnin_private.notify(s.student_id, 'case_opened', 'Your professor opened an academic review', a.title,
    jsonb_build_object('type','case','id',v_id,'course_id',a.course_id));
  return v_id;
exception when unique_violation then raise exception 'case_already_open';
end $$;

create or replace function turnin.respond_to_case(p_case uuid, p_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); c turnin.integrity_cases; a turnin.assignments;
begin
  select * into c from turnin.integrity_cases where id = p_case and student_id = v_uid;
  if not found then raise exception 'not_found'; end if;
  if c.status = 'resolved' then raise exception 'invalid_state'; end if;
  update turnin.integrity_cases set student_response = turnin_private.chk_text(p_text, 1, 5000), status = 'responded', responded_at = now() where id = p_case;
  select * into a from turnin.assignments where id = c.assignment_id;
  perform turnin_private.notify_course_staff(a.course_id, 'case_response', 'A student responded to an academic review', a.title,
    jsonb_build_object('type','case','id',p_case,'course_id',a.course_id));
end $$;

create or replace function turnin.resolve_case(p_case uuid, p_outcome text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c turnin.integrity_cases; a turnin.assignments;
begin
  select * into c from turnin.integrity_cases where id = p_case;
  if not found then raise exception 'not_found'; end if;
  select * into a from turnin.assignments where id = c.assignment_id;
  perform turnin_private.require_prof(a.course_id);
  if p_outcome not in ('cleared','warning','penalty','referred') or (p_note is not null and char_length(p_note) > 4000) then raise exception 'invalid_input'; end if;
  if c.status = 'resolved' then raise exception 'invalid_state'; end if;
  update turnin.integrity_cases set status = 'resolved', outcome = p_outcome, resolution_note = p_note, resolved_at = now() where id = p_case;
  perform turnin_private.audit('case_resolved', 'integrity_case', p_case, jsonb_build_object('outcome', p_outcome));
  perform turnin_private.notify(c.student_id, 'case_resolved', 'Academic review resolved', a.title, jsonb_build_object('type','case','id',p_case,'course_id',a.course_id));
end $$;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
create or replace view turnin.v_revisions as
select r.submission_id, r.id, r.seq, r.at, r.content, r.typed_chars, r.blocked_paste_chars, r.unexplained_chars, r.inserted_chars, r.assignment_id, r.student_id
  from (select dr.*, (select s.id from turnin.submissions s where s.assignment_id = dr.assignment_id and s.student_id = dr.student_id) as submission_id from turnin.draft_revisions dr) r
  join turnin.assignments a on a.id = r.assignment_id
 where r.student_id = auth.uid() or turnin_private.is_staff(a.course_id, auth.uid());

create or replace view turnin.v_integrity_summary as
select s.id as submission_id, s.assignment_id, s.student_id,
       coalesce(i.typed_chars, 0) as typed_chars, coalesce(i.blocked_paste_chars, 0) as blocked_paste_chars, coalesce(i.unexplained_chars, 0) as unexplained_chars,
       coalesce(i.blur_count, 0) as blur_count, coalesce(i.blur_seconds, 0) as blur_seconds, coalesce(i.revisions, 0) as revisions,
       (coalesce(i.active_seconds, 0) / 60)::int as active_minutes, coalesce(i.risk, 'low') as risk, coalesce(i.reasons, '{}') as reasons,
       coalesce(i.paste_attempts, 0) as paste_attempts, coalesce(i.run_count, 0) as run_count
  from turnin.submissions s
  join turnin.assignments a on a.id = s.assignment_id
  left join turnin.integrity_stats i on i.assignment_id = s.assignment_id and i.student_id = s.student_id
 where s.status <> 'draft' and turnin_private.is_staff(a.course_id, auth.uid());

create or replace view turnin.v_submissions as
select s.id, s.assignment_id, a.course_id,
       s.status, turnin_private.status_text(s.status, s.excused, s.is_late, s.grade_published_at) as my_status,
       s.answer_text, s.code, s.quiz_answers, turnin_private.att_json('submission', s.id) as attachments,
       s.version, s.submitted_at, s.is_late, s.receipt_hash, s.auto_score, s.score, s.feedback, s.rubric_scores, s.grade_published_at, s.returned_note, s.updated_at,
       s.student_id, p.full_name as student_name, p.roll_no,
       coalesce(i.unexplained_chars, 0) as unexplained_chars, coalesce(i.blocked_paste_chars, 0) as paste_blocked,
       (select max(m.score) from turnin.similarity_matches m where m.status <> 'dismissed' and s.id in (m.submission_a, m.submission_b)) as similarity_max,
       coalesce(i.risk, 'low') as risk,
       jsonb_build_object('late', s.is_late, 'late_days', s.late_days, 'penalty_pct', s.penalty_pct, 'reasons', coalesce(to_jsonb(i.reasons), '[]'::jsonb),
                          'excused', s.excused, 'case_open', exists (select 1 from turnin.integrity_cases c where c.submission_id = s.id and c.status <> 'resolved')) as flags
  from turnin.submissions s
  join turnin.assignments a on a.id = s.assignment_id
  join turnin.profiles p on p.id = s.student_id
  left join turnin.integrity_stats i on i.assignment_id = s.assignment_id and i.student_id = s.student_id
 where s.status <> 'draft' and turnin_private.is_staff(a.course_id, auth.uid());

create or replace view turnin.v_similarity_matches as
select m.id, m.assignment_id, m.submission_a, m.submission_b, pa.full_name as name_a, pb.full_name as name_b, m.score, m.kind, m.ranges, m.status, m.note, m.decided_at
  from turnin.similarity_matches m
  join turnin.assignments a on a.id = m.assignment_id
  join turnin.submissions sa on sa.id = m.submission_a join turnin.profiles pa on pa.id = sa.student_id
  join turnin.submissions sb on sb.id = m.submission_b join turnin.profiles pb on pb.id = sb.student_id
 where turnin_private.is_prof(a.course_id, auth.uid());

create or replace view turnin.v_my_cases as
select c.id, c.assignment_id, a.title as assignment_title, c.status, c.professor_note, c.student_response as my_response, c.created_at,
       c.outcome, case when c.status = 'resolved' then c.resolution_note end as resolution_note
  from turnin.integrity_cases c join turnin.assignments a on a.id = c.assignment_id
 where c.student_id = auth.uid();
