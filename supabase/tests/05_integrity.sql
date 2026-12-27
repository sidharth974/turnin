-- Editor telemetry, revisions, unexplained characters, risk scoring, similarity visibility, integrity cases
begin;
select tt.world();
do $$
declare w uuid; c uuid; sess uuid; sess2 uuid; s1 uuid; s2 uuid; m uuid; cs uuid; i int; big text;
begin
  w := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1'));
  sess := turnin.start_editor_session(w);
  perform turnin.log_editor_events(sess, '[{"t":1000,"type":"paste_blocked","n":300},{"t":2000,"type":"blur","n":10},{"t":3000,"type":"focus","n":0},{"t":4000,"type":"key_burst","n":9}]'::jsonb);
  perform tt.throws(format($q$select turnin.log_editor_events(%L, '[{"type":"hack","n":1}]'::jsonb)$q$, sess), 'invalid_input', 'unknown event type refused');
  perform tt.throws(format($q$select turnin.log_editor_events(%L, (select jsonb_agg(jsonb_build_object('type','focus','n',0)) from generate_series(1,201)))$q$, sess), 'invalid_input', 'more than 200 events per call refused');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.log_editor_events(%L, '[]'::jsonb)$q$, sess), 'not_found', 'cannot log into another student''s session');
  perform tt.throws(format($q$select turnin.save_revision(%L, '{"text":"x"}'::jsonb, 1, 0)$q$, sess), 'not_found', 'cannot save revisions into another student''s session');
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select turnin.start_editor_session(%L)$q$, w), 'not_member', 'non-members cannot open sessions');
  perform tt.as_user(tt.id('s1'));
  perform turnin.save_revision(sess, jsonb_build_object('text', repeat('a', 50)), 50, 0);
  perform turnin.save_revision(sess, jsonb_build_object('text', repeat('a', 600)), 100, 0);
  perform tt.eq((select unexplained_chars from turnin.v_revisions where seq = 2), 450, 'unexplained = inserted - typed');
  perform tt.eq((select unexplained_chars from turnin.v_revisions where seq = 1), 0, 'typed text is explained');
  perform tt.throws(format($q$select turnin.save_revision(%L, '[1]'::jsonb, 0, 0)$q$, sess), 'invalid_input', 'revision content must be an object');
  perform turnin.save_revision(sess, jsonb_build_object('text', repeat('a', 400)), 0, 0);
  perform tt.eq((select unexplained_chars from turnin.v_revisions where seq = 3), 0, 'deleting text creates no unexplained characters');
  perform turnin.save_draft(w, repeat('a', 400));
  perform turnin.submit(w);
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select typed_chars from turnin.v_integrity_summary where assignment_id = w), 150::bigint, 'typed chars aggregated');
  perform tt.eq((select blocked_paste_chars from turnin.v_integrity_summary where assignment_id = w), 300::bigint, 'blocked paste chars aggregated from events');
  perform tt.eq((select blur_count from turnin.v_integrity_summary where assignment_id = w), 1, 'blur events counted');
  perform tt.eq((select unexplained_chars from turnin.v_integrity_summary where assignment_id = w), 450::bigint, 'unexplained chars aggregated');
  perform tt.eq((select revisions from turnin.v_integrity_summary where assignment_id = w), 3, 'revisions counted');
  perform tt.eq((select risk from turnin.v_integrity_summary where assignment_id = w), 'medium', '450 unexplained chars = medium risk');
  perform tt.ok((select reasons from turnin.v_integrity_summary where assignment_id = w) @> array['unexplained_chars_medium'], 'risk reasons listed');
  perform tt.eq((select risk from turnin.v_submissions where assignment_id = w), 'medium', 'v_submissions carries the risk');
  perform tt.eq((select paste_blocked from turnin.v_submissions where assignment_id = w), 300::bigint, 'v_submissions carries paste_blocked');
  -- thresholds are configuration, not code
  perform tt.sux('update turnin.app_config set value = jsonb_set(value, ''{unexplained_medium}'', ''1000'') where key = ''risk_thresholds''');
  perform tt.as_user(tt.id('s1'));
  perform tt.sux(format('update turnin.integrity_stats set updated_at = now() where assignment_id = %L', w));
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok((select risk from turnin.v_integrity_summary where assignment_id = w) in ('low','medium'), 'risk recomputed with new thresholds');
  perform tt.eq((select risk from turnin.v_integrity_summary where assignment_id = w), 'low', 'raised threshold lowers the risk');
  perform tt.sux('update turnin.app_config set value = jsonb_set(value, ''{unexplained_medium}'', ''150'') where key = ''risk_thresholds''');
  -- privacy of telemetry
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_integrity_summary'), 0::bigint, 'students cannot read integrity summaries');
  perform tt.eq(tt.n('select * from turnin.v_revisions'), 0::bigint, 'students cannot read other students'' revisions');
  perform tt.throws('select * from turnin.integrity_stats', 'permission denied', 'integrity_stats table is not readable');
  perform tt.throws('select * from turnin.editor_events', 'permission denied', 'events table is not readable');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_revisions'), 3::bigint, 'a student can read their own revisions');
  perform tt.eq(tt.n('select * from turnin.v_integrity_summary'), 0::bigint, 'but not the risk summary');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(tt.n('select * from turnin.v_integrity_summary'), 0::bigint, 'other professors cannot read integrity data');
  perform tt.eq(tt.n('select * from turnin.v_revisions'), 0::bigint, 'other professors cannot read revisions');
  -- after the deadline sessions cannot be opened
  perform tt.sux(format('update turnin.assignments set due_at = now() - interval ''1 hour'' where id = %L', w));
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.start_editor_session(%L)$q$, w), 'deadline_passed', 'no telemetry sessions after the cutoff');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.log_editor_events(%L, '[]'::jsonb)$q$, sess), 'deadline_passed', 'no events after the cutoff');

  -- rate limit
  c := tt.mk_assignment('code', '7 days', jsonb_build_object('starter_files', jsonb_build_object('main.py', repeat('#', 100))));
  perform tt.as_user(tt.id('s3'));
  sess2 := turnin.start_editor_session(c);
  perform turnin.save_revision(sess2, jsonb_build_object('files', jsonb_build_object('main.py', repeat('#', 100))), 0, 0);
  perform tt.eq((select unexplained_chars from turnin.v_revisions where assignment_id = c), 0, 'starter code is not counted as unexplained');
  for i in 1..120 loop perform turnin.log_editor_events(sess2, '[{"type":"focus","n":0}]'::jsonb); end loop;
  perform tt.throws(format($q$select turnin.log_editor_events(%L, '[{"type":"focus","n":0}]'::jsonb)$q$, sess2), 'rate_limited', 'event logging is rate limited');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.start_editor_session(%L)$q$, c), 'not_member', 'professors have no editor sessions');

  -- ================= similarity =================
  w := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(w, 'alpha beta gamma delta'); perform turnin.submit(w);
  perform tt.as_user(tt.id('s2')); perform turnin.save_draft(w, 'alpha beta gamma delta!'); perform turnin.submit(w);
  perform tt.as_user(tt.id('s3')); perform turnin.save_draft(w, 'something else entirely'); perform turnin.submit(w);
  s1 := tt.sus(format('select id from turnin.submissions where assignment_id = %L and student_id = %L', w, tt.id('s1')))::uuid;
  s2 := tt.sus(format('select id from turnin.submissions where assignment_id = %L and student_id = %L', w, tt.id('s2')))::uuid;
  perform tt.su();
  perform tt.eq(turnin_private.store_similarity(w, jsonb_build_array(
      jsonb_build_object('submission_a', s2, 'submission_b', s1, 'score', 0.93, 'kind', 'text', 'ranges', jsonb_build_object('a', jsonb_build_array(jsonb_build_array(0, 10)), 'b', jsonb_build_array(jsonb_build_array(2, 12)))),
      jsonb_build_object('submission_a', s1, 'submission_b', tt.sus(format('select id from turnin.submissions where assignment_id = %L and student_id = %L', w, tt.id('s3')))::uuid, 'score', 0.1, 'kind', 'text'))), 1, 'store_similarity keeps matches above the minimum score only');
  perform tt.throws(format($q$select turnin_private.store_similarity(%L, jsonb_build_array(jsonb_build_object('submission_a', %L, 'submission_b', %L, 'score', 0.5, 'kind', 'text')))$q$, w, s1, gen_random_uuid()), 'invalid_input', 'matches must reference real submissions of the assignment');
  perform tt.as_user(tt.id('prof1'));
  m := (select id from turnin.v_similarity_matches where assignment_id = w);
  perform tt.ok(m is not null, 'professor sees the match');
  perform tt.eq((select score from turnin.v_similarity_matches where id = m), 0.93::numeric, 'score exposed to the professor');
  perform tt.ok((select name_a || name_b from turnin.v_similarity_matches where id = m) like '%Student One%' and (select name_a || name_b from turnin.v_similarity_matches where id = m) like '%Student Two%', 'both names shown to the professor');
  perform tt.ok((select ranges from turnin.v_similarity_matches where id = m) ? 'a', 'ranges returned');
  perform tt.eq((select similarity_max from turnin.v_submissions where id = s1), 0.93::numeric, 'similarity_max on v_submissions');
  perform tt.eq((select risk from turnin.v_submissions where id = s1), 'high', 'high similarity raises risk');
  perform tt.eq((select risk from turnin.v_submissions where assignment_id = w and student_id = tt.id('s3')), 'low', 'unrelated student stays low');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_similarity_matches'), 0::bigint, 'student cannot see matches');
  perform tt.throws('select * from turnin.similarity_matches', 'permission denied', 'matches table not readable');
  perform tt.ok(not exists (select 1 from information_schema.columns where table_schema = 'turnin' and table_name = 'v_my_submissions' and column_name like '%simil%'), 'student submission view has no similarity columns');
  perform tt.as_user(tt.id('ta'));
  perform tt.eq(tt.n('select * from turnin.v_similarity_matches'), 0::bigint, 'TA cannot see matches');
  perform tt.as_user(tt.id('prof2'));
  perform tt.throws(format($q$select turnin.decide_match(%L, 'dismissed', 'x')$q$, m), 'forbidden', 'other professor cannot decide matches');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.decide_match(m, 'dismissed', 'common boilerplate');
  perform tt.eq((select risk from turnin.v_submissions where id = s1), 'low', 'dismissing a match removes its risk contribution');
  perform turnin.decide_match(m, 'confirmed', 'copied');
  perform tt.eq((select risk from turnin.v_submissions where id = s1), 'high', 'confirmed match is high risk');
  perform tt.throws(format($q$select turnin.open_case(%L, %L, 'x')$q$, m, tt.sus(format('select id from turnin.submissions where assignment_id = %L and student_id = %L', w, tt.id('s3')))), 'invalid_input', 'case must target one of the match submissions');

  -- ================= cases =================
  cs := turnin.open_case(m, s1, 'Your answer is nearly identical to another submission. Please explain.');
  perform tt.throws(format($q$select turnin.open_case(%L, %L, 'again')$q$, m, s1), 'case_already_open', 'one open case per submission');
  perform tt.eq((select student_name is not null from turnin.v_cases where id = cs), true, 'professor sees the case with the student name');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(tt.n(format('select * from turnin.v_cases where id = %L', cs)), 0::bigint, 'other professor cannot see the case');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_cases'), 0::bigint, 'student cannot read the professor case view');
  perform tt.as_user(tt.id('prof1'));
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_my_cases'), 1::bigint, 'student sees their case');
  perform tt.ok((select professor_note from turnin.v_my_cases) like '%nearly identical%', 'student sees the professor note');
  perform tt.ok(not exists (select 1 from information_schema.columns where table_schema = 'turnin' and table_name = 'v_my_cases' and column_name in ('match_id','submission_b','name_b','score','student_id')), 'case view carries no match or other-student columns');
  perform tt.ok(tt.sus(format('select body || title from turnin.notifications where kind = ''case_opened'' and user_id = %L', tt.id('s1'))) not like '%Student Two%', 'case notification does not name the other student');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_my_cases'), 0::bigint, 'the other student does not see the case');
  perform tt.throws(format($q$select turnin.respond_to_case(%L, 'hello')$q$, cs), 'not_found', 'only the student under review can respond');
  perform tt.as_user(tt.id('s1'));
  perform turnin.respond_to_case(cs, 'I studied with a classmate; here is how I worked.');
  perform tt.eq((select status from turnin.v_my_cases), 'responded', 'case responded');
  perform tt.eq((select my_response from turnin.v_my_cases), 'I studied with a classmate; here is how I worked.', 'student sees own response');
  perform tt.throws(format($q$select turnin.resolve_case(%L, 'cleared', 'x')$q$, cs), 'forbidden', 'student cannot resolve');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''case_response'''), 1::bigint, 'professor notified of the response');
  perform turnin.resolve_case(cs, 'warning', 'First offence, written warning.');
  perform tt.throws(format($q$select turnin.resolve_case(%L, 'cleared', 'again')$q$, cs), 'invalid_state', 'resolved case is final');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq((select outcome from turnin.v_my_cases), 'warning', 'student sees the outcome');
  perform tt.throws(format($q$select turnin.respond_to_case(%L, 'late reply')$q$, cs), 'invalid_state', 'no replies after resolution');

  -- ================= auto-queue after the deadline =================
  perform tt.eq(tt.sus(format('select similarity_queued_at is not null from turnin.assignments where id = %L', w)), 'true', 'a stored run marks the assignment as analysed (no automatic re-run)');
  w := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(w, 'one'); perform turnin.submit(w);
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''similarity_queued'')'), '0', 'nothing queued while the deadline is in the future');
  perform tt.as_user(tt.id('s2')); perform turnin.save_draft(w, 'two'); perform turnin.submit(w);
  perform tt.sux(format('update turnin.assignments set due_at = now() - interval ''1 hour'' where id = %L', w));
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''similarity_queued'')'), '1', 'tick queues similarity after the deadline');
  perform tt.eq(tt.sus(format('select count(*) from turnin.similarity_queue where assignment_id = %L and status = ''queued''', w))::int, 1, 'queue row created and waiting (no pg_net configured)');
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''similarity_queued'')'), '0', 'queueing is idempotent');
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok(turnin.request_similarity_run(w) is not null, 'professor can request a run');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.request_similarity_run(%L)$q$, w), 'forbidden', 'student cannot request a run');
end $$;
rollback;
