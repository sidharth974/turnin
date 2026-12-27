-- Onboarding rules: domain check, pending professors, allowlist, admin approval, unknown domains
begin;
select tt.world();
do $$
declare u uuid; me turnin.v_me;
begin
  perform tt.as_user(tt.id('s1'));
  select * into me from turnin.v_me;
  perform tt.eq(me.role, 'student', 'student role stored');
  perform tt.eq(me.status, 'active', 'student active at once');
  perform tt.eq(me.institution_name, 'Test University', 'institution resolved from verified email domain');
  perform tt.eq(me.email, 's1@tt.test', 'email copied from auth');
  perform tt.eq(me.is_admin, false, 'student is not admin');
  perform tt.eq(me.roll_no, 'A001', 'roll number copied from roster');

  perform tt.as_user(tt.id('owner'));
  select * into me from turnin.v_me;
  perform tt.eq(me.is_admin, true, 'owner email is admin');
  perform tt.eq(me.role, 'admin', 'owner onboarded as admin');

  u := tt.mkuser('nobody@nowhere.test'); perform tt.as_user(u);
  perform tt.throws($q$select turnin.complete_onboarding('student','Nobody')$q$, 'domain_not_allowed', 'student on unknown domain refused');
  perform tt.throws($q$select turnin.complete_onboarding('admin','Nobody')$q$, 'forbidden', 'non-owner cannot self-assign admin');
  perform tt.throws($q$select turnin.complete_onboarding('wizard','Nobody')$q$, 'invalid_input', 'bad role refused');
  perform turnin.complete_onboarding('professor','Independent Tutor');
  perform tt.eq((select status from turnin.v_me), 'pending', 'professor on an unknown domain is allowed but pending owner approval');
  perform tt.eq((select institution_id is null from turnin.v_me), true, 'independent tutor has no institution');
  -- the owner approves the tutor; the tutor runs a course with no institution and rosters a student on any email domain
  perform tt.as_user(tt.id('owner'));
  perform turnin.admin_decide_faculty(u, true);
  perform tt.as_user(u);
  perform tt.eq((select status from turnin.v_me), 'active', 'approved tutor is active');
  declare tc uuid; su uuid;
  begin
    tc := turnin.create_course('TUT1', 'Private tuition', 'Spring', '', 'indigo');
    perform turnin.roster_add(tc, 'R1', 'Tutored Kid', 'kid@gmail.test', null);
    su := tt.mkuser('kid@gmail.test'); perform tt.as_user(su);
    perform turnin.complete_onboarding('student', 'Tutored Kid');
    perform tt.eq((select count(*) from turnin.v_courses where id = tc)::int, 1, 'rostered student of an independent tutor joins without any domain');
  end;

  u := tt.mkuser('unverified@tt.test', null, false); perform tt.as_user(u);
  perform tt.throws($q$select turnin.complete_onboarding('student','Unverified')$q$, 'identity_not_verified', 'unverified email refused');

  u := tt.mkuser('newprof@strict.test'); perform tt.put('newprof', u); perform tt.as_user(u);
  select * into me from turnin.complete_onboarding('professor', 'New Prof');
  perform tt.eq(me.status, 'pending', 'professor pending without allowlist');
  perform tt.throws($q$select turnin.create_course('X1','Nope')$q$, 'not_active', 'pending professor cannot create courses');
  perform tt.throws($q$select turnin.complete_onboarding('professor','Again')$q$, 'already_onboarded', 'double onboarding refused');

  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_admin_pending_faculty'), 0::bigint, 'student sees no pending faculty');
  perform tt.throws(format($q$select turnin.admin_decide_faculty(%L, true)$q$, tt.id('newprof')), 'forbidden', 'student cannot approve');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.admin_decide_faculty(%L, true)$q$, tt.id('newprof')), 'forbidden', 'professor cannot approve');
  perform tt.as_user(tt.id('owner'));
  perform tt.eq(tt.n('select * from turnin.v_admin_pending_faculty'), 1::bigint, 'admin sees pending professor');
  perform turnin.admin_decide_faculty(tt.id('newprof'), true);
  perform tt.as_user(tt.id('newprof'));
  select * into me from turnin.v_me;
  perform tt.eq(me.status, 'active', 'approved professor active');
  perform tt.ok(turnin.create_course('NEW1', 'Now allowed') is not null, 'approved professor can create a course');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''faculty_decision'''), 1::bigint, 'professor notified of decision');

  perform tt.as_user(tt.id('owner'));
  perform turnin.admin_add_faculty_email(tt.id('inst3'), 'listed@strict.test');
  u := tt.mkuser('listed@strict.test'); perform tt.as_user(u);
  select * into me from turnin.complete_onboarding('professor', 'Listed Prof');
  perform tt.eq(me.status, 'active', 'allowlisted professor active at once');

  u := tt.mkuser('rej@strict.test'); perform tt.put('rej', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('professor', 'Rej');
  perform tt.as_user(tt.id('owner'));
  perform turnin.admin_decide_faculty(tt.id('rej'), false);
  perform tt.as_user(tt.id('rej'));
  perform tt.eq((select status from turnin.v_me), 'rejected', 'rejected professor status');
  perform tt.throws($q$select turnin.create_course('R1','Nope')$q$, 'not_active', 'rejected professor blocked');

  perform tt.as_user(tt.id('owner'));
  perform tt.ok(turnin.admin_upsert_institution(null, 'Third Uni', array['third.test'], false) is not null, 'admin creates institution');
  perform tt.throws($q$select turnin.admin_upsert_institution(null, 'Dup', array['third.test'], false)$q$, 'domain_taken', 'duplicate domain refused');
  perform turnin.admin_set_config('doubt_sla_hours', '24'::jsonb);
  perform tt.throws($q$select turnin.admin_set_config('secret_key', '"x"'::jsonb)$q$, 'invalid_input', 'secret-like config keys refused');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws($q$select turnin.admin_upsert_institution(null, 'Evil', array['evil.test'], true)$q$, 'forbidden', 'professor cannot edit institutions');
  perform tt.throws($q$select turnin.admin_set_config('doubt_sla_hours', '1'::jsonb)$q$, 'forbidden', 'professor cannot edit config');

  perform tt.as_user(tt.id('s1'));
  select * into me from turnin.update_profile(p_full_name => 'Student Uno', p_accent_theme => 'teal', p_theme_pref => 'dark');
  perform tt.eq(me.full_name, 'Student Uno', 'profile name updated');
  perform tt.eq(me.theme_pref, 'dark', 'theme pref updated');
  perform tt.throws($q$select turnin.update_profile(p_theme_pref => 'neon')$q$, 'invalid_input', 'bad theme refused');
  perform turnin.register_push_token('ExponentPushToken[abcdefghij]', 'ios');
  perform tt.throws($q$select turnin.register_push_token('x', 'ios')$q$, 'invalid_input', 'short push token refused');
  perform turnin.unregister_push_token('ExponentPushToken[abcdefghij]');
  perform tt.eq(tt.n('select * from turnin.v_languages'), 20::bigint, '20 languages visible (matches the runner)');
  perform tt.eq((select ext from turnin.v_languages where id = 'python'), 'py', 'python language row');
end $$;
rollback;
