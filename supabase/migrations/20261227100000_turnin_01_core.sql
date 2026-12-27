-- Turnin 01: core (schemas, config, institutions, profiles, helpers, onboarding, admin)
-- Everything Turnin owns lives in `turnin` (client-facing: views + RPCs) and `turnin_private`
-- (service-role / internal helpers). Self-contained: `pg_dump -n turnin -n turnin_private` restores cleanly.

create schema if not exists turnin;
create schema if not exists turnin_private;
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Config
-- ---------------------------------------------------------------------------
create table if not exists turnin.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table turnin.app_config enable row level security;

-- Operator-set secrets (service role only; never exposed). Alternative: Supabase Vault (see tick()).
create table if not exists turnin_private.secrets (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table turnin_private.secrets enable row level security;

insert into turnin.app_config (key, value) values
  ('owner_email',            '""'::jsonb),
  ('functions_url',          '""'::jsonb),
  ('regrade_window_days',    '7'::jsonb),
  ('return_window_days',     '7'::jsonb),
  ('doubt_sla_hours',        '48'::jsonb),
  ('default_phone_cc',       '"91"'::jsonb),
  ('max_code_bytes',         '262144'::jsonb),
  ('max_code_files',         '20'::jsonb),
  ('max_text_chars',         '100000'::jsonb),
  ('max_attachments_per_submission', '10'::jsonb),
  ('max_upload_mb',          '25'::jsonb),
  ('max_material_mb',        '50'::jsonb),
  ('upload_allowed_ext',     '["pdf","png","jpg","jpeg","gif","webp","txt","md","docx","pptx","xlsx","csv","zip","json","py","java","c","cpp","h","hpp","cs","js","ts","go","rs","kt","rb","php","r","sql","sh","hs","lua","dart","scala","pl","ipynb","tex"]'::jsonb),
  ('upload_blocked_ext',     '["exe","dll","bat","cmd","com","msi","scr","apk","ipa","app","jar","vbs","ps1","dmg","iso","lnk","so","dylib","svg","html","htm","xhtml","hta","jse","wsf","reg","doc","xls","ppt","rtf"]'::jsonb),
  ('rate_limits', '{
      "join_course":[10,600], "create_course":[10,3600], "roster_write":[60,60], "upload_slot":[60,600],
      "save_draft":[120,60], "submit":[30,600], "editor_session":[30,3600], "editor_events":[120,60],
      "revision":[90,60], "ask_doubt":[10,3600], "reply_doubt":[60,3600], "regrade":[10,3600],
      "group_create":[5,86400], "group_post":[20,3600], "group_comment":[60,3600], "report":[20,3600],
      "onboarding":[10,3600], "post":[60,3600], "push_token":[20,3600], "similarity":[10,3600]
    }'::jsonb),
  ('risk_thresholds', '{
      "unexplained_medium":150, "unexplained_high":500,
      "paste_attempts_medium":5, "paste_attempts_high":20,
      "blur_count_medium":30, "blur_count_high":100,
      "blur_seconds_medium":1800, "blur_seconds_high":5400,
      "similarity_medium":0.6, "similarity_high":0.85,
      "low_typing_ratio":0.2, "low_typing_min_chars":200
    }'::jsonb),
  ('similarity_min_score',   '0.3'::jsonb),
  ('similarity_auto_run',    'true'::jsonb)
on conflict (key) do nothing;

create or replace function turnin_private.cfg(p_key text, p_default jsonb default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select value from turnin.app_config where key = p_key), p_default)
$$;
create or replace function turnin_private.cfg_num(p_key text, p_default numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::numeric from turnin.app_config where key = p_key and jsonb_typeof(value) = 'number'), p_default)
$$;

create or replace function turnin_private.secret(p_key text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select value into v from turnin_private.secrets where key = p_key;
  if v is not null then return v; end if;
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using 'turnin_' || p_key;
  end if;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create table if not exists turnin.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  data jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_entity_idx on turnin.audit_log (entity, entity_id, at desc);
alter table turnin.audit_log enable row level security;

create or replace function turnin_private.audit(p_action text, p_entity text, p_entity_id uuid, p_data jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into turnin.audit_log (actor_id, action, entity, entity_id, data)
  values (auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_data, '{}'::jsonb))
$$;

create table if not exists turnin_private.rate_limits (
  user_id uuid not null,
  bucket text not null,
  window_start timestamptz not null default now(),
  n int not null default 0,
  primary key (user_id, bucket)
);
alter table turnin_private.rate_limits enable row level security;

create or replace function turnin_private.rate_check(p_bucket text, p_max int default 60, p_secs int default 60)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_cfg jsonb; v_n int; v_max int := p_max; v_secs int := p_secs;
begin
  if v_uid is null then return; end if;
  v_cfg := turnin_private.cfg('rate_limits', '{}'::jsonb) -> p_bucket;
  if v_cfg is not null and jsonb_typeof(v_cfg) = 'array' then
    v_max := (v_cfg ->> 0)::int; v_secs := (v_cfg ->> 1)::int;
  end if;
  insert into turnin_private.rate_limits as r (user_id, bucket, window_start, n)
  values (v_uid, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update
    set n = case when r.window_start < now() - make_interval(secs => v_secs) then 1 else r.n + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => v_secs) then now() else r.window_start end
  returning n into v_n;
  if v_n > v_max then raise exception 'rate_limited'; end if;
end $$;

create or replace function turnin_private.require_uid()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'unauthenticated'; end if;
  return v;
end $$;

create or replace function turnin_private.chk_text(p text, p_min int, p_max int, p_trim boolean default true)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := case when p_trim then btrim(p) else p end;
begin
  if v is null or char_length(v) < p_min or char_length(v) > p_max then raise exception 'invalid_input'; end if;
  return v;
end $$;

-- normalisers ----------------------------------------------------------------
create or replace function turnin_private.norm_email(p text)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := lower(btrim(coalesce(p, '')));
begin
  if v = '' then return null; end if;
  if char_length(v) > 254 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'invalid_email'; end if;
  return v;
end $$;

create or replace function turnin_private.norm_phone(p text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text := coalesce(btrim(p), ''); d text; cc text;
begin
  if v = '' then return null; end if;
  if v ~ '[^0-9+()\s.\-]' then raise exception 'invalid_phone'; end if;
  d := regexp_replace(v, '[^0-9]', '', 'g');
  if left(v, 1) = '+' then
    v := '+' || d;
  elsif left(d, 2) = '00' then
    v := '+' || substr(d, 3);
  elsif char_length(d) = 10 then
    cc := regexp_replace(coalesce(turnin_private.cfg('default_phone_cc', '"91"'::jsonb) #>> '{}', ''), '[^0-9]', '', 'g');
    if cc = '' then raise exception 'invalid_phone'; end if;
    v := '+' || cc || d;
  else
    raise exception 'invalid_phone';
  end if;
  if v !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'invalid_phone'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Institutions, profiles
-- ---------------------------------------------------------------------------
create table if not exists turnin.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  domains text[] not null default '{}',
  auto_approve_faculty boolean not null default false,
  created_at timestamptz not null default now()
);
alter table turnin.institutions enable row level security;

create table if not exists turnin.faculty_allowlist (
  institution_id uuid not null references turnin.institutions(id) on delete cascade,
  email text not null check (email = lower(email)),
  primary key (institution_id, email)
);
alter table turnin.faculty_allowlist enable row level security;

create table if not exists turnin.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  institution_id uuid references turnin.institutions(id) on delete set null,
  role text not null check (role in ('student','professor','admin')),
  status text not null default 'active' check (status in ('active','pending','rejected','suspended')),
  email text,
  full_name text not null check (char_length(full_name) between 1 and 120),
  roll_no text check (roll_no is null or char_length(roll_no) <= 40),
  avatar_code text check (avatar_code is null or char_length(avatar_code) <= 40),
  accent_theme text not null default 'indigo' check (char_length(accent_theme) between 1 and 32),
  theme_pref text not null default 'system' check (theme_pref in ('system','light','dark')),
  streak_current int not null default 0,
  streak_best int not null default 0,
  last_on_time_on date,
  created_at timestamptz not null default now()
);
create index if not exists profiles_institution_idx on turnin.profiles (institution_id);
alter table turnin.profiles enable row level security;

create table if not exists turnin.push_tokens (
  token text primary key check (char_length(token) between 10 and 512),
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  platform text not null check (platform in ('ios','android','web')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on turnin.push_tokens (user_id);
alter table turnin.push_tokens enable row level security;

create table if not exists turnin.languages (
  id text primary key,
  label text not null,
  version text not null,
  ext text not null,
  editor_mode text not null,
  enabled boolean not null default true
);
alter table turnin.languages enable row level security;

insert into turnin.languages (id, label, version, ext, editor_mode) values
  ('python',     'Python',      '3.12',      'py',    'python'),
  ('c',          'C',           'gcc 13',    'c',     'c'),
  ('cpp',        'C++',         'g++ 17',    'cpp',   'cpp'),
  ('java',       'Java',        '21',        'java',  'java'),
  ('javascript', 'JavaScript',  'Node 20',   'js',    'javascript'),
  ('typescript', 'TypeScript',  '5.x (Node 20)', 'ts','typescript'),
  ('go',         'Go',          '1.22',      'go',    'go'),
  ('rust',       'Rust',        '1.78',      'rs',    'rust'),
  ('kotlin',     'Kotlin',      '1.9',       'kt',    'kotlin'),
  ('csharp',     'C#',          '.NET 8',    'cs',    'csharp'),
  ('ruby',       'Ruby',        '3.3',       'rb',    'ruby'),
  ('php',        'PHP',         '8.3',       'php',   'php'),
  ('r',          'R',           '4.3',       'r',     'r'),
  ('sql',        'SQL (SQLite)','3.45',      'sql',   'sql'),
  ('bash',       'Bash',        '5.2',       'sh',    'shell'),
  ('haskell',    'Haskell',     'GHC 9.4',   'hs',    'haskell'),
  ('lua',        'Lua',         '5.4',       'lua',   'lua'),
  ('dart',       'Dart',        '3.3',       'dart',  'dart'),
  ('scala',      'Scala',       '3.3',       'scala', 'scala'),
  ('perl',       'Perl',        '5.38',      'pl',    'perl')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Identity helpers (verified identity only)
-- ---------------------------------------------------------------------------
-- Verified email / phone of an auth user. NEVER client-supplied, NEVER from profile fields.
create or replace function turnin_private.verified_email(p_uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = p_uid and u.email_confirmed_at is not null
$$;
create or replace function turnin_private.verified_phone(p_uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select '+' || ltrim(u.phone, '+') from auth.users u where u.id = p_uid and u.phone_confirmed_at is not null and nullif(u.phone, '') is not null
$$;

create or replace function turnin_private.is_owner(p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select nullif(turnin_private.cfg('owner_email', '""'::jsonb) #>> '{}', '') is not null
        and turnin_private.verified_email(p_uid) = lower(btrim(turnin_private.cfg('owner_email', '""'::jsonb) #>> '{}'))), false)
$$;

create or replace function turnin_private.is_admin(p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select turnin_private.is_owner(p_uid)
$$;

create or replace function turnin_private.active_profile(p_uid uuid default auth.uid())
returns turnin.profiles language plpgsql stable security definer set search_path = '' as $$
declare p turnin.profiles;
begin
  select * into p from turnin.profiles where id = p_uid;
  if not found then raise exception 'profile_required'; end if;
  if p.status <> 'active' then raise exception 'not_active'; end if;
  return p;
end $$;

-- notifications table needed by helper below
create table if not exists turnin.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references turnin.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  ref jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  push_claimed_at timestamptz,
  push_sent_at timestamptz
);
create index if not exists notifications_user_idx on turnin.notifications (user_id, created_at desc);
create index if not exists notifications_unpushed_idx on turnin.notifications (created_at) where push_claimed_at is null;
alter table turnin.notifications enable row level security;

create or replace function turnin_private.notify(p_user uuid, p_kind text, p_title text, p_body text default '', p_ref jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into turnin.notifications (user_id, kind, title, body, ref)
  select p_user, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 500), coalesce(p_ref, '{}'::jsonb)
  where exists (select 1 from turnin.profiles where id = p_user and status in ('active','pending'))
$$;

-- ---------------------------------------------------------------------------
-- v_me, v_languages
-- ---------------------------------------------------------------------------
create or replace view turnin.v_me as
select p.id,
       p.email,
       p.full_name, p.role, p.status, p.institution_id,
       i.name as institution_name,
       p.roll_no, p.avatar_code, p.accent_theme, p.theme_pref,
       p.streak_current, p.streak_best,
       turnin_private.is_admin(p.id) as is_admin
  from turnin.profiles p
  left join turnin.institutions i on i.id = p.institution_id
 where p.id = auth.uid();

create or replace view turnin.v_languages as
select id, label, version, ext, editor_mode from turnin.languages where enabled and auth.uid() is not null;

-- ---------------------------------------------------------------------------
-- Profile RPCs
-- ---------------------------------------------------------------------------
-- complete_onboarding is defined in migration 02 (needs the roster); stub-free: created there.

create or replace function turnin.update_profile(
  p_full_name text default null, p_roll_no text default null, p_avatar_code text default null,
  p_accent_theme text default null, p_theme_pref text default null)
returns turnin.v_me language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid(); r turnin.v_me;
begin
  perform 1 from turnin.profiles where id = v_uid;
  if not found then raise exception 'profile_required'; end if;
  update turnin.profiles set
    full_name    = coalesce(case when p_full_name is null then null else turnin_private.chk_text(p_full_name, 1, 120) end, full_name),
    roll_no      = case when p_roll_no is null then roll_no else nullif(turnin_private.chk_text(p_roll_no, 0, 40), '') end,
    avatar_code  = case when p_avatar_code is null then avatar_code else nullif(turnin_private.chk_text(p_avatar_code, 0, 40), '') end,
    accent_theme = coalesce(case when p_accent_theme is null then null else turnin_private.chk_text(p_accent_theme, 1, 32) end, accent_theme),
    theme_pref   = coalesce(p_theme_pref, theme_pref)
  where id = v_uid;
  select * into r from turnin.v_me;
  return r;
exception when check_violation then raise exception 'invalid_input';
end $$;

create or replace function turnin.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid();
begin
  perform turnin_private.rate_check('push_token');
  perform 1 from turnin.profiles where id = v_uid;
  if not found then raise exception 'profile_required'; end if;
  if p_platform not in ('ios','android','web') or p_token is null or char_length(p_token) not between 10 and 512 then raise exception 'invalid_input'; end if;
  insert into turnin.push_tokens (token, user_id, platform) values (p_token, v_uid, p_platform)
  on conflict (token) do update set user_id = v_uid, platform = p_platform, last_seen_at = now();
end $$;

create or replace function turnin.unregister_push_token(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := turnin_private.require_uid();
begin
  delete from turnin.push_tokens where token = p_token and user_id = v_uid;
end $$;

-- ---------------------------------------------------------------------------
-- Admin (owner email only)
-- ---------------------------------------------------------------------------
create or replace function turnin_private.require_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v uuid := turnin_private.require_uid();
begin
  if not turnin_private.is_admin(v) then raise exception 'forbidden'; end if;
  return v;
end $$;

create or replace function turnin.admin_upsert_institution(p_id uuid, p_name text, p_domains text[], p_auto_approve boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_dom text[];
begin
  perform turnin_private.require_admin();
  select coalesce(array_agg(distinct lower(btrim(d))) filter (where btrim(d) <> ''), '{}') into v_dom from unnest(coalesce(p_domains, '{}')) d;
  if exists (select 1 from unnest(v_dom) d where d !~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$') then raise exception 'invalid_input'; end if;
  perform turnin_private.chk_text(p_name, 2, 160);
  if exists (select 1 from turnin.institutions i where i.id is distinct from p_id and i.domains && v_dom) then raise exception 'domain_taken'; end if;
  if p_id is null then
    insert into turnin.institutions (name, domains, auto_approve_faculty) values (btrim(p_name), v_dom, coalesce(p_auto_approve, false)) returning id into v_id;
  else
    update turnin.institutions set name = btrim(p_name), domains = v_dom, auto_approve_faculty = coalesce(p_auto_approve, false) where id = p_id returning id into v_id;
    if v_id is null then raise exception 'not_found'; end if;
  end if;
  perform turnin_private.audit('institution_upsert', 'institution', v_id, jsonb_build_object('domains', v_dom));
  return v_id;
end $$;

create or replace function turnin.admin_add_faculty_email(p_institution uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform turnin_private.require_admin();
  insert into turnin.faculty_allowlist (institution_id, email) values (p_institution, turnin_private.norm_email(p_email)) on conflict do nothing;
exception when foreign_key_violation then raise exception 'not_found';
end $$;

create or replace function turnin.admin_set_config(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform turnin_private.require_admin();
  if p_key is null or p_key !~ '^[a-z][a-z0-9_]{1,63}$' or p_key like 'secret%' or p_value is null then raise exception 'invalid_input'; end if;
  insert into turnin.app_config (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform turnin_private.audit('config_set', 'config', null, jsonb_build_object('key', p_key));
end $$;

create or replace function turnin.admin_decide_faculty(p_user uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare p turnin.profiles;
begin
  perform turnin_private.require_admin();
  select * into p from turnin.profiles where id = p_user for update;
  if not found or p.role <> 'professor' then raise exception 'not_found'; end if;
  if p.status <> 'pending' then raise exception 'invalid_state'; end if;
  update turnin.profiles set status = case when p_approve then 'active' else 'rejected' end where id = p_user;
  perform turnin_private.audit(case when p_approve then 'faculty_approved' else 'faculty_rejected' end, 'profile', p_user, '{}');
  perform turnin_private.notify(p_user, 'faculty_decision',
    case when p_approve then 'Your professor account is approved' else 'Your professor request was declined' end, '', jsonb_build_object('type','profile','id',p_user));
end $$;

create or replace view turnin.v_admin_pending_faculty as
select p.id as user_id, p.email, p.full_name, i.name as institution_name, p.created_at
  from turnin.profiles p left join turnin.institutions i on i.id = p.institution_id
 where turnin_private.is_admin(auth.uid()) and p.role = 'professor' and p.status = 'pending';
