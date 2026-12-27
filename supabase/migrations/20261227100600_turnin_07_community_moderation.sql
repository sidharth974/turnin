-- Turnin 07: community groups with transparent moderation (real names only, every action in mod_log)

create table if not exists turnin.groups (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references turnin.institutions(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 80),
  topic text check (topic is null or char_length(topic) <= 60),
  description text not null default '' check (char_length(description) <= 2000),
  rules text not null default '' check (char_length(rules) <= 4000),
  visibility text not null default 'public' check (visibility in ('public','private')),
  owner_id uuid not null references turnin.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create unique index if not exists groups_name_uq on turnin.groups (institution_id, lower(name));
alter table turnin.groups enable row level security;

create table if not exists turnin.group_members (
  group_id uuid not null references turnin.groups(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member','moderator','owner')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user_idx on turnin.group_members (user_id);
alter table turnin.group_members enable row level security;

create table if not exists turnin.group_bans (
  group_id uuid not null references turnin.groups(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  banned_by uuid references turnin.profiles(id) on delete set null,
  reason text not null,
  at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table turnin.group_bans enable row level security;

create table if not exists turnin.group_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references turnin.groups(id) on delete cascade,
  author_id uuid not null references turnin.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) between 1 and 10000),
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists group_posts_idx on turnin.group_posts (group_id, created_at desc);
alter table turnin.group_posts enable row level security;

create table if not exists turnin.group_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references turnin.group_posts(id) on delete cascade,
  group_id uuid not null references turnin.groups(id) on delete cascade,
  author_id uuid not null references turnin.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists group_comments_idx on turnin.group_comments (post_id, created_at);
alter table turnin.group_comments enable row level security;

create table if not exists turnin.group_reactions (
  post_id uuid not null references turnin.group_posts(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table turnin.group_reactions enable row level security;

create table if not exists turnin.reports (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references turnin.groups(id) on delete cascade,
  kind text not null check (kind in ('post','comment')),
  ref_id uuid not null,
  reporter_id uuid not null references turnin.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  decided_by uuid references turnin.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, kind, ref_id)
);
alter table turnin.reports enable row level security;

create table if not exists turnin.mod_log (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references turnin.groups(id) on delete cascade,
  moderator_id uuid not null references turnin.profiles(id) on delete cascade,
  action text not null check (action in ('remove','restore','warn','ban','unban','dismiss','promote','demote')),
  target_user uuid references turnin.profiles(id) on delete set null,
  target_kind text,
  target_ref uuid,
  reason text not null check (char_length(reason) between 5 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists mod_log_group_idx on turnin.mod_log (group_id, created_at desc);
alter table turnin.mod_log enable row level security;

create or replace function turnin_private.mod_log_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  raise exception 'mod_log_immutable';
end $$;
drop trigger if exists mod_log_no_change on turnin.mod_log;
create trigger mod_log_no_change before update or delete on turnin.mod_log for each row execute function turnin_private.mod_log_immutable();

-- helpers ---------------------------------------------------------------------
create or replace function turnin_private.group_role(p_group uuid, p_uid uuid default auth.uid())
returns text language sql stable security definer set search_path = '' as $$
  select gm.role from turnin.group_members gm join turnin.profiles p on p.id = gm.user_id where gm.group_id = p_group and gm.user_id = p_uid and p.status = 'active'
$$;
create or replace function turnin_private.is_group_mod(p_group uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(turnin_private.group_role(p_group, p_uid) in ('moderator','owner'), false)
$$;
-- who may read a group's content: members; plus any active member of the institution for public groups
create or replace function turnin_private.can_read_group(p_group uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.groups g join turnin.profiles p on p.id = p_uid and p.status = 'active'
                  where g.id = p_group and (turnin_private.group_role(g.id, p_uid) is not null or (g.visibility = 'public' and g.institution_id = p.institution_id)))
$$;
create or replace function turnin_private.group_writer(p_group uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid := turnin_private.require_uid();
begin
  perform turnin_private.active_profile(v);
  if turnin_private.group_role(p_group, v) is null then raise exception 'not_member'; end if;
  return v;
end $$;

-- views -----------------------------------------------------------------------
create or replace view turnin.v_groups as
select g.id, g.institution_id, g.name, g.topic, g.description, g.rules, g.visibility, g.owner_id,
       (select count(*) from turnin.group_members m where m.group_id = g.id)::int as member_count,
       turnin_private.group_role(g.id, auth.uid()) as my_role, g.created_at
  from turnin.groups g
 where turnin_private.can_read_group(g.id, auth.uid());

drop view if exists turnin.v_group_members;  -- later migrations append columns; re-apply must not fail
create view turnin.v_group_members as
select m.group_id, m.user_id, p.full_name, p.avatar_code, m.role, m.joined_at
  from turnin.group_members m join turnin.profiles p on p.id = m.user_id
 where turnin_private.can_read_group(m.group_id, auth.uid());

create or replace view turnin.v_group_posts as
select p.id, p.group_id, p.author_id, a.full_name as author_name, a.avatar_code,
       case when p.removed and not turnin_private.is_group_mod(p.group_id, auth.uid()) then 'Removed by moderators' else p.title end as title,
       case when p.removed and not turnin_private.is_group_mod(p.group_id, auth.uid()) then null else p.body end as body,
       case when p.removed and not turnin_private.is_group_mod(p.group_id, auth.uid()) then '[]'::jsonb else turnin_private.att_json('group_post', p.id) end as attachments,
       (select count(*) from turnin.group_comments c where c.post_id = p.id and not c.removed)::int as comment_count,
       (select count(*) from turnin.group_reactions r where r.post_id = p.id)::int as like_count,
       exists (select 1 from turnin.group_reactions r where r.post_id = p.id and r.user_id = auth.uid()) as i_liked,
       p.removed, p.created_at
  from turnin.group_posts p join turnin.profiles a on a.id = p.author_id
 where turnin_private.can_read_group(p.group_id, auth.uid());

create or replace view turnin.v_group_comments as
select c.id, c.post_id, c.author_id, a.full_name as author_name, a.avatar_code,
       case when c.removed and not turnin_private.is_group_mod(c.group_id, auth.uid()) then null else c.body end as body,
       c.removed, c.created_at, c.group_id
  from turnin.group_comments c join turnin.profiles a on a.id = c.author_id
 where turnin_private.can_read_group(c.group_id, auth.uid());

create or replace view turnin.v_reports as
select r.id, r.group_id, r.kind, r.ref_id, rp.full_name as reporter_name, r.reason, r.status, r.created_at
  from turnin.reports r join turnin.profiles rp on rp.id = r.reporter_id
 where turnin_private.is_group_mod(r.group_id, auth.uid());

drop view if exists turnin.v_mod_log;
create view turnin.v_mod_log as
select l.id, l.group_id, m.full_name as moderator_name, l.action, t.full_name as target_name, l.reason, l.created_at
  from turnin.mod_log l join turnin.profiles m on m.id = l.moderator_id left join turnin.profiles t on t.id = l.target_user
 where turnin_private.can_read_group(l.group_id, auth.uid());

-- RPCs ------------------------------------------------------------------------
create or replace function turnin.create_group(p_name text, p_topic text default null, p_description text default '', p_rules text default '', p_visibility text default 'public')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); p turnin.profiles; v_id uuid;
begin
  p := turnin_private.active_profile(v_uid);
  if p.institution_id is null then raise exception 'forbidden'; end if;
  perform turnin_private.rate_check('group_create');
  if p_visibility not in ('public','private') then raise exception 'invalid_input'; end if;
  insert into turnin.groups (institution_id, name, topic, description, rules, visibility, owner_id)
  values (p.institution_id, turnin_private.chk_text(p_name, 3, 80), nullif(btrim(coalesce(p_topic, '')), ''), coalesce(p_description, ''), coalesce(p_rules, ''), p_visibility, v_uid)
  returning id into v_id;
  insert into turnin.group_members (group_id, user_id, role) values (v_id, v_uid, 'owner');
  return v_id;
exception when unique_violation then raise exception 'name_taken';
         when check_violation then raise exception 'invalid_input';
end $$;

create or replace function turnin.join_group(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); p turnin.profiles; g turnin.groups;
begin
  p := turnin_private.active_profile(v_uid);
  select * into g from turnin.groups where id = p_group;
  if not found or g.institution_id is distinct from p.institution_id then raise exception 'not_found'; end if;
  if exists (select 1 from turnin.group_bans where group_id = p_group and user_id = v_uid) then raise exception 'banned'; end if;
  if g.visibility <> 'public' then raise exception 'invite_only'; end if;
  insert into turnin.group_members (group_id, user_id) values (p_group, v_uid) on conflict do nothing;
end $$;

create or replace function turnin.leave_group(p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); v_role text;
begin
  v_role := turnin_private.group_role(p_group, v_uid);
  if v_role is null then raise exception 'not_member'; end if;
  if v_role = 'owner' then raise exception 'owner_cannot_leave'; end if;
  delete from turnin.group_members where group_id = p_group and user_id = v_uid;
end $$;

create or replace function turnin.set_group_role(p_group uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); g turnin.groups; t turnin.profiles; v_cur text;
begin
  if turnin_private.group_role(p_group, v_uid) is distinct from 'owner' then raise exception 'forbidden'; end if;
  if p_role not in ('member','moderator') then raise exception 'invalid_input'; end if;
  select * into g from turnin.groups where id = p_group;
  select * into t from turnin.profiles where id = p_user and status = 'active';
  if not found or t.institution_id is distinct from g.institution_id then raise exception 'not_found'; end if;
  if p_user = g.owner_id then raise exception 'forbidden'; end if;
  v_cur := turnin_private.group_role(p_group, p_user);
  if v_cur is null then
    if g.visibility <> 'private' then raise exception 'not_member'; end if;
    if exists (select 1 from turnin.group_bans where group_id = p_group and user_id = p_user) then raise exception 'banned'; end if;
    insert into turnin.group_members (group_id, user_id, role) values (p_group, p_user, p_role);
    return;
  end if;
  update turnin.group_members set role = p_role where group_id = p_group and user_id = p_user;
  insert into turnin.mod_log (group_id, moderator_id, action, target_user, reason)
  select p_group, v_uid, case when p_role = 'moderator' then 'promote' else 'demote' end, p_user, 'Role changed to ' || p_role where v_cur <> p_role;
end $$;

create or replace function turnin.create_group_post(p_group uuid, p_title text, p_body text, p_attachment_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.group_writer(p_group); v_id uuid;
begin
  perform turnin_private.rate_check('group_post');
  insert into turnin.group_posts (group_id, author_id, title, body) values (p_group, v_uid, turnin_private.chk_text(p_title, 1, 200), turnin_private.chk_text(p_body, 1, 10000)) returning id into v_id;
  perform turnin_private.link_attachments(p_attachment_ids, v_uid, 'group', p_group, 'group_post', v_id, 5);
  return v_id;
end $$;

create or replace function turnin.comment_group_post(p_post uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gp turnin.group_posts; v_uid uuid; v_id uuid;
begin
  select * into gp from turnin.group_posts where id = p_post;
  if not found then raise exception 'not_found'; end if;
  v_uid := turnin_private.group_writer(gp.group_id);
  if gp.removed then raise exception 'content_removed'; end if;
  perform turnin_private.rate_check('group_comment');
  insert into turnin.group_comments (post_id, group_id, author_id, body) values (p_post, gp.group_id, v_uid, turnin_private.chk_text(p_body, 1, 4000)) returning id into v_id;
  if gp.author_id <> v_uid then
    perform turnin_private.notify(gp.author_id, 'group_comment', (select full_name from turnin.profiles where id = v_uid) || ' commented on your post', left(gp.title, 100),
      jsonb_build_object('type','group_post','id',p_post,'group_id',gp.group_id));
  end if;
  return v_id;
end $$;

create or replace function turnin.like_group_post(p_post uuid, p_on boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare gp turnin.group_posts; v_uid uuid;
begin
  select * into gp from turnin.group_posts where id = p_post;
  if not found then raise exception 'not_found'; end if;
  v_uid := turnin_private.group_writer(gp.group_id);
  if coalesce(p_on, true) then insert into turnin.group_reactions (post_id, user_id) values (p_post, v_uid) on conflict do nothing;
  else delete from turnin.group_reactions where post_id = p_post and user_id = v_uid; end if;
end $$;

create or replace function turnin.report_content(p_kind text, p_ref uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid; v_group uuid; v_id uuid;
begin
  if p_kind = 'post' then select group_id into v_group from turnin.group_posts where id = p_ref;
  elsif p_kind = 'comment' then select group_id into v_group from turnin.group_comments where id = p_ref;
  else raise exception 'invalid_input'; end if;
  if v_group is null then raise exception 'not_found'; end if;
  v_uid := turnin_private.group_writer(v_group);
  perform turnin_private.rate_check('report');
  insert into turnin.reports (group_id, kind, ref_id, reporter_id, reason) values (v_group, p_kind, p_ref, v_uid, turnin_private.chk_text(p_reason, 5, 1000)) returning id into v_id;
  insert into turnin.notifications (user_id, kind, title, body, ref)
  select m.user_id, 'report_filed', 'New report in ' || g.name, left(p_reason, 200), jsonb_build_object('type','group','id',v_group,'group_id',v_group)
    from turnin.group_members m join turnin.groups g on g.id = m.group_id where m.group_id = v_group and m.role in ('moderator','owner') and m.user_id <> v_uid;
  return v_id;
exception when unique_violation then raise exception 'already_reported';
end $$;

create or replace function turnin.moderate(p_report uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); r turnin.reports; v_author uuid; v_reason text := turnin_private.chk_text(p_reason, 5, 1000);
begin
  select * into r from turnin.reports where id = p_report for update;
  if not found or not turnin_private.is_group_mod(r.group_id, v_uid) then raise exception 'forbidden'; end if;
  if p_action not in ('remove','restore','warn','dismiss') then raise exception 'invalid_input'; end if;
  if r.kind = 'post' then select author_id into v_author from turnin.group_posts where id = r.ref_id;
  else select author_id into v_author from turnin.group_comments where id = r.ref_id; end if;
  if v_author is null then raise exception 'not_found'; end if;
  if p_action in ('remove','restore') then
    if r.kind = 'post' then update turnin.group_posts set removed = (p_action = 'remove') where id = r.ref_id;
    else update turnin.group_comments set removed = (p_action = 'remove') where id = r.ref_id; end if;
  end if;
  update turnin.reports set status = case when p_action = 'dismiss' or p_action = 'restore' then 'dismissed' else 'actioned' end, decided_by = v_uid, decided_at = now() where id = p_report;
  insert into turnin.mod_log (group_id, moderator_id, action, target_user, target_kind, target_ref, reason) values (r.group_id, v_uid, p_action, v_author, r.kind, r.ref_id, v_reason);
  if p_action in ('remove','warn') then
    perform turnin_private.notify(v_author, 'moderation', case p_action when 'remove' then 'Your content was removed' else 'Moderator warning' end, v_reason,
      jsonb_build_object('type','group','id',r.group_id,'group_id',r.group_id));
  end if;
end $$;

create or replace function turnin.moderate_member(p_group uuid, p_user uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); v_my text := turnin_private.group_role(p_group, v_uid); v_tr text := turnin_private.group_role(p_group, p_user); v_reason text := turnin_private.chk_text(p_reason, 5, 1000);
begin
  if v_my not in ('moderator','owner') then raise exception 'forbidden'; end if;
  if p_action not in ('warn','ban','unban','promote','demote') then raise exception 'invalid_input'; end if;
  if p_user = v_uid then raise exception 'forbidden'; end if;
  if p_action in ('promote','demote') then
    if v_my <> 'owner' or v_tr is null or v_tr = 'owner' then raise exception 'forbidden'; end if;
    update turnin.group_members set role = case when p_action = 'promote' then 'moderator' else 'member' end where group_id = p_group and user_id = p_user;
  elsif p_action in ('warn','ban') then
    if v_tr is null and p_action = 'warn' then raise exception 'not_member'; end if;
    if v_tr = 'owner' or (v_tr = 'moderator' and v_my <> 'owner') then raise exception 'forbidden'; end if;
    if p_action = 'ban' then
      delete from turnin.group_members where group_id = p_group and user_id = p_user;
      insert into turnin.group_bans (group_id, user_id, banned_by, reason) values (p_group, p_user, v_uid, v_reason) on conflict do nothing;
    end if;
  else
    delete from turnin.group_bans where group_id = p_group and user_id = p_user;
    if not found then raise exception 'not_found'; end if;
  end if;
  insert into turnin.mod_log (group_id, moderator_id, action, target_user, reason) values (p_group, v_uid, p_action, p_user, v_reason);
  if p_action in ('warn','ban') then
    perform turnin_private.notify(p_user, 'moderation', case p_action when 'ban' then 'You were banned from a group' else 'Moderator warning' end, v_reason,
      jsonb_build_object('type','group','id',p_group,'group_id',p_group));
  end if;
end $$;
