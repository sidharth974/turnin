-- Turnin 13: professor-side view of integrity cases (students keep using v_my_cases and never see the other party)
create or replace view turnin.v_cases as
select c.id, c.assignment_id, a.title as assignment_title, c.submission_id, c.student_id, p.full_name as student_name,
       c.match_id, c.status, c.professor_note, c.student_response, c.outcome, c.resolution_note,
       c.created_at, c.responded_at, c.resolved_at
  from turnin.integrity_cases c
  join turnin.assignments a on a.id = c.assignment_id
  join turnin.profiles p on p.id = c.student_id
 where turnin_private.is_prof(a.course_id, auth.uid());

do $$ begin perform turnin_private.apply_grants(); end $$;
