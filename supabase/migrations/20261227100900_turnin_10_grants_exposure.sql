-- Turnin 10: privileges (deny by default) and PostgREST exposure.
-- Re-run `select turnin_private.apply_grants();` at the end of every future migration that adds objects.

create or replace function turnin_private.apply_grants()
returns void language plpgsql set search_path = '' as $$
declare r record;
begin
  grant usage on schema turnin to anon, authenticated, service_role;
  grant usage on schema turnin_private to service_role;

  -- start from nothing
  revoke all on all tables in schema turnin from public, anon, authenticated;
  revoke all on all sequences in schema turnin from public, anon, authenticated;
  revoke all on all functions in schema turnin from public, anon, authenticated;
  revoke all on all tables in schema turnin_private from public, anon, authenticated;
  revoke all on all sequences in schema turnin_private from public, anon, authenticated;
  revoke all on all functions in schema turnin_private from public, anon, authenticated;

  -- clients: SELECT on views only ...
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'turnin' and c.relkind = 'v' loop
    execute format('grant select on turnin.%I to authenticated', r.relname);
  end loop;
  -- ... plus two RLS-protected tables that Realtime has to read directly
  grant select on turnin.notifications, turnin.doubt_events to authenticated;
  -- ... and EXECUTE on the public RPC surface (every function in schema turnin; internals live in turnin_private)
  grant execute on all functions in schema turnin to authenticated;

  -- Postgres checks EXECUTE on functions called inside a view against the invoking role (tables are checked against the view owner),
  -- so the read-only predicate helpers the views call must be executable by authenticated. turnin_private is NOT exposed through
  -- PostgREST, so clients cannot call them; everything else in turnin_private stays service_role only.
  grant usage on schema turnin_private to authenticated;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'turnin_private' and p.proname in ('att_json','can_read_group','doubt_visible','group_role','is_admin','is_group_mod',
                  'is_member','is_prof','is_staff','is_student','status_text','strip_results') loop
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;

  -- svc_* wrappers are for the service role only
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'turnin' and p.proname like 'svc\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;

  -- service role (edge functions, cron owner uses its own privileges)
  grant all on all tables in schema turnin to service_role;
  grant all on all sequences in schema turnin to service_role;
  grant execute on all functions in schema turnin to service_role;
  grant all on all tables in schema turnin_private to service_role;
  grant all on all sequences in schema turnin_private to service_role;
  grant execute on all functions in schema turnin_private to service_role;
end $$;

alter default privileges in schema turnin revoke execute on functions from public;
alter default privileges in schema turnin_private revoke execute on functions from public;

-- Service-role wrappers (edge functions call these through PostgREST; turnin_private is never exposed)
create or replace function turnin.svc_record_code_run(p_student uuid, p_assignment uuid, p_kind text, p_code jsonb, p_status text,
  p_passed int, p_total int, p_score numeric, p_results jsonb)
returns uuid language sql security definer set search_path = '' as $$
  select turnin_private.record_code_run(p_student, p_assignment, p_kind, p_code, p_status, p_passed, p_total, p_score, p_results)
$$;
create or replace function turnin.svc_finalize_attachment(p_attachment uuid, p_ok boolean, p_reason text default null, p_size bigint default null, p_sha256 text default null)
returns void language sql security definer set search_path = '' as $$
  select turnin_private.finalize_attachment(p_attachment, p_ok, p_reason, p_size, p_sha256)
$$;
create or replace function turnin.svc_store_similarity(p_assignment uuid, p_matches jsonb)
returns int language sql security definer set search_path = '' as $$
  select turnin_private.store_similarity(p_assignment, p_matches)
$$;
create or replace function turnin.svc_effective_cutoff(p_assignment uuid, p_student uuid)
returns timestamptz language sql security definer set search_path = '' as $$
  select turnin_private.effective_cutoff(p_assignment, p_student)
$$;
create or replace function turnin.svc_claim_pushes(p_limit int default 200)
returns table (notification_id uuid, user_id uuid, title text, body text, ref jsonb, token text, platform text)
language sql security definer set search_path = '' as $$
  select * from turnin_private.claim_pushes(p_limit)
$$;

do $$ begin perform turnin_private.apply_grants(); end $$;

-- Expose the schema to PostgREST: APPEND to the existing list, never replace it.
do $$
declare v_cur text; v_new text;
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    select (regexp_match(c, '^pgrst\.db_schemas=(.*)$'))[1] into v_cur
      from pg_roles r, unnest(r.rolconfig) c where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%';
    v_cur := coalesce(nullif(btrim(v_cur), ''), 'public,graphql_public');
    if not (string_to_array(replace(v_cur, ' ', ''), ',') @> array['turnin']) then
      v_new := v_cur || ',turnin';
      execute format('alter role authenticator set pgrst.db_schemas = %L', v_new);
    end if;
  end if;
exception when insufficient_privilege then raise notice 'turnin: could not alter role authenticator; add "turnin" to Exposed schemas in the dashboard (API settings)';
end $$;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
