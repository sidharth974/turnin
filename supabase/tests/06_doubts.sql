-- Doubts: anonymity to peers, private doubts, replies, helpful marks, SLA nudges, realtime event feed
begin;
select tt.world();
do $$
declare ca uuid := tt.id('courseA'); a uuid; d1 uuid; d2 uuid; d3 uuid; r1 uuid; r2 uuid; r3 uuid; i int;
begin
  a := tt.mk_assignment('written', '7 days');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.ask_doubt(%L, null, null, 'x', 'too short title')$q$, ca), 'invalid_input', 'title must be at least 3 characters');
  perform tt.throws(format($q$select turnin.ask_doubt(%L, %L, null, 'bad vis', 'b', 'secret')$q$, ca, a), 'invalid_input', 'unknown visibility refused');
  perform tt.throws(format($q$select turnin.ask_doubt(%L, %L, null, 'wrong course', 'b')$q$, tt.id('courseB'), a), 'not_member', 'cannot ask in a course I am not in');
  d1 := turnin.ask_doubt(ca, a, 'Q2', 'What does question 2 mean?', 'I do not understand the wording', 'public', true);
  d2 := turnin.ask_doubt(ca, a, null, 'Private worry about my grade', 'please keep this between us', 'private', false);
  perform tt.eq((select is_mine from turnin.v_doubts where id = d1), true, 'author sees is_mine');
  perform tt.eq((select author_name from turnin.v_doubts where id = d1), 'Student One', 'the author always sees their own name');
  perform tt.ok((select author_id from turnin.v_doubts where id = d1) = tt.id('s1'), 'author can see own id');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq((select author_name from turnin.v_doubts where id = d1), 'Anonymous', 'peers see Anonymous');
  perform tt.eq((select author_id from turnin.v_doubts where id = d1), null, 'peers get no author id');
  perform tt.eq((select is_mine from turnin.v_doubts where id = d1), false, 'is_mine false for peers');
  perform tt.eq(tt.n('select * from turnin.v_doubts where id = ' || quote_literal(d2)), 0::bigint, 'peers never see private doubts');
  perform tt.throws(format($q$select turnin.reply_doubt(%L, 'sneaky')$q$, d2), 'not_found', 'peers cannot reply to private doubts');
  perform tt.throws('select * from turnin.doubts', 'permission denied', 'doubts table (with author ids) is not readable');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select author_name from turnin.v_doubts where id = d1), 'Student One', 'professor sees the real author');
  perform tt.eq(tt.n('select * from turnin.v_doubts where id = ' || quote_literal(d2)), 1::bigint, 'professor sees private doubts');
  perform tt.ok(tt.sus(format('select title || body from turnin.notifications where kind = ''doubt_new'' and user_id = %L order by created_at limit 1', tt.id('prof1'))) not like '%Student One%', 'staff notification of an anonymous doubt does not name the student');
  perform tt.as_user(tt.id('ta'));
  perform tt.eq((select author_name from turnin.v_doubts where id = d1), 'Student One', 'TA sees the real author');
  perform tt.as_user(tt.id('s4'));
  perform tt.eq(tt.n('select * from turnin.v_doubts'), 0::bigint, 'other course students see nothing');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(tt.n('select * from turnin.v_doubts'), 0::bigint, 'other course professor sees nothing');
  perform tt.throws(format($q$select turnin.reply_doubt(%L, 'hi')$q$, d1), 'not_found', 'other course professor cannot reply');

  -- replies
  perform tt.as_user(tt.id('s2'));
  r1 := turnin.reply_doubt(d1, 'I think it means the second paragraph');
  perform tt.throws(format($q$select turnin.reply_doubt(%L, 'I am the answer', true)$q$, d1), 'forbidden', 'students cannot mark answers');
  perform tt.as_user(tt.id('s1'));
  r2 := turnin.reply_doubt(d1, 'Thanks, but what about part b?');
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''doubt_reply'''), 1::bigint, 'author notified of the peer reply');
  perform tt.as_user(tt.id('s3'));
  perform tt.eq((select author_name from turnin.v_doubt_replies where id = r1), 'Student Two', 'peer replies show real names');
  perform tt.eq((select author_name from turnin.v_doubt_replies where id = r2), 'Anonymous', 'the anonymous asker''s own replies stay masked to peers');
  perform tt.eq((select author_id from turnin.v_doubt_replies where id = r2), null, 'masked reply has no author id');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq((select author_name from turnin.v_doubt_replies where id = r2), 'Student One', 'the asker sees their own reply unmasked');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq((select author_name from turnin.v_doubt_replies where id = r2), 'Student One', 'staff see through anonymity');
  r3 := turnin.reply_doubt(d1, 'Part b is about the last paragraph', true);
  perform tt.eq((select status from turnin.v_doubts where id = d1), 'answered', 'staff answer marks the doubt answered');
  perform tt.ok((select answered_at from turnin.v_doubts where id = d1) is not null, 'answered_at set');
  perform tt.eq((select author_role from turnin.v_doubt_replies where id = r3), 'professor', 'reply author role reported');
  perform tt.eq((select is_answer from turnin.v_doubt_replies where id = r3), true, 'answer flag kept');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''doubt_reply'''), 2::bigint, 'author notified of the staff reply too');
  perform turnin.reply_doubt(d1, 'Still confused about c');
  perform tt.eq((select status from turnin.v_doubts where id = d1), 'open', 'author follow-up reopens an answered doubt');
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok(tt.n('select * from turnin.v_notifications where kind = ''doubt_followup''') >= 1, 'staff notified of the follow-up');

  -- helpful
  perform tt.as_user(tt.id('s3'));
  perform turnin.mark_helpful(r1, true); perform turnin.mark_helpful(r1, true);
  perform tt.eq((select helpful_count from turnin.v_doubt_replies where id = r1), 1, 'helpful mark counted once');
  perform tt.eq((select i_marked_helpful from turnin.v_doubt_replies where id = r1), true, 'i_marked_helpful');
  perform tt.eq((select helpful_count from turnin.v_doubts where id = d1), 1, 'doubt helpful_count aggregates replies');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.mark_helpful(%L, true)$q$, r1), 'forbidden', 'cannot mark own reply');
  perform tt.as_user(tt.id('s3'));
  perform turnin.mark_helpful(r1, false);
  perform tt.eq((select helpful_count from turnin.v_doubt_replies where id = r1), 0, 'unmark works');
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select turnin.mark_helpful(%L, true)$q$, r1), 'not_found', 'outsiders cannot mark');

  -- status
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.set_doubt_status(%L, 'resolved')$q$, d1), 'forbidden', 'peers cannot resolve my doubt');
  perform tt.as_user(tt.id('s1'));
  perform turnin.set_doubt_status(d1, 'resolved');
  perform tt.eq((select status from turnin.v_doubts where id = d1), 'resolved', 'author resolves');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.reply_doubt(%L, 'late')$q$, d1), 'doubt_resolved', 'peers cannot reply to resolved doubts');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.reply_doubt(d1, 'staff may still add a note');
  perform tt.as_user(tt.id('s1'));
  perform turnin.set_doubt_status(d1, 'open');
  perform tt.throws(format($q$select turnin.set_doubt_status(%L, 'answered')$q$, d1), 'forbidden', 'author cannot self-mark answered');

  -- similar doubts
  perform tt.as_user(tt.id('s3'));
  d3 := turnin.ask_doubt(ca, a, null, 'Meaning of question 2 wording', 'confused as well', 'public', false);
  perform tt.ok(tt.n(format('select * from turnin.similar_doubts(%L, %L)', ca, 'what does question 2 mean wording')) >= 1, 'similar_doubts finds related doubts');
  perform tt.eq(tt.n(format('select * from turnin.similar_doubts(%L, %L) where id = %L', ca, 'private worry about my grade keep between us', d2)), 0::bigint, 'similar_doubts never leaks private doubts');
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select * from turnin.similar_doubts(%L, 'question')$q$, ca), 'not_member', 'similar_doubts needs course membership');

  -- realtime event feed carries no identities and obeys audiences
  perform tt.as_user(tt.id('s2'));
  perform tt.ok(tt.n('select * from turnin.doubt_events') >= 1, 'course members can read public doubt events');
  perform tt.eq(tt.n('select * from turnin.doubt_events where audience = ''staff'''), 0::bigint, 'private doubt events are staff-only');
  perform tt.ok(not exists (select 1 from information_schema.columns where table_schema = 'turnin' and table_name = 'doubt_events' and column_name like '%author%'), 'events table has no author column');
  perform tt.as_user(tt.id('s4'));
  perform tt.eq(tt.n('select * from turnin.doubt_events'), 0::bigint, 'outsiders get no events');
  perform tt.as_user(tt.id('prof1'));
  perform tt.ok(tt.n('select * from turnin.doubt_events where audience = ''staff''') >= 1, 'staff see private doubt events');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.notifications'), tt.n('select * from turnin.v_notifications'), 'notifications table only exposes own rows');
  perform tt.eq(tt.n('select * from turnin.notifications where user_id <> ' || quote_literal(tt.id('s2'))), 0::bigint, 'RLS hides other users'' notifications');

  -- SLA nudge
  perform tt.eq((select extract(epoch from sla_due_at - created_at)::int from turnin.v_doubts where id = d3), 48 * 3600, 'sla_due_at = created + doubt_sla_hours');
  perform tt.sux(format('update turnin.doubts set sla_due_at = now() - interval ''1 hour'' where id = %L', d3));
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''doubt_nudges'')'), '1', 'tick nudges staff about doubts past their SLA');
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''doubt_nudges'')'), '0', 'only once per doubt');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''doubt_sla'''), 1::bigint, 'professor received the SLA nudge');

  -- rate limit
  perform tt.as_user(tt.id('s2'));
  for i in 1..10 loop perform turnin.ask_doubt(ca, null, null, 'rate limit ' || i, 'x'); end loop;
  perform tt.throws(format($q$select turnin.ask_doubt(%L, null, null, 'one too many', 'x')$q$, ca), 'rate_limited', 'asking doubts is rate limited');
end $$;
rollback;
