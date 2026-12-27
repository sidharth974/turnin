-- Roster enrollment (genuine students policy), course join, membership, cross-course isolation
begin;
select tt.world();
do $$
declare u uuid; ca uuid := tt.id('courseA'); cb uuid := tt.id('courseB'); r jsonb; code text; rid uuid; n bigint;
begin
  -- ---- import: duplicates, invalid phone/email, normalisation
  perform tt.as_user(tt.id('prof1'));
  r := turnin.roster_import(ca, '[
    {"roll_no":"I001","full_name":"Imp One","email":"  Imp.One@TT.test ","phone":"98765 43210"},
    {"roll_no":"I002","full_name":"Imp Two","email":"imp.two@tt.test"},
    {"roll_no":"I003","full_name":"Bad Phone","email":"bp@tt.test","phone":"abc"},
    {"roll_no":"I004","full_name":"Bad Email","email":"not-an-email"},
    {"roll_no":"I005","full_name":"No Contact"},
    {"roll_no":"I002","full_name":"Dup Roll","email":"other@tt.test"},
    {"roll_no":"I006","full_name":"Dup Email","email":"IMP.TWO@tt.test"},
    {"roll_no":"I007","full_name":"Phone Only","phone":"+91 90000 00007"},
    {"roll_no":"","full_name":"Empty Roll","email":"er@tt.test"},
    "garbage"
  ]'::jsonb);
  perform tt.eq((r ->> 'added')::int, 3, 'import adds only the valid rows');
  perform tt.eq((r ->> 'skipped')::int, 7, 'import skips bad rows without failing the batch');
  perform tt.eq(jsonb_array_length(r -> 'errors'), 7, 'one error entry per bad row');
  perform tt.ok(r -> 'errors' @> '[{"row":3,"reason":"invalid_phone"}]'::jsonb, 'invalid phone reported with row number');
  perform tt.ok(r -> 'errors' @> '[{"row":4,"reason":"invalid_email"}]'::jsonb, 'invalid email reported');
  perform tt.ok(r -> 'errors' @> '[{"row":5,"reason":"contact_required"}]'::jsonb, 'missing contact reported');
  perform tt.ok(r -> 'errors' @> '[{"row":6,"reason":"duplicate_in_batch"}]'::jsonb, 'duplicate roll in batch reported');
  perform tt.ok(r -> 'errors' @> '[{"row":7,"reason":"duplicate_in_batch"}]'::jsonb, 'duplicate email in batch reported');
  perform tt.eq((select email from turnin.v_roster where roll_no = 'I001'), 'imp.one@tt.test', 'email normalised to lowercase');
  perform tt.eq((select phone from turnin.v_roster where roll_no = 'I001'), '+919876543210', 'phone normalised to E.164 with default country code');
  perform tt.eq((select phone from turnin.v_roster where roll_no = 'I007'), '+919000000007', 'international phone normalised');
  r := turnin.roster_import(ca, '[{"roll_no":"I001","full_name":"Imp One Renamed","email":"imp.one@tt.test"}]'::jsonb);
  perform tt.eq((r ->> 'updated')::int, 1, 're-import upserts by roll/email/phone');
  perform tt.eq((select full_name from turnin.v_roster where roll_no = 'I001'), 'Imp One Renamed', 'upsert updated the name');
  perform tt.throws(format($q$select turnin.roster_import(%L, (select jsonb_agg(jsonb_build_object('roll_no','R'||g,'full_name','x','email','x'||g||'@tt.test')) from generate_series(1,2001) g))$q$, ca), 'too_many_rows', 'more than 2000 rows refused');
  perform tt.throws(format($q$select turnin.roster_add(%L, 'I001', 'Again', 'zz@tt.test', null)$q$, ca), 'already_on_roster', 'roster_add refuses an existing roll number');
  perform tt.throws(format($q$select turnin.roster_add(%L, 'X1', 'No contact', null, null)$q$, ca), 'contact_required', 'roster_add needs email or phone');

  -- ---- auto-add on signup via verified email
  u := tt.mkuser('imp.one@tt.test'); perform tt.put('imp1', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Imp One');
  perform tt.ok(tt.is_member(ca, u), 'onboarding via verified email auto-joins the course');
  perform tt.eq((select roll_no from turnin.v_me), 'I001', 'roll number copied to profile');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''roster_joined'''), 1::bigint, 'student notified of enrolment');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select status from turnin.v_roster where roll_no = 'I001'), 'joined', 'roster row marked joined');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''roster_student_joined'' and body = ''I001'''), 1::bigint, 'professor notified when a student joins');

  -- ---- via verified phone (email domain unknown; institution comes from the course)
  u := tt.mkuser(null, '+919000000007', true, true); perform tt.put('ph7', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Phone Seven');
  perform tt.eq((select institution_name from turnin.v_me), 'Test University', 'institution taken from the roster course');
  perform tt.ok(tt.is_member(ca, u), 'onboarding via verified phone auto-joins');

  -- ---- unverified identifiers never match
  u := tt.mkuser('unv@tt.test', '+917000000001', false, true); perform tt.put('unv', u); perform tt.as_user(u);
  perform tt.as_user(tt.id('prof1'));
  perform turnin.roster_add(ca, 'U1', 'Unverified Email', 'unv@tt.test', null);
  perform tt.as_user(u);
  perform tt.throws($q$select turnin.complete_onboarding('student','Unv')$q$, 'domain_not_allowed', 'unverified email gives no domain and no roster match');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.roster_add(ca, 'U2', 'Verified Phone', null, '+917000000001');
  perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Unv');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select status from turnin.v_roster where roll_no = 'U1'), 'invited', 'row listing the unverified email stays invited');
  perform tt.eq((select status from turnin.v_roster where roll_no = 'U2'), 'joined', 'row matching the verified phone joined');

  -- ---- professor adds an already registered student: added immediately
  u := tt.mkuser('late@tt.test'); perform tt.put('late', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Late Joiner');
  perform tt.ok(not tt.is_member(ca, u), 'registered student is not a member before being listed');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.roster_add(ca, 'L1', 'Late Joiner', 'late@tt.test', null);
  perform tt.ok(tt.is_member(ca, u), 'adding a registered user to the roster enrols them immediately');
  -- updating the roster email later also enrols
  u := tt.mkuser('later@tt.test'); perform tt.put('later', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Later');
  perform tt.as_user(tt.id('prof1'));
  rid := turnin.roster_add(ca, 'L2', 'Later', 'someone.else@tt.test', null);
  perform tt.ok(not tt.is_member(ca, u), 'not enrolled while the roster lists another email');
  perform turnin.roster_update(rid, '{"email":"later@tt.test"}'::jsonb);
  perform tt.ok(tt.is_member(ca, u), 'roster_update to a verified email enrols immediately');

  -- ---- claim_roster is idempotent
  perform tt.as_user(tt.id('s1'));
  r := turnin.claim_roster();
  perform tt.ok(r -> 'joined_course_ids' @> to_jsonb(array[ca]), 'claim_roster reports the matched course');
  r := turnin.claim_roster();
  perform tt.eq((select count(*) from turnin.v_my_stats), 1::bigint, 'claim_roster twice leaves state intact');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''roster_joined'''), 1::bigint, 'claim_roster does not notify twice');

  -- ---- join_course: roster mode refuses non-rostered, code mode allows, removed never
  perform tt.as_user(tt.id('prof1'));
  code := (select join_code from turnin.v_courses where id = ca);
  perform tt.ok(code is not null, 'professor sees the join code');
  u := tt.mkuser('norost@tt.test'); perform tt.put('norost', u); perform tt.as_user(u);
  perform turnin.complete_onboarding('student', 'Not On Roster');
  perform tt.throws(format($q$select turnin.join_course(%L)$q$, code), 'not_on_roster', 'roster mode: join by code refused when not on the roster');
  perform tt.throws($q$select turnin.join_course('NOSUCH12')$q$, 'invalid_code', 'unknown code refused');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.update_course(ca, '{"enrollment_mode":"code"}'::jsonb);
  perform tt.eq((select enrollment_mode from turnin.v_courses where id = ca), 'code', 'enrollment mode patched');
  perform tt.as_user(u);
  perform tt.eq(turnin.join_course(lower(code)), ca, 'code mode: join by code allowed (case-insensitive)');
  perform tt.eq(turnin.join_course(code), ca, 'joining twice is idempotent');
  perform tt.eq((select my_role from turnin.v_courses where id = ca), 'student', 'joined as student');
  perform tt.eq((select join_code from turnin.v_courses where id = ca), null, 'students never see the join code');
  -- cross-institution students cannot use the code
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select turnin.join_course(%L)$q$, code), 'invalid_code', 'student of another institution cannot join');
  -- professors cannot join as students
  perform tt.as_user(tt.id('prof2'));
  perform tt.throws(format($q$select turnin.join_course(%L)$q$, code), 'forbidden', 'professor cannot join through join_course');

  -- ---- removal revokes access and cannot be bypassed with the code
  perform tt.as_user(tt.id('prof1'));
  perform turnin.roster_remove(ca, (select id from turnin.v_roster where roll_no = 'A003'));
  perform tt.ok(not tt.is_member(ca, tt.id('s3')), 'roster_remove removes the membership');
  perform tt.as_user(tt.id('s3'));
  perform tt.eq(tt.n('select * from turnin.v_courses'), 0::bigint, 'removed student no longer sees the course');
  perform tt.throws(format($q$select turnin.join_course(%L)$q$, code), 'not_on_roster', 'removed student cannot rejoin by code even in code mode');
  perform tt.eq(jsonb_array_length(turnin.claim_roster() -> 'joined_course_ids'), 0, 'claim_roster does not re-add a removed student');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.roster_add(ca, 'A003', 'Student Three', 's3@tt.test', null);
  perform tt.ok(tt.is_member(ca, tt.id('s3')), 're-adding a removed student restores access');

  -- ---- leaving
  perform tt.as_user(tt.id('s2'));
  perform turnin.leave_course(ca);
  perform tt.eq(tt.n('select * from turnin.v_courses'), 0::bigint, 'student left the course');
  perform tt.eq(jsonb_array_length(turnin.claim_roster() -> 'joined_course_ids'), 0, 'claim_roster does not re-add a student who left');

  -- ---- privacy / isolation
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_roster'), 0::bigint, 'student sees no roster rows');
  perform tt.throws('select * from turnin.course_roster', 'permission denied', 'student cannot read the roster table');
  perform tt.throws(format($q$select turnin.roster_add(%L, 'Z1', 'Z', 'z@tt.test', null)$q$, ca), 'forbidden', 'student cannot call roster_add');
  perform tt.throws(format($q$select turnin.roster_import(%L, '[]'::jsonb)$q$, ca), 'forbidden', 'student cannot call roster_import');
  perform tt.throws(format($q$select turnin.roster_remove(%L, %L)$q$, ca, rid), 'forbidden', 'student cannot call roster_remove');
  perform tt.throws(format($q$select turnin.roster_update(%L, '{"email":"x@tt.test"}'::jsonb)$q$, rid), 'forbidden', 'student cannot call roster_update');
  perform tt.eq((select count(*) from turnin.v_course_members where roll_no is not null), 0::bigint, 'students never see roll numbers of members');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(tt.n('select * from turnin.v_roster where course_id = ' || quote_literal(ca)), 0::bigint, 'professor of B sees no roster of A');
  perform tt.eq(tt.n('select * from turnin.v_roster'), 1::bigint, 'professor of B sees only their own roster');
  perform tt.throws(format($q$select turnin.roster_add(%L, 'Q1', 'Q', 'q@other.test', null)$q$, ca), 'forbidden', 'professor of B cannot add to course A');
  perform tt.throws(format($q$select turnin.roster_remove(%L, %L)$q$, ca, rid), 'forbidden', 'professor of B cannot remove from course A');
  perform tt.throws(format($q$select turnin.update_course(%L, '{"title":"hijack"}'::jsonb)$q$, ca), 'forbidden', 'professor of B cannot edit course A');
  perform tt.throws(format($q$select turnin.rotate_join_code(%L)$q$, ca), 'forbidden', 'professor of B cannot rotate the code of A');
  perform tt.eq(tt.n('select * from turnin.v_courses'), 1::bigint, 'professor of B sees only course B');
  perform tt.as_anon();
  perform tt.throws('select * from turnin.v_roster', 'permission denied', 'anon cannot read the roster view');
  perform tt.throws(format($q$select turnin.roster_add(%L, 'Q1', 'Q', 'q@tt.test', null)$q$, ca), 'permission denied', 'anon cannot call roster_add');

  -- ---- members: roles, removal
  perform tt.as_user(tt.id('prof1'));
  perform tt.throws(format($q$select turnin.set_member_role(%L, %L, 'professor')$q$, ca, tt.id('s1')), 'forbidden', 'a student cannot be made professor');
  perform tt.throws(format($q$select turnin.set_member_role(%L, %L, 'student')$q$, ca, tt.id('prof1')), 'forbidden', 'course owner cannot be demoted');
  perform turnin.remove_member(ca, tt.id('s1'));
  perform tt.ok(not tt.is_member(ca, tt.id('s1')), 'remove_member removes access');
  perform tt.eq((select status from turnin.v_roster where roll_no = 'A001'), 'removed', 'remove_member also marks the roster row removed');
  perform tt.throws(format($q$select turnin.remove_member(%L, %L)$q$, ca, tt.id('prof1')), 'forbidden', 'cannot remove a professor');
  perform tt.ok(length(turnin.rotate_join_code(ca)) = 8 and turnin.rotate_join_code(ca) <> code, 'join code rotates');
  perform turnin.archive_course(ca, true);
  perform tt.throws(format($q$select turnin.roster_add(%L, 'Q9', 'Q', 'q9@tt.test', null)$q$, ca), 'course_archived', 'archived course refuses roster changes');
end $$;
rollback;
