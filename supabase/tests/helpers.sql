-- Test helpers (schema tt, not part of the turnin dump). Loaded by run.sh after the migrations.
drop schema if exists tt cascade;
create schema tt;
grant usage on schema tt to public;

create function tt.su() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- create an auth user (email verified by default); phone is stored the way GoTrue does (no leading +)
create function tt.mkuser(p_email text, p_phone text default null, p_email_verified boolean default true, p_phone_verified boolean default false)
returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  perform tt.su();
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, phone, phone_confirmed_at, created_at)
  values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          case when p_email_verified then now() end, ltrim(p_phone, '+'), case when p_phone_verified then now() end, now());
  return v;
end $$;

create function tt.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform tt.su();
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  execute 'set local role authenticated';
end $$;

create function tt.as_anon() returns void language plpgsql as $$
begin
  perform tt.su();
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
end $$;

create function tt.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_msg; end if;
  raise notice 'ok - %', p_msg;
end $$;

create function tt.eq(p_actual anyelement, p_expected anyelement, p_msg text) returns void language plpgsql as $$
begin
  if p_actual is distinct from p_expected then raise exception 'FAILED: % (expected %, got %)', p_msg, p_expected, p_actual; end if;
  raise notice 'ok - %', p_msg;
end $$;

-- statement must fail with a message containing p_expect
create function tt.throws(p_sql text, p_expect text, p_msg text default null) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(p_expect in sqlerrm) = 0 then
      raise exception 'FAILED: % - expected error "%", got "%"', coalesce(p_msg, p_sql), p_expect, sqlerrm;
    end if;
    raise notice 'ok - % (denied: %)', coalesce(p_msg, p_sql), p_expect;
    return;
  end;
  raise exception 'FAILED: % - expected error "%" but statement succeeded', coalesce(p_msg, p_sql), p_expect;
end $$;

-- scalar helpers run as the current role
create function tt.n(p_sql text) returns bigint language plpgsql as $$
declare v bigint; begin execute 'select count(*) from (' || p_sql || ') q' into v; return v; end $$;
create function tt.s(p_sql text) returns text language plpgsql as $$
declare v text; begin execute p_sql into v; return v; end $$;
create function tt.j(p_sql text) returns jsonb language plpgsql as $$
declare v jsonb; begin execute p_sql into v; return v; end $$;

grant execute on all functions in schema tt to public;

-- ---------------------------------------------------------------------------
-- Standard fixtures. Built through the real RPCs; call at the start of a (rolled back) test transaction.
--   institutions: tt.test (auto-approve) -> 'inst', other.test -> 'inst2', strict.test (manual approval) -> 'inst3'
--   users: owner (admin), prof1 (course A), prof2 (other institution, course B), s1 s2 s3 (course A roster), s4 (other institution, course B), ta (TA in A)
--   courses: A (prof1, roster mode) and B (prof2)
-- ---------------------------------------------------------------------------
create table tt.ids (name text primary key, id uuid not null);
grant select on tt.ids to public;
create function tt.id(p text) returns uuid language sql stable as $$ select id from tt.ids where name = p $$;
create function tt.put(p text, p_id uuid) returns uuid language plpgsql security definer as $$
begin
  insert into tt.ids values (p, p_id) on conflict (name) do update set id = excluded.id;
  return p_id;
end $$;

create function tt.world() returns void language plpgsql as $$
declare v uuid; ca uuid; cb uuid; r record;
begin
  perform tt.su();
  update turnin.app_config set value = '"owner@tt.test"' where key = 'owner_email';
  insert into turnin.institutions (name, domains, auto_approve_faculty) values ('Test University', '{tt.test}', true) returning id into v; perform tt.put('inst', v);
  insert into turnin.institutions (name, domains, auto_approve_faculty) values ('Other College', '{other.test}', true) returning id into v; perform tt.put('inst2', v);
  insert into turnin.institutions (name, domains, auto_approve_faculty) values ('Strict U', '{strict.test}', false) returning id into v; perform tt.put('inst3', v);

  for r in select * from (values ('owner','owner@tt.test','admin','Olivia Owner'), ('prof1','prof1@tt.test','professor','Prof One'), ('prof2','prof2@other.test','professor','Prof Two'),
        ('s1','s1@tt.test','student','Student One'), ('s2','s2@tt.test','student','Student Two'), ('s3','s3@tt.test','student','Student Three'),
        ('s4','s4@other.test','student','Student Four'), ('ta','ta@tt.test','student','Tina TA')) t(k, e, role, nm) loop
    v := tt.mkuser(r.e); perform tt.put(r.k, v);
    perform tt.as_user(v);
    perform turnin.complete_onboarding(r.role, r.nm);
  end loop;

  perform tt.as_user(tt.id('prof1'));
  ca := turnin.create_course('CS101', 'Intro to Programming', 'Fall 2026', 'Basics', '#3f3d8f'); perform tt.put('courseA', ca);
  perform turnin.roster_add(ca, 'A001', 'Student One', 's1@tt.test', null);
  perform turnin.roster_add(ca, 'A002', 'Student Two', 's2@tt.test', null);
  perform turnin.roster_add(ca, 'A003', 'Student Three', 's3@tt.test', null);
  perform turnin.roster_add(ca, 'A004', 'Tina TA', 'ta@tt.test', null);
  perform turnin.set_member_role(ca, tt.id('ta'), 'ta');
  perform tt.as_user(tt.id('prof2'));
  cb := turnin.create_course('PH200', 'Physics', 'Fall 2026', '', '#aa3355'); perform tt.put('courseB', cb);
  perform turnin.roster_add(cb, 'B001', 'Student Four', 's4@other.test', null);
  perform tt.su();
end $$;

-- published assignment in course A (quiz stays draft until questions are set), due in p_due, created by prof1
create function tt.mk_assignment(p_kind text, p_due interval default '7 days', p_extra jsonb default '{}') returns uuid language plpgsql as $$
declare v uuid;
begin
  perform tt.as_user(tt.id('prof1'));
  v := turnin.create_assignment(tt.id('courseA'), jsonb_build_object('kind', p_kind, 'title', p_kind || ' task', 'points', 100,
        'due_at', (now() + p_due)::text, 'status', case when p_kind = 'quiz' then 'draft' else 'published' end) || p_extra);
  perform tt.su();
  return v;
end $$;

grant execute on all functions in schema tt to public;

-- membership check that works whatever the current role is
create function tt.is_member(p_course uuid, p_user uuid) returns boolean language sql security definer as $$
  select exists (select 1 from turnin.course_members where course_id = p_course and user_id = p_user)
$$;
grant execute on function tt.is_member(uuid, uuid) to public;

-- run SQL with owner privileges whatever the current role (read-only checks of internals); returns first column as text
create function tt.sus(p_sql text) returns text language plpgsql security definer as $$
declare v text; begin execute p_sql into v; return v; end $$;
-- run a statement with owner privileges (simulated time travel, direct tampering)
create function tt.sux(p_sql text) returns void language plpgsql security definer as $$
begin execute p_sql; end $$;
grant execute on function tt.sus(text), tt.sux(text) to public;

-- like tt.throws but runs the statement with owner privileges (triggers still fire)
create function tt.throws_su(p_sql text, p_expect text, p_msg text default null) returns void language plpgsql as $$
begin
  perform tt.throws(format('select tt.sux(%L)', p_sql), p_expect, p_msg);
end $$;
grant execute on function tt.throws_su(text, text, text) to public;
