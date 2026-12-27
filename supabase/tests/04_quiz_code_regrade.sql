-- Quiz auto-grading, code assignments (grade run required, hidden tests), privacy of keys/tests/join codes, regrades, service wrappers
begin;
select tt.world();
do $$
declare ca uuid := tt.id('courseA'); q uuid; c uuid; r jsonb; ids uuid[]; sub turnin.v_my_submissions; s uuid; rr uuid; big text;
begin
  -- ================= quiz =================
  q := tt.mk_assignment('quiz', '7 days');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.set_quiz_questions(%L, '[{"kind":"mcq","prompt":"x","options":["a","b"],"answer":5}]'::jsonb)$q$, q), 'invalid_input', 'answer index out of range refused');
  perform tt.throws(format($q$select turnin.set_quiz_questions(%L, '[]'::jsonb)$q$, q), 'invalid_input', 'empty quiz refused');
  perform turnin.set_quiz_questions(q, '[
    {"kind":"mcq","prompt":"2+2?","options":["3","4","5"],"answer":1,"points":1,"explanation":"basic"},
    {"kind":"multi","prompt":"Primes?","options":["2","3","4","5"],"answer":[0,1,3],"points":2},
    {"kind":"short","prompt":"Capital of France?","answer":["Paris","paris france"],"points":1}]'::jsonb);
  perform tt.eq(tt.n('select * from turnin.v_quiz_keys where explanation = ''basic'''), 1::bigint, 'professor reads the keys');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_quiz_questions where assignment_id = ' || quote_literal(q)), 0::bigint, 'draft quiz questions hidden from students');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.publish_assignment(q);
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_quiz_questions where assignment_id = ' || quote_literal(q)), 3::bigint, 'published quiz questions visible to students');
  perform tt.eq(tt.n('select * from turnin.v_quiz_keys'), 0::bigint, 'students never see quiz keys');
  perform tt.throws('select * from turnin.quiz_keys', 'permission denied', 'quiz_keys table is not readable');
  perform tt.ok(not exists (select 1 from information_schema.columns where table_schema = 'turnin' and table_name = 'v_quiz_questions' and column_name in ('answer','explanation')), 'question view has no answer column');
  select array_agg(id order by ord) into ids from turnin.v_quiz_questions where assignment_id = q;
  perform tt.throws(format($q$select turnin.save_draft(%L, p_quiz => '{"%s":1}'::jsonb)$q$, q, gen_random_uuid()), 'invalid_input', 'answers for unknown questions refused');
  perform turnin.save_draft(q, p_quiz => jsonb_build_object(ids[1]::text, 1, ids[2]::text, jsonb_build_array(0, 1), ids[3]::text, '  PARIS '));
  r := turnin.submit(q);
  perform tt.eq((r ->> 'auto_score')::numeric, 50::numeric, 'quiz auto-graded on submit (mcq ok, multi wrong, short normalised ok)');
  select * into sub from turnin.v_my_submissions where assignment_id = q;
  perform tt.eq(sub.my_status, 'graded', 'quiz is graded and published immediately');
  perform tt.eq(sub.score, 50::numeric, 'quiz score visible to its owner');
  perform tt.as_user(tt.id('s2'));
  perform turnin.save_draft(q, p_quiz => jsonb_build_object(ids[1]::text, 1, ids[2]::text, jsonb_build_array(3, 1, 0), ids[3]::text, 'Paris France'));
  r := turnin.submit(q);
  perform tt.eq((r ->> 'auto_score')::numeric, 100::numeric, 'multi-select order-insensitive; alternate short answer accepted');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.set_quiz_questions(%L, '[{"kind":"short","prompt":"x","answer":"y"}]'::jsonb)$q$, q), 'has_submissions', 'quiz locked once submissions exist');
  q := tt.mk_assignment('quiz', '7 days', '{"settings":{"hold_quiz_results":true}}');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.set_quiz_questions(q, '[{"kind":"mcq","prompt":"x","options":["a","b"],"answer":0}]'::jsonb);
  perform turnin.publish_assignment(q);
  perform tt.as_user(tt.id('s1'));
  select array_agg(id) into ids from turnin.v_quiz_questions where assignment_id = q;
  perform turnin.save_draft(q, p_quiz => jsonb_build_object(ids[1]::text, 0));
  r := turnin.submit(q);
  perform tt.eq(r -> 'auto_score', 'null'::jsonb, 'held quiz hides the auto score at submit');
  perform tt.eq((select my_status from turnin.v_my_submissions where assignment_id = q), 'submitted', 'held quiz stays submitted until the professor publishes');
  perform tt.eq((select score from turnin.v_my_submissions where assignment_id = q), null, 'held quiz score hidden');

  -- ================= code =================
  c := tt.mk_assignment('code', '7 days', '{"settings":{"languages":["python","c"],"max_files":5}}');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.set_test_cases(c, '[
    {"name":"visible","stdin":"1","expected_stdout":"1","points":1},
    {"name":"hidden a","stdin":"SECRET-IN-A","expected_stdout":"SECRET-OUT-A","is_hidden":true,"points":1},
    {"name":"hidden b","stdin":"SECRET-IN-B","expected_stdout":"SECRET-OUT-B","is_hidden":true,"points":1}]'::jsonb);
  perform tt.eq(tt.n('select * from turnin.v_test_cases_prof where assignment_id = ' || quote_literal(c)), 3::bigint, 'professor sees all test cases');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(jsonb_array_length((select visible_tests from turnin.v_assignments where id = c)), 1, 'student sees only visible tests');
  perform tt.eq((select hidden_test_count from turnin.v_assignments where id = c), 2, 'student sees the number of hidden tests');
  perform tt.ok(position('SECRET' in (select visible_tests::text from turnin.v_assignments where id = c)) = 0, 'no hidden data inside visible_tests');
  perform tt.eq(tt.n('select * from turnin.v_test_cases_prof'), 0::bigint, 'v_test_cases_prof is empty for students');
  perform tt.throws('select * from turnin.test_cases', 'permission denied', 'test_cases table not readable');
  perform tt.throws(format($q$select turnin.set_test_cases(%L, '[]'::jsonb)$q$, c), 'forbidden', 'student cannot set tests');
  perform tt.throws(format($q$select turnin.save_draft(%L, p_code => '{"language":"java","files":{"Main.java":"class Main{}"}}'::jsonb)$q$, c), 'language_not_allowed', 'language outside the assignment list refused');
  perform tt.throws(format($q$select turnin.save_draft(%L, p_code => '{"language":"python","files":{"../etc":"x"}}'::jsonb)$q$, c), 'invalid_input', 'path traversal in file names refused');
  big := repeat('a', 262145);
  perform tt.throws(format($q$select turnin.save_draft(%L, p_code => jsonb_build_object('language','python','files',jsonb_build_object('main.py', %L)))$q$, c, big), 'code_too_large', 'code above 256 KB refused');
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'nothing_to_submit', 'no draft yet');
  perform turnin.save_draft(c, p_code => '{"language":"python","files":{"main.py":"print(1)"}}'::jsonb);
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'code submit without a grade run refused');
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'still refused');
  -- service role records runs
  perform tt.su();
  perform turnin_private.record_code_run(tt.id('s1'), c, 'test', '{"language":"python","files":{"main.py":"print(1)"}}'::jsonb, 'ok', 1, 1, 1, '[]'::jsonb);
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'a test run is not a grade run');
  perform tt.su();
  perform turnin_private.record_code_run(tt.id('s1'), c, 'grade', '{"language":"python","files":{"main.py":"print(2)"}}'::jsonb, 'ok', 3, 3, 3, '[]'::jsonb);
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'grade run of different code does not count');
  perform tt.su();
  perform turnin_private.record_code_run(tt.id('s2'), c, 'grade', '{"language":"python","files":{"main.py":"print(1)"}}'::jsonb, 'ok', 3, 3, 3, '[]'::jsonb);
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'another student''s grade run does not count');
  -- svc wrapper path (service_role)
  perform tt.su();
  perform tt.eq(tt.sus(format($q$select 1 from (select turnin.svc_record_code_run(%L, %L, 'grade', '{"language":"python","files":{"main.py":"print(1)"}}'::jsonb, 'ok', 2, 3, 2, '[{"id":"t1","name":"visible","passed":true,"is_hidden":false,"stdout":"1","stdin":"1","expected_stdout":"1"},{"id":"h1","is_hidden":true,"passed":false,"stdin":"SECRET-IN-A","expected_stdout":"SECRET-OUT-A"}]'::jsonb)) x$q$, tt.id('s1'), c))::int, 1, 'svc_record_code_run wrapper works');
  perform tt.as_user(tt.id('s1'));
  r := turnin.submit(c);
  perform tt.eq(r -> 'auto_score', 'null'::jsonb, 'code auto score hidden from the student by default');
  perform tt.eq(tt.sus(format('select auto_score::text from turnin.submissions where assignment_id = %L and student_id = %L', c, tt.id('s1')))::numeric, 66.67::numeric, 'auto score = earned test points / total test points x points');
  -- run visibility
  perform tt.eq(tt.n('select * from turnin.v_code_runs where kind = ''grade'''), 2::bigint, 'student sees own grade runs');
  perform tt.eq((select passed from turnin.v_code_runs where kind = 'grade' order by created_at desc, id limit 1), null, 'pass counts of grade runs hidden');
  perform tt.ok(position('SECRET' in (select string_agg(results::text, '') from turnin.v_code_runs)) = 0, 'hidden test input/expected never reach students');
  perform tt.ok(position('"stdout": "1"' in (select string_agg(results::text, '') from turnin.v_code_runs)) > 0, 'visible test details are kept for students');
  perform tt.as_user(tt.id('s3'));
  perform tt.eq(tt.n('select * from turnin.v_code_runs'), 0::bigint, 'other students cannot see my runs');
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok(position('SECRET-IN-A' in (select string_agg(results::text, '') from turnin.v_code_runs)) > 0, 'professor sees full run details');
  -- staleness: change the code after unsubmit
  perform tt.as_user(tt.id('s1'));
  perform turnin.unsubmit(c);
  perform turnin.save_draft(c, p_code => '{"language":"python","files":{"main.py":"print(3)"}}'::jsonb);
  perform tt.throws(format($q$select turnin.submit(%L)$q$, c), 'grade_run_required', 'edited code needs a fresh grade run');
  perform tt.as_user(tt.id('prof1'));
  s := (select id from turnin.v_submissions where assignment_id = c);
  perform tt.eq(tt.n('select * from turnin.v_submissions where assignment_id = ' || quote_literal(c)), 0::bigint, 'unsubmitted work is not listed for the professor');

  -- wrappers and private functions are not reachable by clients
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.svc_record_code_run(%L, %L, 'grade', '{"language":"python","files":{"main.py":"x"}}'::jsonb, 'ok', 1, 1, 1, '[]'::jsonb)$q$, tt.id('s1'), c), 'permission denied', 'students cannot fake a grade run');
  perform tt.throws(format($q$select turnin_private.record_code_run(%L, %L, 'grade', '{"language":"python","files":{"main.py":"x"}}'::jsonb, 'ok', 1, 1, 1, '[]'::jsonb)$q$, tt.id('s1'), c), 'permission denied', 'turnin_private.record_code_run is not callable by clients');
  perform tt.throws('select turnin_private.tick()', 'permission denied', 'tick is not callable by clients');
  perform tt.throws(format($q$select turnin.svc_effective_cutoff(%L, %L)$q$, c, tt.id('s1')), 'permission denied', 'svc_effective_cutoff is service role only');
  perform tt.as_anon();
  perform tt.throws(format($q$select turnin.svc_store_similarity(%L, '[]'::jsonb)$q$, c), 'permission denied', 'anon cannot call svc wrappers');
  execute 'set local role service_role';
  perform tt.ok(turnin.svc_effective_cutoff(c, tt.id('s1')) is not null, 'service_role can call svc_effective_cutoff');
  perform tt.ok(tt.n('select * from turnin.assignments') > 0, 'service_role can read tables');
  perform tt.su();

  -- ================= join-code privacy =================
  perform tt.as_user(tt.id('s1'));
  perform tt.throws('select join_code from turnin.courses', 'permission denied', 'students cannot read courses.join_code');
  perform tt.eq((select join_code from turnin.v_courses where id = ca), null, 'v_courses hides the join code from students');
  perform tt.as_user(tt.id('ta'));
  perform tt.eq((select join_code from turnin.v_courses where id = ca), null, 'v_courses hides the join code from TAs');

  -- ================= regrades =================
  q := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(q, 'regrade me'); perform turnin.submit(q);
  perform tt.as_user(tt.id('s2')); perform turnin.save_draft(q, 'other'); perform turnin.submit(q);
  perform tt.as_user(tt.id('prof1'));
  s := (select id from turnin.v_submissions where assignment_id = q and student_id = tt.id('s1'));
  perform turnin.grade_submission(s, 60, 'ok', null, false);
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.request_regrade(%L, 'this deserves more points')$q$, s), 'not_graded', 'no regrade before publication');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.publish_grades(q);
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.request_regrade(%L, 'short')$q$, s), 'invalid_input', 'reason must be meaningful');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.request_regrade(%L, 'this is not my submission')$q$, s), 'not_found', 'cannot request a regrade for someone else''s work');
  perform tt.as_user(tt.id('s1'));
  rr := turnin.request_regrade(s, 'question 3 was marked wrong, see page 2');
  perform tt.throws(format($q$select turnin.request_regrade(%L, 'second request while one is open')$q$, s), 'regrade_already_open', 'one open request per submission');
  perform tt.eq((select status from turnin.v_regrades where id = rr), 'open', 'student sees own request');
  perform tt.eq((select student_name from turnin.v_regrades where id = rr), null, 'students do not get a student_name column value');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_regrades'), 0::bigint, 'other students cannot see the request');
  perform tt.throws(format($q$select turnin.decide_regrade(%L, 'accepted', 'sure', 100)$q$, rr), 'forbidden', 'student cannot decide');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(tt.n('select * from turnin.v_regrades'), 0::bigint, 'other professor cannot see it');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select student_name from turnin.v_regrades where id = rr), 'Student One', 'professor sees the student name');
  perform tt.throws(format($q$select turnin.decide_regrade(%L, 'accepted', 'fine')$q$, rr), 'invalid_score', 'acceptance needs a new score');
  perform turnin.decide_regrade(rr, 'accepted', 'You are right', 75);
  perform tt.as_user(tt.id('s1'));
  perform tt.eq((select score from turnin.v_my_submissions where assignment_id = q), 75::numeric, 'accepted regrade updates the published score');
  perform tt.eq((select old_score from turnin.v_regrades where id = rr), 60::numeric, 'old score recorded');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''regrade_decision'''), 1::bigint, 'student notified of the decision');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''grade_updated'''), 0::bigint, 'no duplicate grade_updated notification for a regrade');
  perform tt.ok(tt.sus(format('select count(*) from turnin.audit_log where action = ''regrade_accepted'' and entity_id = %L', rr))::int = 1, 'regrade decision audited');
  perform tt.throws(format($q$select turnin.withdraw_regrade(%L)$q$, rr), 'not_found', 'decided requests cannot be withdrawn');
  -- window
  perform tt.sux(format('update turnin.submissions set grade_published_at = now() - interval ''8 days'' where id = %L', s));
  perform tt.throws(format($q$select turnin.request_regrade(%L, 'late request after the window')$q$, s), 'regrade_window_closed', 'regrade window enforced');
  perform tt.sux(format('update turnin.courses set regrade_window_days = 30 where id = %L', ca));
  rr := turnin.request_regrade(s, 'the window is now longer than a week');
  perform turnin.withdraw_regrade(rr);
  perform tt.eq((select status from turnin.v_regrades where id = rr), 'withdrawn', 'student can withdraw an open request');
end $$;
rollback;
