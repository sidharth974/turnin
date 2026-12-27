-- Turnin 11: follow-ups from the app agents
--  1. mark_answer      2. v_mod_log target columns
--  3. banned members in v_group_members (moderators only)    4. v_regrade_windows

-- 1. mark_answer ------------------------------------------------------------
create or replace function turnin.mark_answer(p_reply uuid, p_on boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); r turnin.doubt_replies; d turnin.doubts; v_on boolean := coalesce(p_on, true); v_left int;
begin
  select * into r from turnin.doubt_replies where id = p_reply for update;
  if not found then raise exception 'not_found'; end if;
  select * into d from turnin.doubts where id = r.doubt_id for update;
  if not turnin_private.doubt_visible(d, v_uid) then raise exception 'not_found'; end if;
  if not turnin_private.is_staff(d.course_id, v_uid) then raise exception 'forbidden'; end if;
  if r.is_answer = v_on then return; end if;   -- idempotent
  update turnin.doubt_replies set is_answer = v_on where id = p_reply;
  select count(*) into v_left from turnin.doubt_replies where doubt_id = d.id and is_answer;
  if v_on then
    update turnin.doubts set status = case when status = 'open' then 'answered' else status end,
           answered_at = coalesce(answered_at, now()) where id = d.id;
    if d.author_id <> v_uid then
      perform turnin_private.notify(d.author_id, 'doubt_answered', 'Your doubt has an answer', left(d.title, 120),
        jsonb_build_object('type','doubt','id',d.id,'course_id',d.course_id));
    end if;
  elsif v_left = 0 then
    update turnin.doubts set status = case when status = 'answered' then 'open' else status end, answered_at = null where id = d.id;
  end if;
  perform turnin_private.audit(case when v_on then 'doubt_answer_marked' else 'doubt_answer_unmarked' end, 'doubt_reply', p_reply,
    jsonb_build_object('doubt', d.id, 'course_id', d.course_id));
end $$;

-- 2. v_mod_log: append exact target columns ---------------------------------
create or replace view turnin.v_mod_log as
select l.id, l.group_id, m.full_name as moderator_name, l.action, t.full_name as target_name, l.reason, l.created_at,
       l.target_ref, l.target_kind, l.target_user as target_user_id
  from turnin.mod_log l join turnin.profiles m on m.id = l.moderator_id left join turnin.profiles t on t.id = l.target_user
 where turnin_private.can_read_group(l.group_id, auth.uid());

-- 3. v_group_members: banned rows, visible to moderators only -----------------
create or replace view turnin.v_group_members as
select m.group_id, m.user_id, p.full_name, p.avatar_code, m.role, m.joined_at, false as is_banned, null::text as banned_reason
  from turnin.group_members m join turnin.profiles p on p.id = m.user_id
 where turnin_private.can_read_group(m.group_id, auth.uid())
union all
select b.group_id, b.user_id, p.full_name, p.avatar_code, 'member'::text, b.at, true, b.reason
  from turnin.group_bans b join turnin.profiles p on p.id = b.user_id
 where turnin_private.is_group_mod(b.group_id, auth.uid());

-- 4. v_regrade_windows ----------------------------------------------------------
create or replace view turnin.v_regrade_windows as
select s.id as submission_id, s.assignment_id, a.course_id,
       s.grade_published_at + make_interval(days => c.regrade_window_days) as window_ends_at,
       (now() <= s.grade_published_at + make_interval(days => c.regrade_window_days)
          and not exists (select 1 from turnin.regrade_requests r where r.submission_id = s.id and r.status = 'open')
          and turnin_private.is_student(a.course_id, auth.uid())) as can_request,
       exists (select 1 from turnin.regrade_requests r where r.submission_id = s.id and r.status = 'open') as has_open_request
  from turnin.submissions s
  join turnin.assignments a on a.id = s.assignment_id
  join turnin.courses c on c.id = a.course_id
 where s.student_id = auth.uid() and s.grade_published_at is not null and s.score is not null;

do $$ begin perform turnin_private.apply_grants(); end $$;
