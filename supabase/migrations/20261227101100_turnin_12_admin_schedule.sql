-- Turnin 12: admin views, faculty allowlist remover, assignment scheduling via update_assignment

-- 1. admin views (admin-only; no secret-looking or operator-only keys) --------
create or replace view turnin.v_admin_institutions as
select i.id, i.name, i.domains, i.auto_approve_faculty,
       coalesce((select array_agg(f.email order by f.email) from turnin.faculty_allowlist f where f.institution_id = i.id), '{}'::text[]) as faculty_allowlist,
       i.created_at
  from turnin.institutions i
 where turnin_private.is_admin(auth.uid());

create or replace view turnin.v_admin_config as
select c.key, c.value, c.updated_at
  from turnin.app_config c
 where turnin_private.is_admin(auth.uid())
   and c.key !~* '(secret|token|password|passwd|key|cron|credential)'
   and c.key not in ('owner_email', 'functions_url');

create or replace function turnin.admin_remove_faculty_email(p_institution uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform turnin_private.require_admin();
  delete from turnin.faculty_allowlist where institution_id = p_institution and email = turnin_private.norm_email(p_email);
  if not found then raise exception 'not_found'; end if;
  perform turnin_private.audit('faculty_email_removed', 'institution', p_institution, '{}');
end $$;

-- admin_set_config must refuse the keys the view hides, so the admin screen round-trips
create or replace function turnin.admin_set_config(p_key text, p_value jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform turnin_private.require_admin();
  if p_key is null or p_key !~ '^[a-z][a-z0-9_]{1,63}$' or p_value is null then raise exception 'invalid_input'; end if;
  if p_key ~* '(secret|token|password|passwd|key|cron|credential)' then raise exception 'invalid_input'; end if;
  insert into turnin.app_config (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform turnin_private.audit('config_set', 'config', null, jsonb_build_object('key', p_key));
end $$;

-- 2. update_assignment: status draft <-> scheduled -----------------------------
create or replace function turnin.update_assignment(p_id uuid, p_patch jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare a turnin.assignments; v_uid uuid; k text; p jsonb := p_patch; v_status text; v_pub timestamptz;
begin
  a := turnin_private.assignment_row(p_id);
  v_uid := turnin_private.require_prof(a.course_id);
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_input'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('title','instructions','points','due_at','publish_at','late_policy','allow_resubmit','settings','rubric','starter_files','attachment_ids','status') then raise exception 'invalid_input'; end if;
  end loop;
  if p ? 'starter_files' then perform turnin_private.check_files_size(p -> 'starter_files'); end if;
  v_status := a.status;
  v_pub := case when p ? 'publish_at' then turnin_private.parse_ts(p, 'publish_at') else a.publish_at end;
  if p ? 'status' then
    v_status := p ->> 'status';
    if v_status is null or v_status not in ('draft','scheduled') then raise exception 'invalid_input'; end if;
    if v_status <> a.status then
      if not ((a.status = 'draft' and v_status = 'scheduled') or (a.status = 'scheduled' and v_status = 'draft')) then raise exception 'invalid_state'; end if;
      if v_status = 'scheduled' and (v_pub is null or v_pub <= now()) then raise exception 'publish_at_required'; end if;
    end if;
  end if;
  if a.status = 'scheduled' and v_status = 'scheduled' and p ? 'publish_at' and (v_pub is null or v_pub <= now()) then raise exception 'publish_at_required'; end if;
  update turnin.assignments set
    title = case when p ? 'title' then turnin_private.chk_text(p ->> 'title', 1, 200) else title end,
    instructions = case when p ? 'instructions' then coalesce(p ->> 'instructions', '') else instructions end,
    points = case when p ? 'points' then (p ->> 'points')::numeric else points end,
    due_at = case when p ? 'due_at' then turnin_private.parse_ts(p, 'due_at') else due_at end,
    publish_at = v_pub,
    status = v_status,
    late_policy = case when p ? 'late_policy' then p -> 'late_policy' else late_policy end,
    allow_resubmit = case when p ? 'allow_resubmit' then (p ->> 'allow_resubmit')::boolean else allow_resubmit end,
    settings = case when p ? 'settings' then p -> 'settings' else settings end,
    rubric = case when p ? 'rubric' then p -> 'rubric' else rubric end,
    starter_files = case when p ? 'starter_files' then p -> 'starter_files' else starter_files end
  where id = p_id;
  if p ? 'attachment_ids' then
    perform turnin_private.link_attachments(array(select jsonb_array_elements_text(p -> 'attachment_ids'))::uuid[], a.created_by, 'assignment', a.course_id, 'assignment', p_id, 10);
  end if;
  perform turnin_private.audit('assignment_updated', 'assignment', p_id, jsonb_build_object('keys', (select jsonb_agg(x) from jsonb_object_keys(p) x)));
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_input';
end $$;

do $$ begin perform turnin_private.apply_grants(); end $$;
