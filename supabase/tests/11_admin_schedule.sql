-- Admin views, faculty allowlist remover, scheduling transitions
begin;
select tt.world();
do $$
declare inst uuid; a uuid; b uuid; ca uuid := tt.id('courseA');
begin
  perform tt.as_user(tt.id('owner'));
  inst := turnin.admin_upsert_institution(null, 'Sched College', array['sched.test'], true);
  perform turnin.admin_add_faculty_email(inst, 'Prof.X@sched.test');
  perform turnin.admin_add_faculty_email(inst, 'prof.y@sched.test');
  perform tt.eq((select faculty_allowlist from turnin.v_admin_institutions where id = inst), array['prof.x@sched.test','prof.y@sched.test'], 'allowlist listed');
  perform tt.eq((select domains from turnin.v_admin_institutions where id = inst), array['sched.test'], 'domains listed');
  perform tt.eq((select auto_approve_faculty from turnin.v_admin_institutions where id = inst), true, 'auto approve listed');
  perform turnin.admin_remove_faculty_email(inst, 'PROF.X@sched.test');
  perform tt.eq((select faculty_allowlist from turnin.v_admin_institutions where id = inst), array['prof.y@sched.test'], 'email removed');
  perform tt.throws(format($q$select turnin.admin_remove_faculty_email(%L, 'nobody@sched.test')$q$, inst), 'not_found', 'removing an unknown email fails');
  perform turnin.admin_set_config('doubt_sla_hours', '24'::jsonb);
  perform tt.eq((select value from turnin.v_admin_config where key = 'doubt_sla_hours'), '24'::jsonb, 'config round-trips');
  perform tt.eq(tt.n('select * from turnin.v_admin_config where key in (''owner_email'',''functions_url'')'), 0::bigint, 'operator keys hidden');
  perform tt.eq(tt.n('select * from turnin.v_admin_config where key ~* ''(secret|token|key|cron)'''), 0::bigint, 'no secret-looking keys');
  perform tt.throws($q$select turnin.admin_set_config('cron_secret', '"x"'::jsonb)$q$, 'invalid_input', 'cannot set secret-looking config');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(tt.n('select * from turnin.v_admin_institutions'), 0::bigint, 'non-admin sees no institutions');
  perform tt.eq(tt.n('select * from turnin.v_admin_config'), 0::bigint, 'non-admin sees no config');
  perform tt.throws(format($q$select turnin.admin_remove_faculty_email(%L, 'prof.y@sched.test')$q$, inst), 'forbidden', 'non-admin cannot remove');
  perform tt.as_anon();
  perform tt.throws('select * from turnin.v_admin_config', 'permission denied', 'anon blocked');

  -- scheduling
  perform tt.as_user(tt.id('prof1'));
  a := turnin.create_assignment(ca, jsonb_build_object('kind','written','title','Later','points',10,'due_at',(now()+interval '9 days')::text));
  perform tt.eq((select status from turnin.v_assignments where id = a), 'draft', 'starts as draft');
  perform tt.throws(format($q$select turnin.update_assignment(%L, '{"status":"scheduled"}')$q$, a), 'publish_at_required', 'scheduling needs publish_at');
  perform tt.throws(format($q$select turnin.update_assignment(%L, jsonb_build_object('status','scheduled','publish_at',(now()-interval '1 hour')::text))$q$, a), 'publish_at_required', 'publish_at must be in the future');
  perform tt.throws(format($q$select turnin.update_assignment(%L, '{"status":"closed"}')$q$, a), 'invalid_input', 'other statuses refused');
  perform turnin.update_assignment(a, jsonb_build_object('status','scheduled','publish_at',(now()+interval '2 days')::text));
  perform tt.eq((select status from turnin.v_assignments where id = a), 'scheduled', 'draft -> scheduled');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n(format('select * from turnin.v_assignments where id = %L', a)), 0::bigint, 'scheduled work is hidden from students');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.update_assignment(a, '{"status":"draft"}');
  perform tt.eq((select status from turnin.v_assignments where id = a), 'draft', 'scheduled -> draft');
  perform turnin.update_assignment(a, jsonb_build_object('status','scheduled','publish_at',(now()+interval '2 days')::text));
  perform turnin.publish_assignment(a);
  perform tt.eq((select status from turnin.v_assignments where id = a), 'published', 'publish_assignment works on scheduled');
  perform tt.throws(format($q$select turnin.update_assignment(%L, '{"status":"scheduled","publish_at":null}')$q$, a), 'invalid_state', 'published cannot be rescheduled');

  -- tick publishes due scheduled work
  b := turnin.create_assignment(ca, jsonb_build_object('kind','written','title','Soon','points',10,'due_at',(now()+interval '9 days')::text));
  perform turnin.update_assignment(b, jsonb_build_object('status','scheduled','publish_at',(now()+interval '1 hour')::text));
  perform tt.su();
  perform turnin_private.tick();
  perform tt.eq((select status from turnin.assignments where id = b), 'scheduled', 'tick leaves future work alone');
  update turnin.assignments set publish_at = now() - interval '1 minute' where id = b;
  perform turnin_private.tick();
  perform tt.eq((select status from turnin.assignments where id = b), 'published', 'tick publishes due scheduled work');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n(format('select * from turnin.v_assignments where id = %L', b)), 1::bigint, 'students now see it');
end $$;
rollback;
