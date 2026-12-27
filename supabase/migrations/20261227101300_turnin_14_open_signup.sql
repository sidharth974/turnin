-- Turnin 14: no domain wall for tutors.
-- Students are genuine because a professor put them on a roster; professors on an unknown domain become `pending` until the
-- owner approves them (or `professor_signup` = 'open'). Institutions stay optional.
insert into turnin.app_config (key, value) values ('professor_signup', '"approval"'::jsonb) on conflict (key) do nothing;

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
      v_inst := turnin_private.roster_institution(v_uid);   -- on a professor's roster: institution comes from the course (may be none for independent tutors)
      if v_inst is null and not turnin_private.on_roster(v_uid) then raise exception 'domain_not_allowed'; end if;
    end if;
  elsif v_role = 'professor' then
    -- Independent tutors / colleges without a registered domain are welcome: no institution, approval by the owner
    -- (app_config.professor_signup = 'approval', the default) or open sign-up ('open').
    select exists (select 1 from turnin.faculty_allowlist f where f.institution_id = v_inst and f.email = v_email) into v_listed;
    v_status := case when v_owner or coalesce(v_auto, false) or v_listed
                       or (select value #>> '{}' from turnin.app_config where key = 'professor_signup') = 'open'
                     then 'active' else 'pending' end;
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

do $$ begin perform turnin_private.apply_grants(); end $$;
