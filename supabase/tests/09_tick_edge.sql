-- Scheduler edge cases and data retention
begin;
select tt.world();
do $$
declare ca uuid := tt.id('courseA'); q uuid; rid uuid;
begin
  -- a scheduled quiz whose questions vanish cannot publish: tick demotes it to draft and tells the author
  perform tt.as_user(tt.id('prof1'));
  q := turnin.create_assignment(ca, jsonb_build_object('kind','quiz','title','Sched quiz','status','draft'));
  perform turnin.set_quiz_questions(q, '[{"kind":"short","prompt":"x","answer":"y"}]'::jsonb);
  perform turnin.update_assignment(q, jsonb_build_object('publish_at', (now() + interval '1 hour')::text));
  perform tt.sux(format('update turnin.assignments set status = ''scheduled'', publish_at = now() - interval ''1 minute'' where id = %L', q));
  perform tt.sux(format('delete from turnin.quiz_questions where assignment_id = %L', q));
  perform tt.eq(tt.sus('select (turnin_private.tick() -> ''errors'')::text'), '[]', 'a failing publish does not break the tick');
  perform tt.eq(tt.sus(format('select status from turnin.assignments where id = %L', q)), 'draft', 'unpublishable scheduled assignment goes back to draft');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''publish_failed'''), 1::bigint, 'author told why');

  -- roster contact data of archived courses is erased after the retention period
  perform turnin.roster_add(ca, 'Z9', 'Zed Nine', 'zed@tt.test', '+919999999999');
  perform turnin.archive_course(ca, true);
  perform tt.sux(format('update turnin.course_roster set added_at = now() - interval ''400 days'' where course_id = %L', ca));
  perform tt.sus('select turnin_private.tick()::text');
  perform tt.eq(tt.sus(format('select count(*) from turnin.course_roster where course_id = %L and (email is not null or phone is not null)', ca)), '0', 'roster contacts erased for archived courses past retention');
  perform tt.eq(tt.sus(format('select count(*) from turnin.course_roster where course_id = %L and status = ''removed''', ca)), tt.sus(format('select count(*) from turnin.course_roster where course_id = %L', ca)), 'rows retained as removed');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_roster'), 0::bigint, 'students still see no roster');

  -- deleting a course deletes its roster contacts
  perform tt.as_user(tt.id('prof2'));
  perform tt.sux(format('delete from turnin.courses where id = %L', tt.id('courseB')));
  perform tt.eq(tt.sus('select count(*) from turnin.course_roster where course_id = ' || quote_literal(tt.id('courseB'))), '0', 'course deletion cascades to roster contact data');
end $$;
rollback;
