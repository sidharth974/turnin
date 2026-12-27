-- Turnin 02: courses, roster enrollment, membership, onboarding, stream posts, attachments + upload slots

create table if not exists turnin.courses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid references turnin.institutions(id) on delete restrict,
  code text not null check (char_length(code) between 1 and 24),
  title text not null check (char_length(title) between 1 and 160),
  term text check (term is null or char_length(term) <= 40),
  description text not null default '' check (char_length(description) <= 4000),
  color text not null default '#3f3d8f' check (char_length(color) <= 20),
  owner_id uuid not null references turnin.profiles(id) on delete restrict,
  join_code text not null unique,
  enrollment_mode text not null default 'roster' check (enrollment_mode in ('roster','code')),
  regrade_window_days int not null default 7 check (regrade_window_days between 0 and 90),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists courses_owner_idx on turnin.courses (owner_id);
alter table turnin.courses enable row level security;

create table if not exists turnin.course_members (
  course_id uuid not null references turnin.courses(id) on delete cascade,
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  role text not null check (role in ('student','ta','professor')),
  joined_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
create index if not exists course_members_user_idx on turnin.course_members (user_id);
alter table turnin.course_members enable row level security;

create table if not exists turnin.course_roster (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references turnin.courses(id) on delete cascade,
  roll_no text not null check (char_length(roll_no) between 1 and 40),
  full_name text not null check (char_length(full_name) between 1 and 120),
  email text check (email is null or (email = lower(email) and char_length(email) <= 254)),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'invited' check (status in ('invited','joined','removed')),
  user_id uuid references turnin.profiles(id) on delete set null,
  added_by uuid references turnin.profiles(id) on delete set null,
  added_at timestamptz not null default now(),
  joined_at timestamptz,
  left_at timestamptz,
  removed_at timestamptz,
  constraint roster_contact_present check (status = 'removed' or email is not null or phone is not null)
);
create unique index if not exists course_roster_email_uq on turnin.course_roster (course_id, lower(email));
create unique index if not exists course_roster_phone_uq on turnin.course_roster (course_id, phone);
create unique index if not exists course_roster_roll_uq on turnin.course_roster (course_id, roll_no);
create index if not exists course_roster_email_idx on turnin.course_roster (lower(email)) where status <> 'removed';
create index if not exists course_roster_phone_idx on turnin.course_roster (phone) where status <> 'removed';
create index if not exists course_roster_user_idx on turnin.course_roster (user_id);
alter table turnin.course_roster enable row level security;

-- ---------------------------------------------------------------------------
-- Membership helpers (used by views and RPCs)
-- ---------------------------------------------------------------------------
create or replace function turnin_private.is_member(p_course uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.course_members m join turnin.profiles p on p.id = m.user_id
                  where m.course_id = p_course and m.user_id = p_uid and p.status = 'active')
$$;
create or replace function turnin_private.is_prof(p_course uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.course_members m join turnin.profiles p on p.id = m.user_id
                  where m.course_id = p_course and m.user_id = p_uid and m.role = 'professor' and p.status = 'active')
$$;
create or replace function turnin_private.is_staff(p_course uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.course_members m join turnin.profiles p on p.id = m.user_id
                  where m.course_id = p_course and m.user_id = p_uid and m.role in ('professor','ta') and p.status = 'active')
$$;
create or replace function turnin_private.is_student(p_course uuid, p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.course_members m join turnin.profiles p on p.id = m.user_id
                  where m.course_id = p_course and m.user_id = p_uid and m.role = 'student' and p.status = 'active')
$$;
-- course the caller can read as a member (for RPC guards)
create or replace function turnin_private.course_row(p_course uuid)
returns turnin.courses language plpgsql stable security definer set search_path = '' as $$
declare c turnin.courses;
begin
  select * into c from turnin.courses where id = p_course;
  if not found then raise exception 'not_found'; end if;
  return c;
end $$;
create or replace function turnin_private.require_prof(p_course uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid := turnin_private.require_uid();
begin
  perform 1 from turnin.courses where id = p_course;
  if not found then raise exception 'not_found'; end if;
  if not turnin_private.is_prof(p_course, v) then raise exception 'forbidden'; end if;
  return v;
end $$;
create or replace function turnin_private.notify_course_students(p_course uuid, p_kind text, p_title text, p_body text, p_ref jsonb)
returns void language sql security definer set search_path = '' as $$
  select turnin_private.notify(m.user_id, p_kind, p_title, p_body, p_ref)
    from turnin.course_members m where m.course_id = p_course and m.role = 'student'
$$;
create or replace function turnin_private.notify_course_staff(p_course uuid, p_kind text, p_title text, p_body text, p_ref jsonb, p_except uuid default null)
returns void language sql security definer set search_path = '' as $$
  select turnin_private.notify(m.user_id, p_kind, p_title, p_body, p_ref)
    from turnin.course_members m where m.course_id = p_course and m.role in ('professor','ta') and m.user_id is distinct from p_except
$$;

create or replace function turnin_private.gen_code()
returns text language sql volatile as $$
  select upper(substr(encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'utf8')), 'hex'), 1, 8))
$$;

-- ---------------------------------------------------------------------------
-- Roster matching (verified identity only)
-- ---------------------------------------------------------------------------
-- Enrol `p_uid` through roster row `p_row`. Caller guarantees the identity match.
create or replace function turnin_private.roster_join(p_row uuid, p_uid uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r turnin.course_roster; c turnin.courses; p turnin.profiles; v_new boolean;
begin
  select * into r from turnin.course_roster where id = p_row for update;
  if not found or r.status = 'removed' then return false; end if;
  select * into c from turnin.courses where id = r.course_id;
  select * into p from turnin.profiles where id = p_uid;
  if c.id is null or p.id is null or p.role <> 'student' or p.status <> 'active' then return false; end if;
  if p.institution_id is not null and c.institution_id is not null and p.institution_id <> c.institution_id then return false; end if;
  if r.user_id is not null and r.user_id <> p_uid then return false; end if;  -- row already bound to someone else
  if exists (select 1 from turnin.course_roster x where x.course_id = r.course_id and x.user_id = p_uid and x.id <> r.id and x.status <> 'removed') then return false; end if;
  insert into turnin.course_members (course_id, user_id, role) values (r.course_id, p_uid, 'student') on conflict do nothing;
  get diagnostics v_new = row_count;
  update turnin.course_roster set status = 'joined', user_id = p_uid, joined_at = coalesce(joined_at, now()), left_at = null where id = r.id;
  update turnin.profiles set roll_no = coalesce(nullif(roll_no, ''), r.roll_no),
                             institution_id = coalesce(institution_id, c.institution_id) where id = p_uid;
  if v_new then
    perform turnin_private.notify(p_uid, 'roster_joined', 'You were added to ' || c.code, c.title, jsonb_build_object('type','course','id',c.id,'course_id',c.id));
    perform turnin_private.notify(coalesce(r.added_by, c.owner_id), 'roster_student_joined', r.full_name || ' joined ' || c.code, r.roll_no,
                                  jsonb_build_object('type','course','id',c.id,'course_id',c.id));
  end if;
  return true;
end $$;

-- Idempotent: enrol the user in every course whose roster lists their VERIFIED email/phone.
create or replace function turnin_private.claim_roster_for(p_uid uuid)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare e text := turnin_private.verified_email(p_uid); ph text := turnin_private.verified_phone(p_uid); r record; v uuid[] := '{}';
begin
  if e is null and ph is null then return v; end if;
  for r in
    select ro.id, ro.course_id from turnin.course_roster ro join turnin.courses c on c.id = ro.course_id
     where ro.status in ('invited','joined') and ro.left_at is null and not c.archived
       and ((e is not null and lower(ro.email) = e) or (ph is not null and ro.phone = ph))
     order by ro.added_at
  loop
    if turnin_private.roster_join(r.id, p_uid) then v := v || r.course_id; end if;
  end loop;
  return v;
end $$;

-- Does any roster row match this user's verified identity? (for onboarding)
create or replace function turnin_private.roster_institution(p_uid uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.institution_id from turnin.course_roster ro join turnin.courses c on c.id = ro.course_id
   where ro.status <> 'removed' and c.institution_id is not null
     and ((turnin_private.verified_email(p_uid) is not null and lower(ro.email) = turnin_private.verified_email(p_uid))
       or (turnin_private.verified_phone(p_uid) is not null and ro.phone = turnin_private.verified_phone(p_uid)))
   order by ro.added_at limit 1
$$;
create or replace function turnin_private.on_roster(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from turnin.course_roster ro
   where ro.status <> 'removed'
     and ((turnin_private.verified_email(p_uid) is not null and lower(ro.email) = turnin_private.verified_email(p_uid))
       or (turnin_private.verified_phone(p_uid) is not null and ro.phone = turnin_private.verified_phone(p_uid))))
$$;

-- When a roster row is added/changed and a verified user already exists, enrol immediately.
create or replace function turnin_private.roster_row_trg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_uid uuid;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if new.status <> 'invited' and new.status <> 'joined' then return null; end if;
  if new.left_at is not null then return null; end if;
  select u.id into v_uid from auth.users u
   where (new.email is not null and u.email_confirmed_at is not null and lower(u.email) = new.email)
      or (new.phone is not null and u.phone_confirmed_at is not null and '+' || ltrim(u.phone, '+') = new.phone)
   order by (u.email_confirmed_at is not null and lower(u.email) = new.email) desc, u.created_at
   limit 1;
  if v_uid is not null then perform turnin_private.roster_join(new.id, v_uid); end if;
  return null;
end $$;
drop trigger if exists roster_row_ai on turnin.course_roster;
create trigger roster_row_ai after insert or update of email, phone, status, left_at on turnin.course_roster
  for each row execute function turnin_private.roster_row_trg();

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------
create or replace function turnin.complete_onboarding(p_role text, p_full_name text, p_roll_no text default null, p_avatar_code text default null)
returns turnin.v_me language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := turnin_private.require_uid();
  v_email text := turnin_private.verified_email(v_uid);
  v_phone text := turnin_private.verified_phone(v_uid);
  v_domain text; v_inst uuid; v_status text := 'active'; v_role text := p_role; v_name text;
  v_roll text; v_owner boolean := turnin_private.is_owner(v_uid); v_auto boolean; v_listed boolean;
  r turnin.v_me;
begin
  perform turnin_private.rate_check('onboarding');
  if exists (select 1 from turnin.profiles where id = v_uid) then raise exception 'already_onboarded'; end if;
  if v_role not in ('student','professor','admin') then raise exception 'invalid_input'; end if;
  if v_role = 'admin' and not v_owner then raise exception 'forbidden'; end if;
  if v_email is null and v_phone is null then raise exception 'identity_not_verified'; end if;
  v_name := turnin_private.chk_text(p_full_name, 1, 120);
  v_roll := nullif(btrim(coalesce(p_roll_no, '')), '');
  if v_roll is not null and char_length(v_roll) > 40 then raise exception 'invalid_input'; end if;
  if p_avatar_code is not null and char_length(p_avatar_code) > 40 then raise exception 'invalid_input'; end if;

  if v_email is not null then
    v_domain := split_part(v_email, '@', 2);
    select i.id, i.auto_approve_faculty into v_inst, v_auto from turnin.institutions i where v_domain = any (i.domains) limit 1;
  end if;

  if v_role = 'student' then
    if v_inst is null then
      v_inst := turnin_private.roster_institution(v_uid);   -- on a professor's roster: institution comes from the course
      if v_inst is null then raise exception 'domain_not_allowed'; end if;
    end if;
  elsif v_role = 'professor' then
    if v_inst is null and not v_owner then raise exception 'domain_not_allowed'; end if;
    select exists (select 1 from turnin.faculty_allowlist f where f.institution_id = v_inst and f.email = v_email) into v_listed;
    v_status := case when v_owner or coalesce(v_auto, false) or v_listed then 'active' else 'pending' end;
  else
    v_status := 'active';
  end if;

  insert into turnin.profiles (id, institution_id, role, status, email, full_name, roll_no, avatar_code)
  values (v_uid, v_inst, v_role, v_status, v_email, v_name, v_roll, nullif(btrim(coalesce(p_avatar_code, '')), ''));

  if v_role = 'student' then perform turnin_private.claim_roster_for(v_uid); end if;
  perform turnin_private.audit('onboarded', 'profile', v_uid, jsonb_build_object('role', v_role, 'status', v_status));
  select * into r from turnin.v_me;
  return r;
end $$;

create or replace function turnin.claim_roster()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); v uuid[];
begin
  if not exists (select 1 from turnin.profiles where id = v_uid and status = 'active' and role = 'student') then
    return jsonb_build_object('joined_course_ids', '[]'::jsonb);
  end if;
  v := turnin_private.claim_roster_for(v_uid);
  return jsonb_build_object('joined_course_ids', to_jsonb(v));
end $$;

-- ---------------------------------------------------------------------------
-- Attachments (rows + link helper); object paths: {uid}/{attachment_id}/{filename}
-- ---------------------------------------------------------------------------
create table if not exists turnin.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references turnin.profiles(id) on delete cascade,
  scope text not null check (scope in ('submission','assignment','post','doubt','group')),
  ref_id uuid not null,
  bucket text not null check (bucket in ('turnin-submissions','turnin-materials')),
  path text not null,
  name text not null check (char_length(name) between 1 and 160),
  mime text not null check (char_length(mime) <= 100),
  size_bytes bigint not null check (size_bytes > 0),
  status text not null default 'pending' check (status in ('pending','ready','rejected','removed')),
  reject_reason text,
  sha256 text,
  linked_type text check (linked_type in ('submission','assignment','post','doubt','doubt_reply','group_post')),
  linked_id uuid,
  created_at timestamptz not null default now(),
  finalized_at timestamptz,
  unique (bucket, path)
);
create index if not exists attachments_link_idx on turnin.attachments (linked_type, linked_id);
create index if not exists attachments_owner_idx on turnin.attachments (owner_id, scope, ref_id);
alter table turnin.attachments enable row level security;

create or replace function turnin_private.att_json(p_type text, p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'mime', a.mime, 'size', a.size_bytes, 'bucket', a.bucket, 'path', a.path) order by a.created_at, a.id), '[]'::jsonb)
    from turnin.attachments a where a.linked_type = p_type and a.linked_id = p_id and a.status = 'ready'
$$;

-- Attach ready attachments to a target. p_ids null = no change; replaces the previous set.
create or replace function turnin_private.link_attachments(p_ids uuid[], p_owner uuid, p_scope text, p_ref uuid, p_type text, p_target uuid, p_max int default 10)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; a turnin.attachments; i uuid;
begin
  if p_ids is null then return; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_ids) x;
  if coalesce(array_length(v_ids, 1), 0) > p_max then raise exception 'too_many_files'; end if;
  foreach i in array v_ids loop
    select * into a from turnin.attachments where id = i for update;
    if not found or a.owner_id <> p_owner or a.scope <> p_scope or a.ref_id <> p_ref then raise exception 'attachment_invalid'; end if;
    if a.status <> 'ready' then raise exception 'attachment_not_ready'; end if;
    if a.linked_id is not null and not (a.linked_type = p_type and a.linked_id = p_target) then raise exception 'attachment_invalid'; end if;
    update turnin.attachments set linked_type = p_type, linked_id = p_target where id = i;
  end loop;
  update turnin.attachments set status = 'removed', linked_type = null, linked_id = null
   where linked_type = p_type and linked_id = p_target and not (id = any (v_ids));
end $$;

-- ---------------------------------------------------------------------------
-- Course RPCs
-- ---------------------------------------------------------------------------
create or replace function turnin.create_course(p_code text, p_title text, p_term text default null, p_description text default null, p_color text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); p turnin.profiles; v_id uuid; v_code text; i int := 0; v_color text;
begin
  p := turnin_private.active_profile(v_uid);
  if p.role not in ('professor','admin') then raise exception 'forbidden'; end if;
  perform turnin_private.rate_check('create_course');
  v_color := coalesce(nullif(btrim(p_color), ''), '#3f3d8f');
  if v_color !~ '^#[0-9a-fA-F]{6}$' and v_color !~ '^[a-z]{3,20}$' then raise exception 'invalid_input'; end if;
  loop
    v_code := turnin_private.gen_code();
    begin
      insert into turnin.courses (institution_id, code, title, term, description, color, owner_id, join_code, regrade_window_days)
      values (p.institution_id, turnin_private.chk_text(p_code, 1, 24), turnin_private.chk_text(p_title, 1, 160),
              nullif(btrim(coalesce(p_term, '')), ''), coalesce(p_description, ''), v_color, v_uid, v_code,
              turnin_private.cfg_num('regrade_window_days', 7)::int)
      returning id into v_id;
      exit;
    exception when unique_violation then
      i := i + 1; if i > 5 then raise; end if;
    end;
  end loop;
  insert into turnin.course_members (course_id, user_id, role) values (v_id, v_uid, 'professor');
  perform turnin_private.audit('course_created', 'course', v_id, '{}');
  return v_id;
exception when check_violation then raise exception 'invalid_input';
end $$;

create or replace function turnin.update_course(p_course uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); k text;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('code','title','term','description','color','enrollment_mode','regrade_window_days') then raise exception 'invalid_input'; end if;
  end loop;
  update turnin.courses set
    code = case when p_patch ? 'code' then turnin_private.chk_text(p_patch ->> 'code', 1, 24) else code end,
    title = case when p_patch ? 'title' then turnin_private.chk_text(p_patch ->> 'title', 1, 160) else title end,
    term = case when p_patch ? 'term' then nullif(btrim(p_patch ->> 'term'), '') else term end,
    description = case when p_patch ? 'description' then coalesce(p_patch ->> 'description', '') else description end,
    color = case when p_patch ? 'color' then p_patch ->> 'color' else color end,
    enrollment_mode = case when p_patch ? 'enrollment_mode' then p_patch ->> 'enrollment_mode' else enrollment_mode end,
    regrade_window_days = case when p_patch ? 'regrade_window_days' then (p_patch ->> 'regrade_window_days')::int else regrade_window_days end
  where id = p_course;
  perform turnin_private.audit('course_updated', 'course', p_course, p_patch);
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;

create or replace function turnin.archive_course(p_course uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform turnin_private.require_prof(p_course);
  update turnin.courses set archived = coalesce(p_archived, true) where id = p_course;
  perform turnin_private.audit('course_archived', 'course', p_course, jsonb_build_object('archived', p_archived));
end $$;

create or replace function turnin.rotate_join_code(p_course uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v text; i int := 0;
begin
  perform turnin_private.require_prof(p_course);
  loop
    v := turnin_private.gen_code();
    begin
      update turnin.courses set join_code = v where id = p_course;
      exit;
    exception when unique_violation then i := i + 1; if i > 5 then raise; end if;
    end;
  end loop;
  return v;
end $$;

create or replace function turnin.join_course(p_join_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); p turnin.profiles; c turnin.courses; ro turnin.course_roster;
  e text; ph text;
begin
  p := turnin_private.active_profile(v_uid);
  if p.role <> 'student' then raise exception 'forbidden'; end if;
  perform turnin_private.rate_check('join_course');
  select * into c from turnin.courses where join_code = upper(btrim(coalesce(p_join_code, ''))) and not archived;
  if not found then raise exception 'invalid_code'; end if;
  if p.institution_id is not null and c.institution_id is not null and p.institution_id <> c.institution_id then raise exception 'invalid_code'; end if;
  if exists (select 1 from turnin.course_members where course_id = c.id and user_id = v_uid) then return c.id; end if;
  e := turnin_private.verified_email(v_uid); ph := turnin_private.verified_phone(v_uid);
  select * into ro from turnin.course_roster r
   where r.course_id = c.id
     and ((e is not null and lower(r.email) = e) or (ph is not null and r.phone = ph))
   order by (r.status = 'removed'), r.added_at limit 1;
  if found and ro.status = 'removed' then raise exception 'not_on_roster'; end if;   -- removed by the professor: never re-joinable
  if c.enrollment_mode = 'roster' then
    if not found then raise exception 'not_on_roster'; end if;
    if not turnin_private.roster_join(ro.id, v_uid) then raise exception 'not_on_roster'; end if;
    return c.id;
  end if;
  insert into turnin.course_members (course_id, user_id, role) values (c.id, v_uid, 'student') on conflict do nothing;
  if found then perform turnin_private.roster_join(ro.id, v_uid); end if;
  return c.id;
end $$;

create or replace function turnin.leave_course(p_course uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid();
begin
  if not turnin_private.is_student(p_course, v_uid) then raise exception 'not_member'; end if;
  delete from turnin.course_members where course_id = p_course and user_id = v_uid and role = 'student';
  update turnin.course_roster set left_at = now() where course_id = p_course and user_id = v_uid and status = 'joined';
end $$;

create or replace function turnin.remove_member(p_course uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); v_role text;
begin
  select role into v_role from turnin.course_members where course_id = p_course and user_id = p_user;
  if v_role is null then raise exception 'not_member'; end if;
  if v_role = 'professor' then raise exception 'forbidden'; end if;
  delete from turnin.course_members where course_id = p_course and user_id = p_user;
  update turnin.course_roster set status = 'removed', removed_at = now() where course_id = p_course and user_id = p_user and status <> 'removed';
  perform turnin_private.audit('member_removed', 'course', p_course, jsonb_build_object('user', p_user));
end $$;

create or replace function turnin.set_member_role(p_course uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); v_old text; c turnin.courses; t turnin.profiles;
begin
  if p_role not in ('student','ta','professor') then raise exception 'invalid_input'; end if;
  select role into v_old from turnin.course_members where course_id = p_course and user_id = p_user;
  if v_old is null then raise exception 'not_member'; end if;
  c := turnin_private.course_row(p_course);
  if p_user = c.owner_id then raise exception 'forbidden'; end if;
  select * into t from turnin.profiles where id = p_user;
  if p_role = 'professor' and (t.role not in ('professor','admin') or t.status <> 'active') then raise exception 'forbidden'; end if;
  if p_role in ('student') and t.role <> 'student' then raise exception 'forbidden'; end if;
  update turnin.course_members set role = p_role where course_id = p_course and user_id = p_user;
  perform turnin_private.audit('member_role', 'course', p_course, jsonb_build_object('user', p_user, 'from', v_old, 'to', p_role));
end $$;

-- ---------------------------------------------------------------------------
-- Roster RPCs (professors of the course only)
-- ---------------------------------------------------------------------------
-- Insert or update one roster row. Returns (id, inserted). Raises on invalid input / conflicts.
create or replace function turnin_private.roster_upsert(p_course uuid, p_roll text, p_name text, p_email text, p_phone text, p_by uuid, p_allow_update boolean)
returns table (id uuid, inserted boolean) language plpgsql security definer set search_path = '' as $$
declare v_roll text := turnin_private.chk_text(p_roll, 1, 40); v_name text := turnin_private.chk_text(p_name, 1, 120);
  v_email text := turnin_private.norm_email(p_email); v_phone text := turnin_private.norm_phone(p_phone);
  v_ids uuid[]; v_id uuid; v_status text;
begin
  if v_email is null and v_phone is null then raise exception 'contact_required'; end if;
  select array_agg(r.id) into v_ids from turnin.course_roster r
   where r.course_id = p_course and (r.roll_no = v_roll or (v_email is not null and lower(r.email) = v_email) or (v_phone is not null and r.phone = v_phone));
  if coalesce(array_length(v_ids, 1), 0) > 1 then raise exception 'conflict'; end if;
  if v_ids is null then
    insert into turnin.course_roster (course_id, roll_no, full_name, email, phone, added_by) values (p_course, v_roll, v_name, v_email, v_phone, p_by) returning course_roster.id into v_id;
    return query select v_id, true; return;
  end if;
  v_id := v_ids[1];
  select r.status into v_status from turnin.course_roster r where r.id = v_id;
  if not p_allow_update and v_status <> 'removed' then raise exception 'already_on_roster'; end if;
  update turnin.course_roster r set roll_no = v_roll, full_name = v_name,
         email = coalesce(v_email, r.email), phone = coalesce(v_phone, r.phone),
         status = case when r.status = 'removed' then 'invited' else r.status end,
         user_id = case when r.status = 'removed' then null else r.user_id end,
         joined_at = case when r.status = 'removed' then null else r.joined_at end,
         left_at = case when r.status = 'removed' then null else r.left_at end,
         removed_at = null
   where r.id = v_id;
  return query select v_id, false;
exception when unique_violation then raise exception 'conflict';
end $$;

create or replace function turnin.roster_add(p_course uuid, p_roll_no text, p_full_name text, p_email text default null, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); v_id uuid;
begin
  perform turnin_private.rate_check('roster_write');
  if (select archived from turnin.courses where id = p_course) then raise exception 'course_archived'; end if;
  select id into v_id from turnin_private.roster_upsert(p_course, p_roll_no, p_full_name, p_email, p_phone, v_uid, false);
  return v_id;
end $$;

create or replace function turnin.roster_import(p_course uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); el jsonb; n int := 0; v_added int := 0; v_upd int := 0; v_skip int := 0;
  v_errors jsonb := '[]'::jsonb; v_ins boolean; v_seen text[] := '{}'; k1 text; k2 text; k3 text; e text; ph text; v_reason text;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'invalid_input'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'too_many_rows'; end if;
  perform turnin_private.rate_check('roster_write', 10, 60);
  if (select archived from turnin.courses where id = p_course) then raise exception 'course_archived'; end if;
  for el in select value from jsonb_array_elements(p_rows) loop
    n := n + 1;
    begin
      if jsonb_typeof(el) <> 'object' then raise exception 'invalid_input'; end if;
      e := turnin_private.norm_email(el ->> 'email'); ph := turnin_private.norm_phone(el ->> 'phone');
      k1 := 'r:' || lower(btrim(coalesce(el ->> 'roll_no', ''))); k2 := 'e:' || coalesce(e, '-' || n); k3 := 'p:' || coalesce(ph, '-' || n);
      if k1 = any (v_seen) or k2 = any (v_seen) or k3 = any (v_seen) then raise exception 'duplicate_in_batch'; end if;
      select u.inserted into v_ins from turnin_private.roster_upsert(p_course, el ->> 'roll_no', el ->> 'full_name', el ->> 'email', el ->> 'phone', v_uid, true) u;
      v_seen := v_seen || k1 || k2 || k3;
      if v_ins then v_added := v_added + 1; else v_upd := v_upd + 1; end if;
    exception when others then
      get stacked diagnostics v_reason = message_text;
      if v_reason not in ('invalid_email','invalid_phone','contact_required','invalid_input','conflict','duplicate_in_batch') then v_reason := 'invalid_input'; end if;
      v_skip := v_skip + 1;
      v_errors := v_errors || jsonb_build_object('row', n, 'reason', v_reason);
    end;
  end loop;
  perform turnin_private.audit('roster_import', 'course', p_course, jsonb_build_object('added', v_added, 'updated', v_upd, 'skipped', v_skip));
  return jsonb_build_object('added', v_added, 'updated', v_upd, 'skipped', v_skip, 'errors', v_errors);
end $$;

create or replace function turnin.roster_update(p_roster uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare r turnin.course_roster; k text;
begin
  select * into r from turnin.course_roster where id = p_roster;
  if not found then raise exception 'not_found'; end if;
  perform turnin_private.require_prof(r.course_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('roll_no','full_name','email','phone') then raise exception 'invalid_input'; end if;
  end loop;
  if r.status = 'removed' then raise exception 'invalid_state'; end if;
  update turnin.course_roster set
    roll_no = case when p_patch ? 'roll_no' then turnin_private.chk_text(p_patch ->> 'roll_no', 1, 40) else roll_no end,
    full_name = case when p_patch ? 'full_name' then turnin_private.chk_text(p_patch ->> 'full_name', 1, 120) else full_name end,
    email = case when p_patch ? 'email' then turnin_private.norm_email(p_patch ->> 'email') else email end,
    phone = case when p_patch ? 'phone' then turnin_private.norm_phone(p_patch ->> 'phone') else phone end
  where id = p_roster;
exception when unique_violation then raise exception 'conflict';
         when check_violation then raise exception 'contact_required';
end $$;

create or replace function turnin.roster_remove(p_course uuid, p_roster uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r turnin.course_roster;
begin
  perform turnin_private.require_prof(p_course);
  select * into r from turnin.course_roster where id = p_roster and course_id = p_course for update;
  if not found then raise exception 'not_found'; end if;
  if r.user_id is not null then
    delete from turnin.course_members where course_id = p_course and user_id = r.user_id and role = 'student';
    perform turnin_private.notify(r.user_id, 'roster_removed', 'You were removed from a course', '', jsonb_build_object('type','course','id',p_course,'course_id',p_course));
  end if;
  update turnin.course_roster set status = 'removed', removed_at = now() where id = p_roster;
  perform turnin_private.audit('roster_removed', 'course', p_course, jsonb_build_object('roster', p_roster));
end $$;

create or replace view turnin.v_roster as
select r.id, r.course_id, r.roll_no, r.full_name, r.email, r.phone, r.status, r.user_id, r.added_at, r.joined_at
  from turnin.course_roster r
 where turnin_private.is_prof(r.course_id, auth.uid());

-- ---------------------------------------------------------------------------
-- Course members view, stream posts
-- ---------------------------------------------------------------------------
create or replace view turnin.v_course_members as
select m.course_id, m.user_id, p.full_name,
       case when turnin_private.is_prof(m.course_id, auth.uid()) then p.roll_no else null end as roll_no,
       p.avatar_code, m.role, m.joined_at
  from turnin.course_members m join turnin.profiles p on p.id = m.user_id
 where turnin_private.is_member(m.course_id, auth.uid());

create table if not exists turnin.course_posts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references turnin.courses(id) on delete cascade,
  kind text not null check (kind in ('announcement','note','schedule')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 20000),
  starts_at timestamptz,
  ends_at timestamptz,
  location text check (location is null or char_length(location) <= 200),
  link text check (link is null or (char_length(link) <= 500 and link ~* '^https?://')),
  pinned boolean not null default false,
  author_id uuid not null references turnin.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'schedule' or starts_at is not null),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index if not exists course_posts_course_idx on turnin.course_posts (course_id, created_at desc);
alter table turnin.course_posts enable row level security;

create or replace view turnin.v_posts as
select p.id, p.course_id, p.kind, p.title, p.body, p.starts_at, p.ends_at, p.location, p.link, p.pinned,
       p.author_id, a.full_name as author_name, p.created_at, turnin_private.att_json('post', p.id) as attachments
  from turnin.course_posts p join turnin.profiles a on a.id = p.author_id
 where turnin_private.is_member(p.course_id, auth.uid());

create or replace function turnin.create_post(p_course uuid, p_kind text, p_title text, p_body text default '', p_starts_at timestamptz default null,
  p_ends_at timestamptz default null, p_location text default null, p_link text default null, p_attachment_ids uuid[] default null, p_pinned boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_prof(p_course); v_id uuid; c turnin.courses;
begin
  perform turnin_private.rate_check('post');
  c := turnin_private.course_row(p_course);
  if c.archived then raise exception 'course_archived'; end if;
  insert into turnin.course_posts (course_id, kind, title, body, starts_at, ends_at, location, link, pinned, author_id)
  values (p_course, p_kind, turnin_private.chk_text(p_title, 1, 200), coalesce(p_body, ''), p_starts_at, p_ends_at,
          nullif(btrim(coalesce(p_location, '')), ''), nullif(btrim(coalesce(p_link, '')), ''), coalesce(p_pinned, false), v_uid)
  returning id into v_id;
  perform turnin_private.link_attachments(p_attachment_ids, v_uid, 'post', p_course, 'post', v_id, 10);
  perform turnin_private.notify_course_students(p_course, 'post',
    case p_kind when 'schedule' then 'New schedule: ' when 'note' then 'New note: ' else 'Announcement: ' end || left(p_title, 120),
    c.code, jsonb_build_object('type','post','id',v_id,'course_id',p_course));
  return v_id;
exception when check_violation then raise exception 'invalid_input';
end $$;

create or replace function turnin.update_post(p_post uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare p turnin.course_posts; v_uid uuid; k text;
begin
  select * into p from turnin.course_posts where id = p_post;
  if not found then raise exception 'not_found'; end if;
  v_uid := turnin_private.require_prof(p.course_id);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p_patch) loop
    if k not in ('title','body','starts_at','ends_at','location','link','pinned','attachment_ids') then raise exception 'invalid_input'; end if;
  end loop;
  update turnin.course_posts set
    title = case when p_patch ? 'title' then turnin_private.chk_text(p_patch ->> 'title', 1, 200) else title end,
    body = case when p_patch ? 'body' then coalesce(p_patch ->> 'body', '') else body end,
    starts_at = case when p_patch ? 'starts_at' then (p_patch ->> 'starts_at')::timestamptz else starts_at end,
    ends_at = case when p_patch ? 'ends_at' then (p_patch ->> 'ends_at')::timestamptz else ends_at end,
    location = case when p_patch ? 'location' then nullif(btrim(p_patch ->> 'location'), '') else location end,
    link = case when p_patch ? 'link' then nullif(btrim(p_patch ->> 'link'), '') else link end,
    pinned = case when p_patch ? 'pinned' then (p_patch ->> 'pinned')::boolean else pinned end,
    updated_at = now()
  where id = p_post;
  if p_patch ? 'attachment_ids' then
    perform turnin_private.link_attachments(array(select jsonb_array_elements_text(p_patch -> 'attachment_ids'))::uuid[], p.author_id, 'post', p.course_id, 'post', p_post, 10);
  end if;
exception when check_violation or invalid_text_representation or datetime_field_overflow then raise exception 'invalid_input';
end $$;

create or replace function turnin.delete_post(p_post uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p turnin.course_posts;
begin
  select * into p from turnin.course_posts where id = p_post;
  if not found then raise exception 'not_found'; end if;
  perform turnin_private.require_prof(p.course_id);
  update turnin.attachments set status = 'removed', linked_type = null, linked_id = null where linked_type = 'post' and linked_id = p_post;
  delete from turnin.course_posts where id = p_post;
end $$;

-- ---------------------------------------------------------------------------
-- Upload slots
-- ---------------------------------------------------------------------------
create or replace function turnin.create_upload_slot(p_scope text, p_ref uuid, p_filename text, p_mime text, p_size bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := turnin_private.require_uid(); p turnin.profiles;
  v_name text; v_ext text; v_bucket text; v_max bigint; v_allowed jsonb; v_blocked jsonb; v_id uuid := gen_random_uuid();
  a record; v_count int; v_max_files int; v_course uuid;
begin
  p := turnin_private.active_profile(v_uid);
  perform turnin_private.rate_check('upload_slot');
  if p_scope is null or p_size is null or p_size <= 0 or p_filename is null or p_mime is null
     or p_mime !~ '^[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+*-]+$' or char_length(p_mime) > 100 then raise exception 'invalid_input'; end if;
  v_name := regexp_replace(regexp_replace(p_filename, '^.*[/\\]', ''), '[^A-Za-z0-9._ -]', '_', 'g');
  v_name := left(btrim(v_name), 120);
  if v_name = '' or v_name like '.%' and char_length(v_name) < 2 or v_name !~ '\.[A-Za-z0-9]{1,10}$' then raise exception 'file_type_not_allowed'; end if;
  v_ext := lower(substring(v_name from '\.([A-Za-z0-9]{1,10})$'));
  v_blocked := turnin_private.cfg('upload_blocked_ext', '[]'::jsonb);
  if v_blocked ? v_ext then raise exception 'file_type_not_allowed'; end if;
  v_allowed := turnin_private.cfg('upload_allowed_ext', '[]'::jsonb);
  v_max := turnin_private.cfg_num('max_upload_mb', 25)::bigint * 1048576;
  v_max_files := turnin_private.cfg_num('max_attachments_per_submission', 10)::int;
  if (select count(*) from turnin.attachments where owner_id = v_uid and status = 'pending' and created_at > now() - interval '1 day') >= 30 then raise exception 'too_many_pending'; end if;

  if p_scope = 'submission' then
    select x.id, x.kind, x.status, x.course_id, x.settings, x.due_at, x.late_policy into a from turnin.assignments x where x.id = p_ref;
    if not found then raise exception 'not_found'; end if;
    if not turnin_private.is_student(a.course_id, v_uid) then raise exception 'not_member'; end if;
    if a.status = 'closed' then raise exception 'assignment_closed'; end if;
    if a.status <> 'published' then raise exception 'not_open'; end if;
    if a.kind not in ('file','written') then raise exception 'attachments_not_allowed'; end if;
    if now() > turnin_private.effective_cutoff(a.id, v_uid) then raise exception 'deadline_passed'; end if;
    if jsonb_typeof(a.settings -> 'allowed_ext') = 'array' and jsonb_array_length(a.settings -> 'allowed_ext') > 0 then v_allowed := a.settings -> 'allowed_ext'; end if;
    v_max := least(v_max, coalesce(nullif((a.settings ->> 'max_mb'), '')::numeric, 1e9)::bigint * 1048576);
    v_max_files := least(v_max_files, coalesce(nullif((a.settings ->> 'max_files'), '')::int, 1000));
    select count(*) into v_count from turnin.attachments
      where owner_id = v_uid and scope = 'submission' and ref_id = p_ref and status in ('pending','ready');
    if v_count >= v_max_files + 3 then raise exception 'too_many_files'; end if;
    v_bucket := 'turnin-submissions';
  elsif p_scope in ('assignment','post') then
    if not turnin_private.is_prof(p_ref, v_uid) then raise exception 'forbidden'; end if;
    v_bucket := 'turnin-materials'; v_max := turnin_private.cfg_num('max_material_mb', 50)::bigint * 1048576;
  elsif p_scope = 'doubt' then
    if not turnin_private.is_member(p_ref, v_uid) then raise exception 'not_member'; end if;
    v_bucket := 'turnin-submissions';
    if (select count(*) from turnin.attachments where owner_id = v_uid and scope = 'doubt' and ref_id = p_ref and status in ('pending','ready') and linked_id is null) >= 10 then raise exception 'too_many_files'; end if;
  elsif p_scope = 'group' then
    if not exists (select 1 from turnin.group_members gm where gm.group_id = p_ref and gm.user_id = v_uid) then raise exception 'not_member'; end if;
    v_bucket := 'turnin-materials';
  else
    raise exception 'invalid_input';
  end if;
  if p_size > v_max then raise exception 'file_too_large'; end if;
  if not (v_allowed ? v_ext) then raise exception 'file_type_not_allowed'; end if;

  insert into turnin.attachments (id, owner_id, scope, ref_id, bucket, path, name, mime, size_bytes)
  values (v_id, v_uid, p_scope, p_ref, v_bucket, v_uid::text || '/' || v_id::text || '/' || v_name, v_name, lower(p_mime), p_size);
  return jsonb_build_object('attachment_id', v_id, 'bucket', v_bucket, 'path', v_uid::text || '/' || v_id::text || '/' || v_name);
end $$;

-- Service role: called by turnin-finalize after validating the stored object.
create or replace function turnin_private.finalize_attachment(p_attachment uuid, p_ok boolean, p_reason text default null, p_size bigint default null, p_sha256 text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.attachments;
begin
  select * into a from turnin.attachments where id = p_attachment for update;
  if not found then raise exception 'not_found'; end if;
  if a.status <> 'pending' then return; end if;
  if p_ok then
    if not exists (select 1 from storage.objects o where o.bucket_id = a.bucket and o.name = a.path) then raise exception 'object_missing'; end if;
    update turnin.attachments set status = 'ready', finalized_at = now(), size_bytes = coalesce(p_size, size_bytes), sha256 = p_sha256 where id = a.id;
  else
    update turnin.attachments set status = 'rejected', reject_reason = left(coalesce(p_reason, 'rejected'), 300), finalized_at = now() where id = a.id;
  end if;
end $$;
