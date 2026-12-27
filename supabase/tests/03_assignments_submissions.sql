-- Assignment lifecycle, drafts, submit, late policy, cutoff, unsubmit, immutability, state machine, grading and publish visibility
begin;
select tt.world();
do $$
declare ca uuid := tt.id('courseA'); a uuid; a2 uuid; a3 uuid; s uuid; r jsonb; v_hash text; sub turnin.v_my_submissions; n bigint;
begin
  -- ---- lifecycle and visibility
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.create_assignment(%L, '{"kind":"written","title":"x"}'::jsonb)$q$, ca), 'forbidden', 'student cannot create assignments');
  perform tt.as_user(tt.id('prof2'));
  perform tt.throws(format($q$select turnin.create_assignment(%L, '{"kind":"written","title":"x"}'::jsonb)$q$, ca), 'forbidden', 'professor of another course cannot create assignments');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.create_assignment(%L, '{"kind":"written","title":"x","bogus":1}'::jsonb)$q$, ca), 'invalid_input', 'unknown payload key refused');
  perform tt.throws(format($q$select turnin.create_assignment(%L, '{"kind":"poem","title":"x"}'::jsonb)$q$, ca), 'invalid_input', 'unknown kind refused');
  a2 := turnin.create_assignment(ca, jsonb_build_object('kind','written','title','Hidden draft','status','draft'));
  a3 := turnin.create_assignment(ca, jsonb_build_object('kind','written','title','Scheduled','status','scheduled','publish_at', (now() + interval '1 hour')::text, 'due_at', (now() + interval '3 days')::text));
  perform tt.eq((select status from turnin.v_assignments where id = a2), 'draft', 'professor sees draft');
  perform tt.eq((select status from turnin.v_assignments where id = a3), 'scheduled', 'professor sees scheduled');
  perform tt.eq((select student_count from turnin.v_assignments where id = a3), 3, 'professor sees counts');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_assignments'), 0::bigint, 'student sees neither draft nor scheduled assignments');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'hello')$q$, a2), 'not_open', 'cannot work on an unpublished assignment');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.create_assignment(%L, '{"kind":"quiz","title":"q","status":"published"}'::jsonb)$q$, ca), 'quiz_needs_questions', 'quiz cannot be published without questions');
  perform tt.su();
  update turnin.assignments set publish_at = now() - interval '1 minute' where id = a3;
  perform turnin_private.tick();
  perform tt.eq((select status from turnin.assignments where id = a3), 'published', 'tick publishes due scheduled assignments');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''assignment_published'''), 1::bigint, 'publish notified students');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.publish_assignment(a2);
  perform turnin.update_assignment(a2, '{"title":"Renamed"}'::jsonb);
  perform tt.eq((select title from turnin.v_assignments where id = a2), 'Renamed', 'update_assignment works');
  perform tt.throws(format($q$select turnin.update_assignment(%L, '{"kind":"code"}'::jsonb)$q$, a2), 'invalid_input', 'kind cannot be patched');
  perform turnin.close_assignment(a2);
  perform tt.throws(format($q$select turnin.publish_assignment(%L)$q$, a2), 'invalid_state', 'closed assignments cannot be re-published through publish');
  perform turnin.delete_assignment(a2);
  perform tt.eq(tt.n('select * from turnin.v_assignments where id = ' || quote_literal(a2)), 0::bigint, 'delete_assignment removes it');

  -- ---- draft, submit, receipt
  a := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq((select my_status from turnin.v_assignments where id = a), 'missing', 'nothing saved yet: missing');
  sub := turnin.save_draft(a, 'my first answer');
  perform tt.eq(sub.status, 'draft', 'save_draft returns the draft row');
  perform tt.eq((select my_status from turnin.v_assignments where id = a), 'draft', 'my_status draft');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'x', '{"language":"python","files":{"a.py":"x"}}'::jsonb)$q$, a), 'invalid_input', 'code payload refused on a written assignment');
  perform tt.throws(format($q$select turnin.save_draft(%L, repeat('x', 100001))$q$, a), 'text_too_large', 'oversized text refused');
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select turnin.save_draft(%L, 'intruder')$q$, a), 'not_member', 'non-member cannot draft');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.save_draft(%L, 'prof')$q$, a), 'not_member', 'professor cannot draft as a student');
  perform tt.eq(tt.n('select * from turnin.v_submissions where assignment_id = ' || quote_literal(a)), 0::bigint, 'professor does not see drafts');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_my_submissions where assignment_id = ' || quote_literal(a)), 0::bigint, 'other students never see my draft');
  perform tt.throws(format($q$select turnin.submit(%L)$q$, a), 'nothing_to_submit', 'cannot submit without a draft');
  perform tt.as_user(tt.id('s1'));
  r := turnin.submit(a);
  perform tt.eq((r ->> 'version')::int, 1, 'first submit is version 1');
  perform tt.eq((r ->> 'is_late')::boolean, false, 'on time');
  select * into sub from turnin.v_my_submissions where assignment_id = a;
  v_hash := encode(sha256(convert_to(sub.id::text || '1' || tt.sus(format('select content_hash from turnin.submissions where id = %L', sub.id)) || sub.submitted_at::text, 'utf8')), 'hex');
  perform tt.eq(sub.receipt_hash, v_hash, 'receipt = sha256(id || version || content_hash || submitted_at)');
  perform tt.eq(sub.my_status, 'submitted', 'my_status submitted');
  perform tt.eq((select streak_current from turnin.v_me), 1, 'on-time submit starts the streak');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'edit after submit')$q$, a), 'already_submitted', 'no edits once submitted');
  perform tt.throws(format($q$select turnin.submit(%L)$q$, a), 'already_submitted', 'no double submit');
  perform tt.throws('update turnin.submissions set answer_text = ''hax''', 'permission denied', 'direct table writes are denied');
  perform tt.throws(format($q$insert into turnin.submissions (assignment_id, student_id) values (%L, %L)$q$, a, tt.id('s2')), 'permission denied', 'direct table insert denied');
  perform tt.throws_su(format('update turnin.submissions set answer_text = ''hax'' where id = %L', sub.id), 'submission_immutable', 'even a privileged UPDATE cannot rewrite a submitted answer');
  perform tt.throws_su(format('delete from turnin.submission_versions where submission_id = %L', sub.id), 'submission_immutable', 'receipts cannot be deleted');
  perform tt.eq(tt.n('select * from turnin.v_submission_versions where submission_id = ' || quote_literal(sub.id)), 1::bigint, 'owner sees the version snapshot');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_submission_versions'), 0::bigint, 'other students cannot see versions');

  -- ---- state machine (draft -> graded is not allowed)
  perform turnin.save_draft(a, 'second student draft');
  perform tt.throws_su(format('update turnin.submissions set status = ''graded'' where assignment_id = %L and student_id = %L', a, tt.id('s2')), 'invalid_state', 'draft -> graded refused');
  perform tt.throws_su(format('update turnin.submissions set student_id = %L where assignment_id = %L and student_id = %L', tt.id('s3'), a, tt.id('s2')), 'immutable_field', 'submission ownership cannot change');

  -- ---- unsubmit, edit, resubmit -> version 2
  perform tt.as_user(tt.id('s1'));
  perform turnin.unsubmit(a);
  perform tt.eq((select my_status from turnin.v_assignments where id = a), 'draft', 'unsubmit returns to draft');
  perform turnin.save_draft(a, 'my improved answer');
  r := turnin.submit(a);
  perform tt.eq((r ->> 'version')::int, 2, 'resubmit is version 2');
  perform tt.eq(tt.n('select * from turnin.v_submission_versions where submission_id = ' || quote_literal(sub.id)), 2::bigint, 'both versions are kept');
  perform tt.eq((select snapshot ->> 'answer_text' from turnin.v_submission_versions where submission_id = sub.id and version = 1), 'my first answer', 'old version snapshot preserved');
  perform tt.eq((select streak_current from turnin.v_me), 1, 'second submit on the same day does not inflate the streak');

  a2 := tt.mk_assignment('written', '7 days', '{"allow_resubmit":false}');
  perform tt.as_user(tt.id('s1'));
  perform turnin.save_draft(a2, 'one shot'); perform turnin.submit(a2);
  perform tt.throws(format($q$select turnin.unsubmit(%L)$q$, a2), 'resubmit_not_allowed', 'unsubmit refused when resubmission is off');

  -- ---- past deadline / closed
  a3 := tt.mk_assignment('written', '1 day');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(a3, 'draft before deadline');
  perform tt.sux(format('update turnin.assignments set due_at = now() - interval ''1 hour'' where id = ''%s''', a3));
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.submit(%L)$q$, a3), 'deadline_passed', 'submit after the deadline refused (no late policy)');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'late edit')$q$, a3), 'deadline_passed', 'draft edit after the deadline refused');
  perform tt.eq((select my_status from turnin.v_assignments where id = a3), 'draft', 'unsubmitted draft stays a draft in the student view');
  perform tt.as_user(tt.id('s3'));
  perform tt.eq((select my_status from turnin.v_assignments where id = a3), 'missing', 'no submission: missing');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select status from turnin.v_grade_book where assignment_id = a3 and student_id = tt.id('s3')), 'missing', 'grade book shows missing');
  perform tt.eq((select status from turnin.v_grade_book where assignment_id = a3 and student_id = tt.id('s1')), 'draft', 'grade book shows draft');
  perform turnin.close_assignment(a3);
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.save_draft(%L, 'x')$q$, a3), 'assignment_closed', 'closed assignment refuses work');

  -- ---- late policy with cutoff
  a3 := tt.mk_assignment('written', '1 day', jsonb_build_object('late_policy', jsonb_build_object('allow_late', true, 'penalty_per_day', 10, 'cutoff_at', (now() + interval '2 days')::text)));
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.update_assignment(%L, '{"late_policy":{"allow_late":true,"penalty_per_day":500}}'::jsonb)$q$, a3), 'invalid_input', 'penalty above 100 percent refused');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(a3, 'late work one');
  perform tt.as_user(tt.id('s2')); perform turnin.save_draft(a3, 'late work two');
  perform tt.sux(format('update turnin.assignments set due_at = now() - interval ''36 hours'' where id = ''%s''', a3));
  perform tt.as_user(tt.id('s1'));
  r := turnin.submit(a3);
  perform tt.eq((r ->> 'is_late')::boolean, true, 'submission after the due date is late');
  perform tt.eq((select my_status from turnin.v_assignments where id = a3), 'late', 'my_status late');
  perform tt.eq((select late_days from turnin.v_my_submissions where assignment_id = a3), 2, 'late days rounded up');
  perform tt.eq((select penalty_pct from turnin.v_my_submissions where assignment_id = a3), 20::numeric, 'penalty = days x per-day rate');
  perform tt.eq((select streak_current from turnin.v_me), 1, 'late submit does not extend the streak');
  perform tt.sux(format('update turnin.assignments set late_policy = jsonb_set(late_policy, ''{cutoff_at}'', to_jsonb((now() - make_interval(mins => 1))::text)) where id = ''%s''', a3));
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.submit(%L)$q$, a3), 'deadline_passed', 'after the cutoff nothing can be submitted');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'x')$q$, a3), 'deadline_passed', 'after the cutoff drafts are frozen');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.unsubmit(%L)$q$, a3), 'deadline_passed', 'after the cutoff a submission cannot be withdrawn');
  perform tt.throws_su(format('update turnin.submissions set status = ''draft'' where assignment_id = %L and student_id = %L', a3, tt.id('s1')), 'deadline_passed', 'trigger enforces the cutoff even for privileged writes');

  -- ---- grading and publish visibility
  perform tt.as_user(tt.id('prof1'));
  s := (select id from turnin.v_submissions where assignment_id = a and student_id = tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_submissions where assignment_id = ' || quote_literal(a)), 1::bigint, 'professor sees submitted work only');
  perform tt.throws(format($q$select turnin.grade_submission(%L, 101, 'too much')$q$, s), 'invalid_score', 'score above points refused');
  perform tt.throws(format($q$select turnin.grade_submission(%L, -1, 'neg')$q$, s), 'invalid_score', 'negative score refused');
  perform turnin.grade_submission(s, 88, 'Well done', '[{"id":"r1","points":88}]'::jsonb, false);
  perform tt.eq((select score from turnin.v_submissions where id = s), 88::numeric, 'professor sees the unpublished score');
  perform tt.as_user(tt.id('s1'));
  select * into sub from turnin.v_my_submissions where assignment_id = a;
  perform tt.eq(sub.score, null, 'student sees no score before publication');
  perform tt.eq(sub.feedback, null, 'student sees no feedback before publication');
  perform tt.eq(sub.status, 'submitted', 'student sees status submitted (not graded) before publication');
  perform tt.eq((select my_score from turnin.v_assignments where id = a), null, 'my_score hidden in the assignment view');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''grade_published'''), 0::bigint, 'no notification before publication');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.grade_submission(%L, 50)$q$, s), 'forbidden', 'student cannot grade');
  perform tt.as_user(tt.id('ta'));
  perform turnin.grade_submission(s, 90, 'TA adjusted');
  perform tt.throws(format($q$select turnin.publish_grades(%L)$q$, a), 'forbidden', 'TA cannot publish grades');
  perform tt.as_user(tt.id('prof2'));
  perform tt.throws(format($q$select turnin.grade_submission(%L, 10)$q$, s), 'forbidden', 'other course professor cannot grade');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(turnin.publish_grades(a), 1, 'publish_grades publishes graded work');
  perform tt.eq(turnin.publish_grades(a), 0, 'publish_grades is idempotent');
  perform tt.as_user(tt.id('s1'));
  select * into sub from turnin.v_my_submissions where assignment_id = a;
  perform tt.eq(sub.score, 90::numeric, 'published score visible to its owner');
  perform tt.eq(sub.feedback, 'TA adjusted', 'published feedback visible');
  perform tt.eq(sub.my_status, 'graded', 'my_status graded after publication');
  perform tt.eq((select my_score from turnin.v_assignments where id = a), 90::numeric, 'my_score visible after publication');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''grade_published'''), 1::bigint, 'grade publication notified');
  perform tt.throws(format($q$select turnin.unsubmit(%L)$q$, a), 'already_graded', 'graded work cannot be withdrawn');
  perform tt.eq((select avg_score_pct from turnin.v_my_stats), 90::numeric, 'stats use published scores');
  perform tt.eq(tt.n('select * from turnin.v_grade_book'), 0::bigint, 'students cannot read the grade book');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_my_submissions where score is not null'), 0::bigint, 'another student never sees my grade');
  perform tt.eq((select count(*) from turnin.v_assignments where my_score is not null), 0::bigint, 'nor in the assignment view');
  perform tt.ok(tt.sus(format('select count(*) from turnin.audit_log where entity = ''submission'' and entity_id = ''%s''', s))::int >= 2, 'grade changes are audited');

  -- ---- return for rework (reopens even after the deadline)
  perform tt.as_user(tt.id('prof1'));
  perform turnin.return_submission(s, 'please add references');
  perform tt.as_user(tt.id('s1'));
  select * into sub from turnin.v_my_submissions where assignment_id = a;
  perform tt.eq(sub.my_status, 'returned', 'returned status');
  perform tt.eq(sub.score, null, 'score withdrawn on return');
  perform tt.eq(sub.returned_note, 'please add references', 'return note visible');
  perform tt.sux(format('update turnin.assignments set due_at = now() - interval ''1 day'' where id = ''%s''', a));
  perform tt.as_user(tt.id('s1'));
  sub := turnin.save_draft(a, 'answer with references');
  perform tt.eq(sub.status, 'draft', 'returned work goes back to draft');
  r := turnin.submit(a);
  perform tt.eq((r ->> 'version')::int, 3, 'rework submitted as version 3 within the reopened window');
  perform tt.eq((r ->> 'is_late')::boolean, true, 'rework after the original due date is late');

  -- ---- excused
  perform tt.as_user(tt.id('prof1'));
  perform turnin.excuse_student(a3, tt.id('s3'), true);
  perform tt.as_user(tt.id('s3'));
  perform tt.eq((select my_status from turnin.v_assignments where id = a3), 'excused', 'excused status');
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.excuse_student(%L, %L, true)$q$, a3, tt.id('s4')), 'not_member', 'cannot excuse a non-member');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.excuse_student(%L, %L, true)$q$, a3, tt.id('s2')), 'forbidden', 'student cannot excuse');

  -- ---- dashboards
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok(tt.n('select * from turnin.v_class_health') >= 3, 'class health lists students');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq((select total_assignments from turnin.v_course_progress), (select count(*)::int from turnin.v_assignments), 'course progress counts assignments');
  perform tt.ok((select open_doubts from turnin.v_my_stats) = 0, 'stats readable');
  perform tt.ok(turnin.weekly_recap() ? 'streak_current', 'weekly recap has a streak');
  perform tt.ok(tt.n('select * from turnin.v_agenda') >= 1, 'agenda lists due assignments');
  perform tt.as_anon();
  perform tt.throws('select * from turnin.v_assignments', 'permission denied', 'anon cannot read assignments');
  perform tt.throws(format($q$select turnin.submit(%L)$q$, a), 'permission denied', 'anon cannot submit');
end $$;
rollback;
