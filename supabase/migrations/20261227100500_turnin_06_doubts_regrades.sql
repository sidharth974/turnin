-- Turnin 06: doubts (with anonymity to peers), replies, helpful marks, regrade requests

create table if not exists turnin.doubts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references turnin.courses(id) on delete cascade,
  assignment_id uuid references turnin.assignments(id) on delete set null,
  question_ref text check (question_ref is null or char_length(question_ref) <= 120),
  title text not null check (char_length(title) between 3 and 200),
  body text not null default '' check (char_length(body) <= 8000),
  visibility text not null default 'public' check (visibility in ('private','public')),
  anonymous boolean not null default false,
  author_id uuid not null references turnin.profiles(id) on delete cascade,
  status text not null default 'open' check (status in ('open','answered','resolved')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  resolved_at timestamptz,
  sla_due_at timestamptz,
  sla_nudged_at timestamptz
);
create index if not exists doubts_course_idx on turnin.doubts (course_id, created_at desc);
create index if not exists doubts_title_trgm on turnin.doubts using gin ((title || ' ' || body) extensions.gin_trgm_ops);
alter table turnin.doubts enable row level security;

create table if not exists turnin.doubt_replies (
  id uuid primary key default gen_random_uuid(),
  doubt_id uuid not null references turnin.doubts(id) on delete cascade,
  author_id uuid not null references turnin.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 8000),
  is_answer boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists doubt_replies_idx on turnin.doubt_replies (doubt_id, created_at);
alter table turnin.doubt_replies enable row level security;

create table if not exists turnin.doubt_reactions (
  reply_id uuid not null references turnin.doubt_replies(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);
alter table turnin.doubt_reactions enable row level security;

-- Identity-free change feed for Realtime (clients refetch the views on an event).
create table if not exists turnin.doubt_events (
  id bigint generated always as identity primary key,
  course_id uuid not null references turnin.courses(id) on delete cascade,
  doubt_id uuid not null,
  kind text not null check (kind in ('doubt','reply','status')),
  audience text not null check (audience in ('course','staff')),
  created_at timestamptz not null default now()
);
create index if not exists doubt_events_course_idx on turnin.doubt_events (course_id, id desc);
alter table turnin.doubt_events enable row level security;

create or replace function turnin_private.doubt_visible(d turnin.doubts, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select turnin_private.is_member(d.course_id, p_uid)
     and (d.author_id = p_uid or d.visibility = 'public' or turnin_private.is_staff(d.course_id, p_uid))
$$;

create or replace function turnin_private.doubts_events_trg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_course uuid; v_vis text; v_doubt uuid; v_kind text;
begin
  if tg_table_name = 'doubts' then
    v_course := new.course_id; v_vis := new.visibility; v_doubt := new.id;
    v_kind := case when tg_op = 'INSERT' then 'doubt' else 'status' end;
    if tg_op = 'UPDATE' and new.status = old.status then return null; end if;
  else
    select course_id, visibility into v_course, v_vis from turnin.doubts where id = new.doubt_id; v_doubt := new.doubt_id; v_kind := 'reply';
  end if;
  insert into turnin.doubt_events (course_id, doubt_id, kind, audience) values (v_course, v_doubt, v_kind, case when v_vis = 'public' then 'course' else 'staff' end);
  return null;
end $$;
drop trigger if exists doubts_events_ai on turnin.doubts;
create trigger doubts_events_ai after insert or update on turnin.doubts for each row execute function turnin_private.doubts_events_trg();
drop trigger if exists doubt_replies_events_ai on turnin.doubt_replies;
create trigger doubt_replies_events_ai after insert on turnin.doubt_replies for each row execute function turnin_private.doubts_events_trg();

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
create or replace view turnin.v_doubts as
select d.id, d.course_id, d.assignment_id, d.question_ref, d.title, d.body, d.visibility, d.status,
       case when not d.anonymous or d.author_id = auth.uid() or turnin_private.is_staff(d.course_id, auth.uid()) then d.author_id end as author_id,
       case when not d.anonymous or d.author_id = auth.uid() or turnin_private.is_staff(d.course_id, auth.uid()) then p.full_name else 'Anonymous' end as author_name,
       (d.author_id = auth.uid()) as is_mine,
       (select count(*) from turnin.doubt_replies r where r.doubt_id = d.id)::int as reply_count,
       (select count(*) from turnin.doubt_reactions x join turnin.doubt_replies r on r.id = x.reply_id where r.doubt_id = d.id)::int as helpful_count,
       d.created_at, d.answered_at, d.sla_due_at, turnin_private.att_json('doubt', d.id) as attachments, d.anonymous as is_anonymous
  from turnin.doubts d join turnin.profiles p on p.id = d.author_id
 where turnin_private.doubt_visible(d, auth.uid());

create or replace view turnin.v_doubt_replies as
select r.id, r.doubt_id,
       case when masked.m then null else r.author_id end as author_id,
       case when masked.m then 'Anonymous' else p.full_name end as author_name,
       case when masked.m then 'student' else coalesce(cm.role, p.role) end as author_role,
       r.body, r.is_answer,
       (select count(*) from turnin.doubt_reactions x where x.reply_id = r.id)::int as helpful_count,
       exists (select 1 from turnin.doubt_reactions x where x.reply_id = r.id and x.user_id = auth.uid()) as i_marked_helpful,
       r.created_at, turnin_private.att_json('doubt_reply', r.id) as attachments
  from turnin.doubt_replies r
  join turnin.doubts d on d.id = r.doubt_id
  join turnin.profiles p on p.id = r.author_id
  left join turnin.course_members cm on cm.course_id = d.course_id and cm.user_id = r.author_id
  cross join lateral (select (d.anonymous and r.author_id = d.author_id and r.author_id <> auth.uid()
                              and not turnin_private.is_staff(d.course_id, auth.uid())) as m) masked
 where turnin_private.doubt_visible(d, auth.uid());

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function turnin.ask_doubt(p_course uuid, p_assignment uuid default null, p_question_ref text default null, p_title text default null,
  p_body text default '', p_visibility text default 'public', p_anonymous boolean default false, p_attachment_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); v_id uuid; c turnin.courses; v_name text;
begin
  if not turnin_private.is_student(p_course, v_uid) then raise exception 'not_member'; end if;
  perform turnin_private.rate_check('ask_doubt');
  if p_visibility not in ('private','public') then raise exception 'invalid_input'; end if;
  c := turnin_private.course_row(p_course);
  if p_assignment is not null and not exists (select 1 from turnin.assignments a where a.id = p_assignment and a.course_id = p_course and a.status in ('published','closed')) then raise exception 'invalid_input'; end if;
  insert into turnin.doubts (course_id, assignment_id, question_ref, title, body, visibility, anonymous, author_id, sla_due_at)
  values (p_course, p_assignment, nullif(btrim(coalesce(p_question_ref, '')), ''), turnin_private.chk_text(p_title, 3, 200), coalesce(p_body, ''), p_visibility,
          coalesce(p_anonymous, false), v_uid, now() + make_interval(hours => turnin_private.cfg_num('doubt_sla_hours', 48)::int))
  returning id into v_id;
  perform turnin_private.link_attachments(p_attachment_ids, v_uid, 'doubt', p_course, 'doubt', v_id, 5);
  select case when coalesce(p_anonymous, false) then 'A student' else full_name end into v_name from turnin.profiles where id = v_uid;
  perform turnin_private.notify_course_staff(p_course, 'doubt_new', v_name || ' asked: ' || left(p_title, 100), c.code,
    jsonb_build_object('type','doubt','id',v_id,'course_id',p_course));
  return v_id;
exception when check_violation then raise exception 'invalid_input';
end $$;

create or replace function turnin.reply_doubt(p_doubt uuid, p_body text, p_is_answer boolean default false, p_attachment_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); d turnin.doubts; v_id uuid; v_staff boolean; v_name text;
begin
  select * into d from turnin.doubts where id = p_doubt;
  if not found or not turnin_private.doubt_visible(d, v_uid) then raise exception 'not_found'; end if;
  v_staff := turnin_private.is_staff(d.course_id, v_uid);
  perform turnin_private.rate_check('reply_doubt');
  if d.status = 'resolved' and not v_staff then raise exception 'doubt_resolved'; end if;
  if coalesce(p_is_answer, false) and not v_staff then raise exception 'forbidden'; end if;
  insert into turnin.doubt_replies (doubt_id, author_id, body, is_answer) values (p_doubt, v_uid, turnin_private.chk_text(p_body, 1, 8000), coalesce(p_is_answer, false)) returning id into v_id;
  perform turnin_private.link_attachments(p_attachment_ids, v_uid, 'doubt', d.course_id, 'doubt_reply', v_id, 5);
  select full_name into v_name from turnin.profiles where id = v_uid;
  if v_staff then
    update turnin.doubts set status = case when status = 'open' then 'answered' else status end, answered_at = coalesce(answered_at, now()) where id = p_doubt;
  elsif v_uid = d.author_id and d.status = 'answered' then
    update turnin.doubts set status = 'open' where id = p_doubt;
  end if;
  if v_uid <> d.author_id then
    perform turnin_private.notify(d.author_id, 'doubt_reply', v_name || ' replied to your doubt', left(d.title, 120),
      jsonb_build_object('type','doubt','id',p_doubt,'course_id',d.course_id));
  else
    perform turnin_private.notify_course_staff(d.course_id, 'doubt_followup', 'Follow-up on a doubt', left(d.title, 120),
      jsonb_build_object('type','doubt','id',p_doubt,'course_id',d.course_id), v_uid);
  end if;
  return v_id;
end $$;

create or replace function turnin.set_doubt_status(p_doubt uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); d turnin.doubts; v_staff boolean;
begin
  select * into d from turnin.doubts where id = p_doubt;
  if not found or not turnin_private.doubt_visible(d, v_uid) then raise exception 'not_found'; end if;
  v_staff := turnin_private.is_staff(d.course_id, v_uid);
  if p_status not in ('open','answered','resolved') then raise exception 'invalid_input'; end if;
  if not v_staff and not (d.author_id = v_uid and p_status in ('open','resolved')) then raise exception 'forbidden'; end if;
  update turnin.doubts set status = p_status, resolved_at = case when p_status = 'resolved' then now() else null end,
         answered_at = case when p_status = 'answered' then coalesce(answered_at, now()) else answered_at end where id = p_doubt;
  if v_staff and p_status = 'resolved' and d.author_id <> v_uid then
    perform turnin_private.notify(d.author_id, 'doubt_resolved', 'Your doubt was marked resolved', left(d.title, 120), jsonb_build_object('type','doubt','id',p_doubt,'course_id',d.course_id));
  end if;
end $$;

create or replace function turnin.mark_helpful(p_reply uuid, p_on boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); r turnin.doubt_replies; d turnin.doubts;
begin
  select * into r from turnin.doubt_replies where id = p_reply;
  if not found then raise exception 'not_found'; end if;
  select * into d from turnin.doubts where id = r.doubt_id;
  if not turnin_private.doubt_visible(d, v_uid) then raise exception 'not_found'; end if;
  if r.author_id = v_uid then raise exception 'forbidden'; end if;
  if coalesce(p_on, true) then
    insert into turnin.doubt_reactions (reply_id, user_id) values (p_reply, v_uid) on conflict do nothing;
  else
    delete from turnin.doubt_reactions where reply_id = p_reply and user_id = v_uid;
  end if;
end $$;

create or replace function turnin.similar_doubts(p_course uuid, p_text text)
returns setof turnin.v_doubts language plpgsql security definer set search_path = '' as $$
begin
  if not turnin_private.is_member(p_course, auth.uid()) then raise exception 'not_member'; end if;
  if p_text is null or char_length(btrim(p_text)) < 3 then return; end if;
  return query
    select v.* from turnin.v_doubts v
     where v.course_id = p_course and extensions.similarity(v.title || ' ' || v.body, left(p_text, 2000)) > 0.1
     order by extensions.similarity(v.title || ' ' || v.body, left(p_text, 2000)) desc, v.created_at desc limit 5;
end $$;

-- ---------------------------------------------------------------------------
-- Regrades
-- ---------------------------------------------------------------------------
create table if not exists turnin.regrade_requests (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references turnin.submissions(id) on delete cascade,
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  student_id uuid not null references turnin.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 2000),
  status text not null default 'open' check (status in ('open','accepted','rejected','withdrawn')),
  response text check (response is null or char_length(response) <= 4000),
  old_score numeric,
  new_score numeric,
  window_ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references turnin.profiles(id) on delete set null,
  nudged_at timestamptz
);
create unique index if not exists regrade_one_open on turnin.regrade_requests (submission_id) where status = 'open';
alter table turnin.regrade_requests enable row level security;

create or replace view turnin.v_regrades as
select r.id, r.submission_id, r.assignment_id, a.title as assignment_title, r.student_id,
       case when turnin_private.is_staff(a.course_id, auth.uid()) then p.full_name end as student_name,
       r.reason, r.status, r.response, r.old_score, r.new_score, r.window_ends_at, r.created_at, r.decided_at, a.course_id
  from turnin.regrade_requests r join turnin.assignments a on a.id = r.assignment_id join turnin.profiles p on p.id = r.student_id
 where r.student_id = auth.uid() or turnin_private.is_staff(a.course_id, auth.uid());

create or replace function turnin.request_regrade(p_submission uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); s turnin.submissions; a turnin.assignments; c turnin.courses; v_id uuid; v_end timestamptz; v_name text;
begin
  select * into s from turnin.submissions where id = p_submission and student_id = v_uid;
  if not found then raise exception 'not_found'; end if;
  select * into a from turnin.assignments where id = s.assignment_id;
  select * into c from turnin.courses where id = a.course_id;
  if not turnin_private.is_student(c.id, v_uid) then raise exception 'not_member'; end if;
  perform turnin_private.rate_check('regrade');
  if s.grade_published_at is null or s.score is null then raise exception 'not_graded'; end if;
  v_end := s.grade_published_at + make_interval(days => c.regrade_window_days);
  if now() > v_end then raise exception 'regrade_window_closed'; end if;
  insert into turnin.regrade_requests (submission_id, assignment_id, student_id, reason, old_score, window_ends_at)
  values (s.id, a.id, v_uid, turnin_private.chk_text(p_reason, 10, 2000), s.score, v_end) returning id into v_id;
  select full_name into v_name from turnin.profiles where id = v_uid;
  perform turnin_private.notify_course_staff(c.id, 'regrade_requested', v_name || ' requested a regrade', a.title,
    jsonb_build_object('type','regrade','id',v_id,'course_id',c.id));
  return v_id;
exception when unique_violation then raise exception 'regrade_already_open';
end $$;

create or replace function turnin.withdraw_regrade(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid();
begin
  update turnin.regrade_requests set status = 'withdrawn', decided_at = now() where id = p_request and student_id = v_uid and status = 'open';
  if not found then raise exception 'not_found'; end if;
end $$;

create or replace function turnin.decide_regrade(p_request uuid, p_decision text, p_response text default null, p_new_score numeric default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); r turnin.regrade_requests; a turnin.assignments;
begin
  select * into r from turnin.regrade_requests where id = p_request for update;
  if not found then raise exception 'not_found'; end if;
  select * into a from turnin.assignments where id = r.assignment_id;
  if not turnin_private.is_staff(a.course_id, v_uid) then raise exception 'forbidden'; end if;
  if r.status <> 'open' then raise exception 'invalid_state'; end if;
  if p_decision not in ('accepted','rejected') or (p_response is not null and char_length(p_response) > 4000) then raise exception 'invalid_input'; end if;
  if p_decision = 'accepted' then
    if p_new_score is null or p_new_score < 0 or p_new_score > a.points then raise exception 'invalid_score'; end if;
    perform set_config('turnin.quiet', '1', true);
    update turnin.submissions set score = p_new_score, graded_by = v_uid, graded_at = now() where id = r.submission_id;
    perform set_config('turnin.quiet', '', true);
  end if;
  update turnin.regrade_requests set status = p_decision, response = p_response, new_score = case when p_decision = 'accepted' then p_new_score end,
         decided_at = now(), decided_by = v_uid where id = p_request;
  perform turnin_private.audit('regrade_' || p_decision, 'regrade', p_request, jsonb_build_object('old', r.old_score, 'new', p_new_score));
  perform turnin_private.notify(r.student_id, 'regrade_decision', 'Regrade ' || p_decision || ': ' || a.title, coalesce(p_response, ''),
    jsonb_build_object('type','regrade','id',p_request,'course_id',a.course_id,'assignment_id',a.id));
end $$;
