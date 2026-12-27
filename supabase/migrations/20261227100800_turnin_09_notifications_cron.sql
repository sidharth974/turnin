-- Turnin 09: notifications, stats views, reminders, tick(), push dispatch, realtime, cron

create or replace view turnin.v_notifications as
select n.id, n.kind, n.title, n.body, n.ref, n.read_at, n.created_at from turnin.notifications n where n.user_id = auth.uid();

create or replace function turnin.mark_notifications_read(p_ids uuid[] default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid();
begin
  update turnin.notifications set read_at = now() where user_id = v_uid and read_at is null and (p_ids is null or id = any (p_ids));
end $$;

-- Realtime reads these two tables directly; RLS limits rows (own notifications; course doubt events).
create or replace function turnin.can_see_doubt_event(p_course uuid, p_audience text)
returns boolean language sql stable security definer set search_path = '' as $$
  select turnin_private.is_member(p_course, auth.uid()) and (p_audience = 'course' or turnin_private.is_staff(p_course, auth.uid()))
$$;
drop policy if exists turnin_notifications_own on turnin.notifications;
create policy turnin_notifications_own on turnin.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists turnin_doubt_events_member on turnin.doubt_events;
create policy turnin_doubt_events_member on turnin.doubt_events for select to authenticated using (turnin.can_see_doubt_event(course_id, audience));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table turnin.notifications; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table turnin.doubt_events; exception when duplicate_object then null; end;
  end if;
exception when insufficient_privilege then raise notice 'turnin: could not add tables to supabase_realtime (insufficient privilege); add manually';
end $$;

-- ---------------------------------------------------------------------------
-- Student / professor dashboards
-- ---------------------------------------------------------------------------
create or replace view turnin.v_my_stats as
select case when p.last_on_time_on >= current_date - 1 then p.streak_current else 0 end as streak_current,
       p.streak_best,
       (select count(*) from turnin.submissions s where s.student_id = p.id and s.status <> 'draft')::int as submitted_total,
       (select count(*) from turnin.submissions s where s.student_id = p.id and s.status <> 'draft' and not s.is_late)::int as on_time_total,
       coalesce((select round(count(*) filter (where not s.is_late)::numeric / nullif(count(*), 0), 3) from turnin.submissions s where s.student_id = p.id and s.status <> 'draft'), 0) as on_time_rate,
       (select round(avg(s.score / a.points * 100), 1) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id
         where s.student_id = p.id and s.grade_published_at is not null and a.points > 0) as avg_score_pct,
       (select count(*) from turnin.assignments a join turnin.course_members m on m.course_id = a.course_id and m.user_id = p.id and m.role = 'student'
         where a.status = 'published' and a.due_at > now() and a.due_at <= now() + interval '7 days'
           and not exists (select 1 from turnin.submissions s where s.assignment_id = a.id and s.student_id = p.id and (s.status in ('submitted','graded') or s.excused)))::int as due_this_week,
       (select count(*) from turnin.doubts d where d.author_id = p.id and d.status <> 'resolved')::int as open_doubts
  from turnin.profiles p where p.id = auth.uid();

create or replace view turnin.v_course_progress as
select m.course_id,
       (select count(*) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id where a.course_id = m.course_id and s.student_id = m.user_id and s.grade_published_at is not null)::int as graded_count,
       (select count(*) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id where a.course_id = m.course_id and s.student_id = m.user_id and s.status <> 'draft')::int as submitted_count,
       t.total::int as total_assignments,
       (select round(avg(s.score / a.points * 100), 1) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id
         where a.course_id = m.course_id and s.student_id = m.user_id and s.grade_published_at is not null and a.points > 0) as avg_score_pct,
       case when t.total = 0 then 0 else least(1, round((select count(*) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id
         where a.course_id = m.course_id and s.student_id = m.user_id and (s.status <> 'draft' or s.excused) and a.status in ('published','closed'))::numeric / t.total, 3)) end as progress
  from turnin.course_members m
  cross join lateral (select count(*) as total from turnin.assignments a where a.course_id = m.course_id and a.status in ('published','closed')) t
 where m.user_id = auth.uid() and m.role = 'student';

create or replace view turnin.v_grade_book as
select a.course_id, a.id as assignment_id, m.user_id as student_id, p.full_name as student_name, p.roll_no,
       turnin_private.status_text(s.status, s.excused, s.is_late, s.grade_published_at) as status, s.score, a.points, coalesce(s.is_late, false) as is_late,
       (s.grade_published_at is not null) as published
  from turnin.assignments a
  join turnin.course_members m on m.course_id = a.course_id and m.role = 'student'
  join turnin.profiles p on p.id = m.user_id
  left join turnin.submissions s on s.assignment_id = a.id and s.student_id = m.user_id
 where a.status in ('published','closed') and turnin_private.is_staff(a.course_id, auth.uid());

create or replace view turnin.v_class_health as
select m.course_id, m.user_id as student_id, p.full_name as student_name,
       x.submitted::int, x.missing::int, x.late::int, x.avg_score_pct, x.last_active_at,
       (x.missing >= 2 or (x.graded >= 2 and x.avg_score_pct < 50) or (x.last_active_at is not null and x.last_active_at < now() - interval '14 days' and x.missing >= 1)) as at_risk
  from turnin.course_members m
  join turnin.profiles p on p.id = m.user_id
  cross join lateral (
    select count(*) filter (where s.status <> 'draft') as submitted,
           count(*) filter (where a.due_at is not null and a.due_at < now() and coalesce(s.status, 'draft') in ('draft','returned') and not coalesce(s.excused, false)) as missing,
           count(*) filter (where s.is_late and s.status <> 'draft') as late,
           count(*) filter (where s.grade_published_at is not null) as graded,
           round(avg(s.score / nullif(a.points, 0) * 100) filter (where s.grade_published_at is not null), 1) as avg_score_pct,
           greatest(max(s.updated_at), (select max(e.at) from turnin.editor_events e join turnin.assignments ea on ea.id = e.assignment_id where ea.course_id = m.course_id and e.student_id = m.user_id)) as last_active_at
      from turnin.assignments a left join turnin.submissions s on s.assignment_id = a.id and s.student_id = m.user_id
     where a.course_id = m.course_id and a.status in ('published','closed')) x
 where m.role = 'student' and turnin_private.is_staff(m.course_id, auth.uid());

create or replace view turnin.v_admin_overview as
select (select count(*) from turnin.profiles)::int as users,
       (select count(*) from turnin.profiles where role = 'student')::int as students,
       (select count(*) from turnin.profiles where role = 'professor')::int as professors,
       (select count(*) from turnin.courses)::int as courses,
       (select count(*) from turnin.submissions where status <> 'draft')::int as submissions,
       (select count(*) from turnin.reports where status = 'open')::int as open_reports
 where turnin_private.is_admin(auth.uid());

create or replace function turnin.weekly_recap()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); v_start timestamptz := date_trunc('week', now()); r jsonb;
begin
  select jsonb_build_object(
    'week_start', v_start,
    'submitted', (select count(*) from turnin.submissions s where s.student_id = v_uid and s.submitted_at >= v_start),
    'on_time', (select count(*) from turnin.submissions s where s.student_id = v_uid and s.submitted_at >= v_start and not s.is_late),
    'graded', (select count(*) from turnin.submissions s where s.student_id = v_uid and s.grade_published_at >= v_start),
    'avg_score_pct', (select round(avg(s.score / a.points * 100), 1) from turnin.submissions s join turnin.assignments a on a.id = s.assignment_id where s.student_id = v_uid and s.grade_published_at >= v_start and a.points > 0),
    'streak_current', (select case when p.last_on_time_on >= current_date - 1 then p.streak_current else 0 end from turnin.profiles p where p.id = v_uid),
    'streak_best', (select streak_best from turnin.profiles where id = v_uid),
    'due_next_week', (select count(*) from turnin.assignments a join turnin.course_members m on m.course_id = a.course_id and m.user_id = v_uid and m.role = 'student'
                       where a.status = 'published' and a.due_at between now() and now() + interval '7 days'),
    'doubts_answered', (select count(*) from turnin.doubts d where d.author_id = v_uid and d.answered_at >= v_start)) into r;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- Scheduler
-- ---------------------------------------------------------------------------
create table if not exists turnin.reminders_sent (
  assignment_id uuid not null references turnin.assignments(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  kind text not null check (kind in ('24h','2h')),
  sent_at timestamptz not null default now(),
  primary key (assignment_id, user_id, kind)
);
alter table turnin.reminders_sent enable row level security;

-- Call an edge function through pg_net. Config (operator-set, never committed): app_config.functions_url
-- (e.g. https://<ref>.supabase.co/functions/v1) and the shared secret as turnin_private.secrets 'cron_secret'
-- (or Vault secret 'turnin_cron_secret'), sent as header x-cron-secret; optional 'service_role_key' secret adds a bearer token.
-- Returns false (does nothing) when unconfigured or pg_net is missing.
create or replace function turnin_private.invoke_function(p_name text, p_body jsonb default '{}'::jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_url text := nullif(btrim(turnin_private.cfg('functions_url', '""'::jsonb) #>> '{}'), ''); v_cron text := turnin_private.secret('cron_secret');
  v_key text := turnin_private.secret('service_role_key'); v_h jsonb;
begin
  if v_url is null or v_cron is null or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return false; end if;
  v_h := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_cron);
  if v_key is not null then v_h := v_h || jsonb_build_object('Authorization', 'Bearer ' || v_key); end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)' using rtrim(v_url, '/') || '/' || p_name, coalesce(p_body, '{}'::jsonb), v_h;
  return true;
end $$;

create table if not exists turnin.push_tickets (
  ticket_id text primary key,
  token text not null,
  notification_id uuid,
  created_at timestamptz not null default now()
);
alter table turnin.push_tickets enable row level security;

create or replace function turnin_private.send_reminders(p_kind text, p_from interval, p_to interval)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with ins as (
    insert into turnin.reminders_sent (assignment_id, user_id, kind)
    select a.id, m.user_id, p_kind
      from turnin.assignments a join turnin.course_members m on m.course_id = a.course_id and m.role = 'student'
     where a.status = 'published' and a.due_at > now() + p_from and a.due_at <= now() + p_to
       and not exists (select 1 from turnin.submissions s where s.assignment_id = a.id and s.student_id = m.user_id and (s.status in ('submitted','graded') or s.excused))
    on conflict do nothing
    returning assignment_id, user_id)
  select count(*) into n from (
    select turnin_private.notify(i.user_id, 'deadline_reminder',
             (case p_kind when '2h' then 'Due in about 2 hours: ' else 'Due within 24 hours: ' end) || a.title, c.code,
             jsonb_build_object('type','assignment','id',a.id,'course_id',a.course_id)) as x
      from ins i join turnin.assignments a on a.id = i.assignment_id join turnin.courses c on c.id = a.course_id) q;
  return n;
end $$;

create or replace function turnin_private.tick()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare res jsonb := '{}'::jsonb; r record; n int; v_errors jsonb := '[]'::jsonb; v_bad uuid; ok boolean;
begin
  -- 1. publish scheduled assignments
  begin
    n := 0;
    for r in select id, created_by, title from turnin.assignments where status = 'scheduled' and publish_at <= now() order by publish_at for update skip locked loop
      begin
        update turnin.assignments set status = 'published' where id = r.id; n := n + 1;
      exception when others then
        update turnin.assignments set status = 'draft' where id = r.id;
        perform turnin_private.notify(r.created_by, 'publish_failed', 'Could not publish: ' || r.title, sqlerrm, jsonb_build_object('type','assignment','id',r.id));
      end;
    end loop;
    res := res || jsonb_build_object('published', n);
  exception when others then v_errors := v_errors || to_jsonb('publish: ' || sqlerrm); end;

  -- 2. deadline reminders
  begin
    res := res || jsonb_build_object('reminders_24h', turnin_private.send_reminders('24h', interval '2 hours', interval '24 hours'),
                                     'reminders_2h', turnin_private.send_reminders('2h', interval '0', interval '2 hours'));
  exception when others then v_errors := v_errors || to_jsonb('reminders: ' || sqlerrm); end;

  -- 3. doubt SLA nudges (once per doubt)
  begin
    with d as (update turnin.doubts set sla_nudged_at = now() where status = 'open' and sla_due_at < now() and sla_nudged_at is null returning id, course_id, title)
    select count(*) into n from (select turnin_private.notify_course_staff(d.course_id, 'doubt_sla', 'Doubt waiting past SLA', left(d.title, 120),
             jsonb_build_object('type','doubt','id',d.id,'course_id',d.course_id)) from d) q;
    res := res || jsonb_build_object('doubt_nudges', n);
  exception when others then v_errors := v_errors || to_jsonb('doubts: ' || sqlerrm); end;

  -- 4. open regrade requests waiting more than 3 days (once)
  begin
    with g as (update turnin.regrade_requests set nudged_at = now() where status = 'open' and created_at < now() - interval '3 days' and nudged_at is null returning id, assignment_id)
    select count(*) into n from (select turnin_private.notify_course_staff(a.course_id, 'regrade_waiting', 'Regrade request waiting', a.title,
             jsonb_build_object('type','regrade','id',g.id,'course_id',a.course_id)) from g join turnin.assignments a on a.id = g.assignment_id) q;
    res := res || jsonb_build_object('regrade_nudges', n);
  exception when others then v_errors := v_errors || to_jsonb('regrades: ' || sqlerrm); end;

  -- 5. auto-queue similarity after the deadline
  begin
    if coalesce((turnin_private.cfg('similarity_auto_run', 'true'::jsonb) #>> '{}')::boolean, true) then
      with a as (
        update turnin.assignments x set similarity_queued_at = now()
         where x.kind in ('written','code') and x.status in ('published','closed') and x.similarity_queued_at is null
           and (x.status = 'closed' or (x.due_at is not null and turnin_private.effective_cutoff(x.id, null) < now()))
           and (select count(*) from turnin.submissions s where s.assignment_id = x.id and s.status <> 'draft') >= 2
        returning x.id)
      insert into turnin.similarity_queue (assignment_id) select id from a;
      get diagnostics n = row_count;
      res := res || jsonb_build_object('similarity_queued', n);
    end if;
  exception when others then v_errors := v_errors || to_jsonb('similarity_queue: ' || sqlerrm); end;

  -- 6. dispatch similarity runs; requeue stale ones
  begin
    update turnin.similarity_queue set status = case when attempts >= 3 then 'failed' else 'queued' end, error = 'timeout'
     where status = 'running' and started_at < now() - interval '15 minutes';
    n := 0;
    for r in select id, assignment_id from turnin.similarity_queue where status = 'queued' order by requested_at limit 5 for update skip locked loop
      ok := turnin_private.invoke_function('turnin-similarity', jsonb_build_object('assignment_id', r.assignment_id, 'queue_id', r.id));
      if ok then
        update turnin.similarity_queue set status = 'running', started_at = now(), attempts = attempts + 1 where id = r.id; n := n + 1;
      end if;
    end loop;
    res := res || jsonb_build_object('similarity_dispatched', n);
  exception when others then v_errors := v_errors || to_jsonb('similarity_dispatch: ' || sqlerrm); end;

  -- 7. push delivery (the function claims rows via turnin_private.claim_pushes)
  begin
    if exists (select 1 from turnin.notifications where push_claimed_at is null and created_at > now() - interval '1 day' limit 1) then
      res := res || jsonb_build_object('push_invoked', turnin_private.invoke_function('turnin-push', '{}'::jsonb));
    end if;
  exception when others then v_errors := v_errors || to_jsonb('push: ' || sqlerrm); end;

  -- 8. housekeeping
  begin
    update turnin.attachments set status = 'rejected', reject_reason = 'expired' where status = 'pending' and created_at < now() - interval '1 day';
    delete from turnin_private.rate_limits where window_start < now() - interval '2 days';
    delete from turnin.editor_events where at < now() - interval '180 days';
    delete from turnin.notifications where created_at < now() - interval '180 days';
    update turnin.notifications set push_claimed_at = now(), push_sent_at = now() where push_claimed_at is null and created_at <= now() - interval '2 days';
    -- roster privacy: contact data of removed rows (after retention) and of archived courses is erased; roll number + audit trail stay
    update turnin.course_roster set email = null, phone = null, full_name = '(removed)', user_id = null
     where status = 'removed' and removed_at < now() - make_interval(days => turnin_private.cfg_num('roster_removed_retention_days', 30)::int) and (email is not null or phone is not null or full_name <> '(removed)');
    update turnin.course_roster ro set status = 'removed', removed_at = coalesce(ro.removed_at, now()), email = null, phone = null, full_name = '(removed)', user_id = null
     where ro.status <> 'removed'
       and exists (select 1 from turnin.courses c where c.id = ro.course_id and c.archived)
       and ro.added_at < now() - make_interval(days => turnin_private.cfg_num('roster_archived_retention_days', 365)::int);
  exception when others then v_errors := v_errors || to_jsonb('housekeeping: ' || sqlerrm); end;

  return res || jsonb_build_object('errors', v_errors);
end $$;

-- Edge-function helpers (service role)
create or replace function turnin_private.claim_pushes(p_limit int default 200)
returns table (notification_id uuid, user_id uuid, title text, body text, ref jsonb, token text, platform text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    update turnin.notifications n set push_claimed_at = now()
     where n.id in (select x.id from turnin.notifications x where x.push_claimed_at is null and x.created_at > now() - interval '2 days'
                    order by x.created_at limit greatest(1, least(p_limit, 500)) for update skip locked)
    returning n.id, n.user_id, n.title, n.body, n.ref)
  select c.id, c.user_id, c.title, c.body, c.ref, t.token, t.platform
    from c join turnin.push_tokens t on t.user_id = c.user_id;
  update turnin.notifications n set push_sent_at = now() where n.push_claimed_at >= now() - interval '1 minute' and n.push_sent_at is null
     and not exists (select 1 from turnin.push_tokens t where t.user_id = n.user_id);
end $$;

create or replace function turnin_private.mark_push_sent(p_ids uuid[])
returns void language sql security definer set search_path = '' as $$
  update turnin.notifications set push_sent_at = now() where id = any (p_ids)
$$;
create or replace function turnin_private.drop_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from turnin.push_tokens where token = p_token
$$;

-- pg_cron: every minute (skipped where pg_cron is unavailable)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') or exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('turnin-tick', '* * * * *', 'select turnin_private.tick()');
    exception when others then raise notice 'turnin: pg_cron scheduling skipped (%)', sqlerrm;
    end;
  else
    raise notice 'turnin: pg_cron not available; schedule turnin_private.tick() externally every minute';
  end if;
end $$;
