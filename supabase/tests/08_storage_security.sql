-- Storage slots/policies, attachment authorisation, notifications/push/tick, privilege model, attacker attempts
begin;
select tt.world();
do $$
declare ca uuid := tt.id('courseA'); f uuid; cd uuid; slot jsonb; slot2 jsonb; att uuid; att2 uuid; pa uuid; d uuid; post uuid; cnt bigint; g uuid; gp uuid; ga jsonb;
begin
  -- ================= privilege model =================
  perform tt.su();
  perform tt.eq(tt.n('select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in (''turnin'',''turnin_private'') and c.relkind = ''r'' and not c.relrowsecurity'), 0::bigint, 'RLS is enabled on every table');
  perform tt.eq(tt.n('select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = ''turnin'' and c.relkind = ''r'' and (has_table_privilege(''authenticated'', c.oid, ''insert,update,delete,truncate'') or has_table_privilege(''anon'', c.oid, ''select,insert,update,delete''))'), 0::bigint, 'clients have no write privileges and anon has no table privileges');
  perform tt.eq(tt.n('select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = ''turnin'' and c.relkind = ''r'' and has_table_privilege(''authenticated'', c.oid, ''select'')'), 2::bigint, 'authenticated reads exactly two RLS-protected tables (notifications, doubt_events) for Realtime');
  perform tt.eq(tt.n('select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = ''turnin'' and c.relkind = ''v'' and (not has_table_privilege(''authenticated'', c.oid, ''select'') or has_table_privilege(''anon'', c.oid, ''select''))'), 0::bigint, 'every view is readable by authenticated and not by anon');
  perform tt.eq(tt.n('select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = ''turnin'' and has_function_privilege(''anon'', p.oid, ''execute'')'), 0::bigint, 'anon can execute nothing in turnin');
  perform tt.eq(tt.n('select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = ''turnin'' and p.proname like ''svc\_%'' and has_function_privilege(''authenticated'', p.oid, ''execute'')'), 0::bigint, 'svc_* wrappers are not executable by clients');
  perform tt.eq(tt.n('select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = ''turnin'' and p.proname like ''svc\_%'' and not has_function_privilege(''service_role'', p.oid, ''execute'')'), 0::bigint, 'svc_* wrappers are executable by service_role');
  perform tt.eq(tt.n('select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = ''turnin_private'' and has_function_privilege(''authenticated'', p.oid, ''execute'')'), 12::bigint, 'only the 12 read-only view predicates in turnin_private are executable by clients');
  perform tt.eq(tt.n('select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in (''turnin'',''turnin_private'') and p.prosecdef and not (coalesce(p.proconfig, ''{}'') @> array[''search_path=""''])'), 0::bigint, 'every SECURITY DEFINER function pins search_path to empty');
  perform tt.eq(tt.n('select 1 where has_schema_privilege(''anon'', ''turnin_private'', ''usage'')'), 0::bigint, 'anon has no access to turnin_private');
  perform tt.ok(tt.n('select 1 where has_table_privilege(''service_role'', ''turnin.submissions'', ''select,insert,update,delete'')') = 1, 'service_role has table access (account deletion etc.)');
  perform tt.ok(tt.n('select 1 where has_table_privilege(''service_role'', ''turnin.push_tickets'', ''select,insert,delete'')') = 1, 'service_role owns push_tickets');
  perform tt.eq(tt.n('select 1 where has_table_privilege(''authenticated'', ''turnin.push_tickets'', ''select'')'), 0::bigint, 'push_tickets is service-role only');
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    perform tt.ok((select string_agg(c, ',') from pg_roles r, unnest(r.rolconfig) c where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%') like '%turnin%', 'turnin appended to the PostgREST exposed schemas');
    perform tt.ok((select string_agg(c, ',') from pg_roles r, unnest(r.rolconfig) c where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%') like '%public%', 'existing exposed schemas were kept');
    perform tt.ok((select string_agg(c, ',') from pg_roles r, unnest(r.rolconfig) c where r.rolname = 'authenticator' and c like 'pgrst.db_schemas=%') not like '%turnin_private%', 'turnin_private is not exposed');
  end if;
  if to_regclass('cron.job') is not null then
    perform tt.eq(tt.sus('select schedule from cron.job where jobname = ''turnin-tick'''), '* * * * *', 'pg_cron job turnin-tick runs every minute');
  end if;
  perform tt.eq(tt.sus('select public::text from storage.buckets where id = ''turnin-submissions'''), 'false', 'submissions bucket is private');
  perform tt.eq(tt.sus('select public::text from storage.buckets where id = ''turnin-materials'''), 'false', 'materials bucket is private');
  perform tt.ok(tt.sus('select file_size_limit::text from storage.buckets where id = ''turnin-submissions''')::bigint > 0, 'bucket size limit set');
  perform tt.ok(tt.sus('select array_length(allowed_mime_types, 1)::text from storage.buckets where id = ''turnin-materials''')::int > 3, 'bucket mime allow-list set');
end $$;
do $$
declare ca uuid := tt.id('courseA'); f uuid; cd uuid; slot jsonb; slot2 jsonb; att uuid; att2 uuid; d uuid; post uuid; cnt bigint; g uuid; ga jsonb; ga2 uuid; m jsonb; evil uuid;
begin
  -- ================= upload slots =================
  f := tt.mk_assignment('file', '7 days', '{"settings":{"allowed_ext":["pdf","png"],"max_files":2,"max_mb":1}}');
  cd := tt.mk_assignment('code', '7 days');
  perform tt.as_user(tt.id('s1'));
  slot := turnin.create_upload_slot('submission', f, 'My Report.pdf', 'application/pdf', 1000);
  att := (slot ->> 'attachment_id')::uuid;
  perform tt.eq(slot ->> 'bucket', 'turnin-submissions', 'submission bucket');
  perform tt.eq(slot ->> 'path', tt.id('s1')::text || '/' || att::text || '/My Report.pdf', 'path = {uid}/{attachment_id}/{filename}');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'x.exe', 'application/octet-stream', 10)$q$, f), 'file_type_not_allowed', 'executables always refused');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'x.zip', 'application/zip', 10)$q$, f), 'file_type_not_allowed', 'extension outside the assignment allow-list refused');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'noext', 'application/pdf', 10)$q$, f), 'file_type_not_allowed', 'files without an extension refused');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'big.pdf', 'application/pdf', 2097152)$q$, f), 'file_too_large', 'assignment max_mb enforced');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'zero.pdf', 'application/pdf', 0)$q$, f), 'invalid_input', 'empty file refused');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'x.pdf', 'not a mime', 10)$q$, f), 'invalid_input', 'bad mime refused');
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'x.pdf', 'application/pdf', 10)$q$, cd), 'attachments_not_allowed', 'code assignments take code, not attachments');
  slot2 := turnin.create_upload_slot('submission', f, '../../etc/evil.pdf', 'application/pdf', 10);
  evil := (slot2 ->> 'attachment_id')::uuid;
  perform tt.eq(slot2 ->> 'path', tt.id('s1')::text || '/' || evil::text || '/evil.pdf', 'path traversal is stripped from file names');
  perform turnin.create_upload_slot('submission', f, 'a.pdf', 'application/pdf', 10);
  perform turnin.create_upload_slot('submission', f, 'b.pdf', 'application/pdf', 10);
  perform turnin.create_upload_slot('submission', f, 'c.pdf', 'application/pdf', 10);
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'third.pdf', 'application/pdf', 10)$q$, f), 'too_many_files', 'file count limit (max_files + slack for replacements)');
  perform tt.as_user(tt.id('s4'));
  perform tt.throws(format($q$select turnin.create_upload_slot('submission', %L, 'x.pdf', 'application/pdf', 10)$q$, f), 'not_member', 'outsiders cannot get slots');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.create_upload_slot('assignment', %L, 'x.pdf', 'application/pdf', 10)$q$, ca), 'forbidden', 'students cannot upload course materials');
  perform tt.throws(format($q$select turnin.create_upload_slot('group', %L, 'x.pdf', 'application/pdf', 10)$q$, gen_random_uuid()), 'not_member', 'group uploads need membership');
  perform tt.throws(format($q$select turnin.create_upload_slot('nonsense', %L, 'x.pdf', 'application/pdf', 10)$q$, ca), 'invalid_input', 'unknown scope refused');

  -- ================= storage policies =================
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$insert into storage.objects (bucket_id, name, owner) values ('turnin-submissions', %L, %L)$q$, tt.id('s1')::text || '/' || gen_random_uuid()::text || '/rogue.pdf', tt.id('s1')), 'row-level security', 'cannot upload outside a pending slot');
  perform tt.throws(format($q$insert into storage.objects (bucket_id, name, owner) values ('turnin-submissions', %L, %L)$q$, tt.id('s2')::text || '/x/rogue.pdf', tt.id('s1')), 'row-level security', 'cannot upload into someone else''s folder');
  perform tt.throws(format($q$insert into storage.objects (bucket_id, name, owner) values ('turnin-materials', %L, %L)$q$, slot ->> 'path', tt.id('s1')), 'row-level security', 'slot is bound to its bucket');
  perform tt.throws(format($q$insert into storage.objects (bucket_id, name, owner) values ('somebucket', %L, %L)$q$, slot ->> 'path', tt.id('s1')), 'row-level security', 'other buckets are not covered by turnin policies');
  execute format('insert into storage.objects (bucket_id, name, owner) values (''turnin-submissions'', %L, %L)', slot ->> 'path', tt.id('s1'));
  perform tt.ok(true, 'upload into the pending slot succeeds');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from storage.objects where bucket_id like ''turnin-%'''), 0::bigint, 'other students cannot read the object');
  perform tt.as_user(tt.id('s1'));
  update storage.objects set name = name || 'x' where bucket_id = 'turnin-submissions';
  delete from storage.objects where bucket_id = 'turnin-submissions';
  perform tt.eq(tt.n('select * from storage.objects where bucket_id = ''turnin-submissions'' and name = ' || quote_literal(slot ->> 'path')), 1::bigint, 'clients cannot update or delete objects');

  -- ================= finalize + link + read authorisation =================
  perform tt.throws(format($q$select turnin.save_draft(%L, null, null, null, array[%L]::uuid[])$q$, f, att), 'attachment_not_ready', 'pending attachments cannot be linked');
  perform tt.su();
  perform tt.throws(format($q$select turnin_private.finalize_attachment(%L, true)$q$, evil), 'object_missing', 'finalize needs the uploaded object');
  perform turnin_private.finalize_attachment(att, true, null, 1000, repeat('a', 64));
  perform turnin_private.finalize_attachment(evil, false, 'magic bytes mismatch');
  perform tt.eq(tt.sus(format('select status from turnin.attachments where id = %L', att)), 'ready', 'finalize marks ready');
  perform tt.eq(tt.sus('select reject_reason from turnin.attachments where name = ''evil.pdf'''), 'magic bytes mismatch', 'rejection reason stored');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), true, 'owner can read their attachment');
  perform tt.throws(format($q$select turnin.save_draft(%L, null, null, null, array[%L]::uuid[])$q$, f, evil), 'attachment_not_ready', 'rejected attachments cannot be linked');
  perform tt.as_user(tt.id('s2'));
  perform tt.throws(format($q$select turnin.save_draft(%L, null, null, null, array[%L]::uuid[])$q$, f, att), 'attachment_invalid', 'cannot attach someone else''s file');
  perform tt.as_user(tt.id('s1'));
  perform turnin.save_draft(f, null, null, null, array[att]);
  perform tt.eq(jsonb_array_length((select attachments from turnin.v_my_submissions where assignment_id = f)), 1, 'attachment listed on the submission');
  perform tt.eq((select attachments -> 0 ->> 'name' from turnin.v_my_submissions where assignment_id = f), 'My Report.pdf', 'attachment metadata exposed');
  perform tt.eq(tt.sus(format('select status from turnin.attachments where id = %L', evil)), 'rejected', 'rejected stays rejected');
  perform turnin.submit(f);
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), false, 'classmates cannot read submission files');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), true, 'course professor can read submission files');
  perform tt.eq(tt.n('select * from storage.objects where bucket_id = ''turnin-submissions'''), 1::bigint, 'storage SELECT policy delegates to can_read_attachment (professor)');
  perform tt.as_user(tt.id('ta'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), true, 'TA can read submission files');
  perform tt.as_user(tt.id('prof2'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), false, 'other course professor cannot');
  perform tt.eq(tt.n('select * from storage.objects where bucket_id like ''turnin-%'''), 0::bigint, 'and sees no objects');
  perform tt.as_anon();
  perform tt.eq(tt.n('select * from storage.objects where bucket_id like ''turnin-%'''), 0::bigint, 'anon sees no turnin objects (RLS)');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws(format($q$select turnin.save_draft(%L, 'edit')$q$, f), 'already_submitted', 'submitted attachments are frozen with the submission');

  -- course materials
  perform tt.as_user(tt.id('prof1'));
  slot := turnin.create_upload_slot('assignment', ca, 'handout.pdf', 'application/pdf', 5000);
  att2 := (slot ->> 'attachment_id')::uuid;
  perform tt.eq(slot ->> 'bucket', 'turnin-materials', 'materials bucket for course files');
  execute format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', slot ->> 'bucket', slot ->> 'path', tt.id('prof1'));
  perform tt.sux(format('select turnin_private.finalize_attachment(%L, true, null, 5000, null)', att2));
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', slot ->> 'path'), false, 'unlinked material is private to its uploader');
  perform tt.as_user(tt.id('prof1'));
  perform turnin.update_assignment(f, jsonb_build_object('attachment_ids', jsonb_build_array(att2)));
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', slot ->> 'path'), true, 'linked material readable by course members');
  perform tt.eq(jsonb_array_length((select attachments from turnin.v_assignments where id = f)), 1, 'material listed on the assignment');
  perform tt.as_user(tt.id('s4'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', slot ->> 'path'), false, 'material of another course is private');
  perform tt.as_user(tt.id('prof1'));
  slot := turnin.create_upload_slot('post', ca, 'notes.txt', 'text/plain', 100);
  execute format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', slot ->> 'bucket', slot ->> 'path', tt.id('prof1'));
  perform tt.sux(format('select turnin_private.finalize_attachment(%L, true, null, 100, null)', slot ->> 'attachment_id'));
  post := null;
  perform turnin.create_post(ca, 'note', 'Week 1 notes', 'see attached', null, null, null, null, array[(slot ->> 'attachment_id')::uuid], true);
  perform tt.as_user(tt.id('s3'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', slot ->> 'path'), true, 'post attachment readable by members');
  perform tt.eq(jsonb_array_length((select attachments from turnin.v_posts where title = 'Week 1 notes')), 1, 'post lists its attachment');
  perform tt.eq((select kind from turnin.v_posts where title = 'Week 1 notes'), 'note', 'note post');
  perform tt.as_user(tt.id('s4'));
  perform tt.eq(tt.n('select * from turnin.v_posts'), 0::bigint, 'posts of other courses are invisible');
  perform tt.as_user(tt.id('s3'));
  perform tt.throws(format($q$select turnin.create_post(%L, 'announcement', 'hi', 'x')$q$, ca), 'forbidden', 'students cannot post to the stream');

  -- doubt attachments follow doubt visibility
  perform tt.as_user(tt.id('s1'));
  slot := turnin.create_upload_slot('doubt', ca, 'screenshot.png', 'image/png', 300);
  execute format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', slot ->> 'bucket', slot ->> 'path', tt.id('s1'));
  perform tt.sux(format('select turnin_private.finalize_attachment(%L, true, null, 300, null)', slot ->> 'attachment_id'));
  d := turnin.ask_doubt(ca, null, null, 'private with image', 'see screenshot', 'private', false, array[(slot ->> 'attachment_id')::uuid]);
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), false, 'private doubt attachments hidden from peers');
  perform tt.as_user(tt.id('prof1'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), true, 'staff read doubt attachments');
  perform tt.as_user(tt.id('s1'));
  perform turnin.set_doubt_status(d, 'open');
  perform tt.sux(format('update turnin.doubts set visibility = ''public'' where id = %L', d));
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(turnin.can_read_attachment('turnin-submissions', slot ->> 'path'), true, 'public doubt attachments visible to the course');

  -- group attachments
  perform tt.as_user(tt.id('s1'));
  g := turnin.create_group('Files Club', null, '', '', 'public');
  ga := turnin.create_upload_slot('group', g, 'pic.png', 'image/png', 100);
  execute format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)', ga ->> 'bucket', ga ->> 'path', tt.id('s1'));
  perform tt.sux(format('select turnin_private.finalize_attachment(%L, true, null, 100, null)', ga ->> 'attachment_id'));
  perform turnin.create_group_post(g, 'with pic', 'look', array[(ga ->> 'attachment_id')::uuid]);
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', ga ->> 'path'), true, 'public group files readable inside the institution');
  perform tt.as_user(tt.id('s4'));
  perform tt.eq(turnin.can_read_attachment('turnin-materials', ga ->> 'path'), false, 'but not across institutions');

  -- expiry of unused slots
  perform tt.as_user(tt.id('s2'));
  slot := turnin.create_upload_slot('doubt', ca, 'unused.png', 'image/png', 10);
  perform tt.sux(format('update turnin.attachments set created_at = now() - interval ''2 days'' where id = %L', slot ->> 'attachment_id'));
  perform tt.eq(tt.sus('select (turnin_private.tick() -> ''errors'')::text'), '[]', 'tick runs without errors');
  perform tt.eq(tt.sus(format('select reject_reason from turnin.attachments where id = %L', slot ->> 'attachment_id')), 'expired', 'tick expires unused upload slots');
end $$;

do $$
declare ca uuid := tt.id('courseA'); a uuid; s1 uuid; r jsonb; m jsonb; n bigint; rid uuid;
begin
  -- ================= notifications, push, tick =================
  a := tt.mk_assignment('written', '20 hours');
  perform tt.as_user(tt.id('s1')); perform turnin.save_draft(a, 'done'); perform turnin.submit(a);
  perform tt.eq((tt.sus('select (turnin_private.tick() ->> ''reminders_24h'')'))::int, 2, '24h reminder for students who have not submitted (not the one who did)');
  perform tt.eq((tt.sus('select (turnin_private.tick() ->> ''reminders_24h'')'))::int, 0, 'reminders are idempotent');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''deadline_reminder'''), 1::bigint, 'student received the reminder');
  perform tt.as_user(tt.id('s1'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''deadline_reminder'''), 0::bigint, 'submitter received none');
  perform tt.sux(format('update turnin.assignments set due_at = now() + interval ''90 minutes'' where id = %L', a));
  perform tt.eq((tt.sus('select (turnin_private.tick() ->> ''reminders_2h'')'))::int, 2, '2h reminder sent separately');
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.n('select * from turnin.v_notifications where kind = ''deadline_reminder'''), 2::bigint, 'two reminders in total');
  perform turnin.mark_notifications_read(array[(select id from turnin.v_notifications limit 1)]);
  perform tt.eq(tt.n('select * from turnin.v_notifications where read_at is not null'), 1::bigint, 'mark one read');
  perform turnin.mark_notifications_read();
  perform tt.eq(tt.n('select * from turnin.v_notifications where read_at is null'), 0::bigint, 'mark all read');
  perform tt.as_user(tt.id('s3'));
  perform turnin.mark_notifications_read(array(select id from turnin.notifications where user_id = tt.id('s2')));
  perform tt.as_user(tt.id('s2'));
  perform tt.eq(tt.sus(format('select count(*) from turnin.notifications where user_id = %L and read_at is null', tt.id('s2')))::int, 0, 'marking another user''s ids has no effect either way');

  -- push claim
  perform tt.as_user(tt.id('s2'));
  perform turnin.register_push_token('ExponentPushToken[s2s2s2s2s2]', 'android');
  perform tt.su();
  perform tt.ok((select count(*) from turnin_private.claim_pushes(500)) >= 1, 'claim_pushes returns notifications of users that have tokens');
  perform tt.eq((select count(*) from turnin_private.claim_pushes(500)), 0::bigint, 'claimed notifications are not handed out twice');
  perform tt.eq(tt.sus('select count(*) from turnin.notifications where push_claimed_at is null'), '0', 'every notification claimed');
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''push_invoked'')'), null, 'tick does not call turnin-push when nothing is waiting');
  perform tt.sux(format('select turnin_private.notify(%L, ''post'', ''x'', ''y'', ''{}''::jsonb)', tt.id('s2')));
  perform tt.eq(tt.sus('select (turnin_private.tick() ->> ''push_invoked'')'), 'false', 'tick reports false while functions_url / cron_secret are not configured');
  -- configured: invoke through pg_net (request is queued in this transaction and rolled back)
  perform tt.sux('update turnin.app_config set value = ''"http://127.0.0.1:9/functions/v1"'' where key = ''functions_url''');
  perform tt.sux('insert into turnin_private.secrets (key, value) values (''cron_secret'', ''test-secret'')');
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null then
    perform tt.eq(tt.sus('select turnin_private.invoke_function(''turnin-push'', ''{}''::jsonb)::text'), 'true', 'invoke_function posts with the cron secret when configured');
  end if;
  perform tt.eq(tt.sus('select turnin_private.secret(''cron_secret'')'), 'test-secret', 'secrets are read from turnin_private.secrets');
  perform tt.as_user(tt.id('s1'));
  perform tt.throws('select * from turnin_private.secrets', 'permission denied', 'secrets are unreadable by clients');
  perform tt.throws('select * from turnin.app_config', 'permission denied', 'app_config is unreadable by clients');

  -- roster privacy housekeeping
  perform tt.as_user(tt.id('prof1'));
  rid := (select id from turnin.v_roster where roll_no = 'A003');
  perform turnin.roster_remove(ca, rid);
  perform tt.eq(tt.sus(format('select email from turnin.course_roster where id = %L', rid)), 's3@tt.test', 'removed row keeps contact data during the retention period');
  perform tt.sux(format('update turnin.course_roster set removed_at = now() - interval ''40 days'' where id = %L', rid));
  perform tt.sus('select turnin_private.tick()::text');
  perform tt.eq(tt.sus(format('select coalesce(email, ''-'') || coalesce(phone, ''-'') || full_name from turnin.course_roster where id = %L', rid)), '--(removed)', 'contact data of removed roster rows is erased after retention');
  perform tt.eq(tt.sus(format('select roll_no from turnin.course_roster where id = %L', rid)), 'A003', 'roll number is kept for records');

  -- ================= attacker attempts =================
  perform tt.as_user(tt.id('s1'));
  perform tt.throws('insert into turnin.profiles (id, role, full_name) values (gen_random_uuid(), ''admin'', ''x'')', 'permission denied', 'cannot insert profiles directly');
  perform tt.throws(format($q$update turnin.profiles set role = 'admin' where id = %L$q$, tt.id('s1')), 'permission denied', 'cannot promote myself by updating profiles');
  perform tt.throws(format($q$update turnin.course_members set role = 'professor' where user_id = %L$q$, tt.id('s1')), 'permission denied', 'cannot edit memberships');
  perform tt.throws('delete from turnin.audit_log', 'permission denied', 'cannot touch the audit log');
  perform tt.throws('select * from turnin.audit_log', 'permission denied', 'cannot read the audit log');
  perform tt.throws('select * from turnin.profiles', 'permission denied', 'cannot read the profiles table (use v_me / views)');
  perform tt.throws('select * from auth.users', 'permission denied', 'cannot read auth.users');
  perform tt.throws('select * from turnin.institutions', 'permission denied', 'cannot read institutions table');
  perform tt.throws('select * from turnin.faculty_allowlist', 'permission denied', 'cannot read the faculty allow-list');
  perform tt.throws('select * from turnin.push_tokens', 'permission denied', 'cannot read push tokens');
  perform tt.throws('select * from turnin.attachments', 'permission denied', 'cannot read attachments table');
  perform tt.throws('select * from turnin.code_runs', 'permission denied', 'cannot read code_runs table (stdin of hidden tests)');
  perform tt.throws('select * from turnin.regrade_requests', 'permission denied', 'cannot read regrade table');
  perform tt.throws('select * from turnin.reports', 'permission denied', 'cannot read reports table');
  perform tt.throws(format($q$select turnin.admin_decide_faculty(%L, true)$q$, tt.id('prof1')), 'forbidden', 'non-admin cannot approve');
  perform tt.throws(format($q$select turnin_private.notify(%L, 'x', 'forged', 'y')$q$, tt.id('s2')), 'permission denied', 'cannot forge notifications');
  perform tt.eq(tt.n('select * from turnin.v_admin_overview'), 0::bigint, 'admin overview empty for non-admins');
  perform tt.as_user(tt.id('owner'));
  perform tt.eq((select users from turnin.v_admin_overview), (select count(*)::int from turnin.v_me) + 8 - 1 + 0, 'admin overview counts users');
  perform tt.as_anon();
  perform tt.throws('select * from turnin.v_me', 'permission denied', 'anon cannot read v_me');
  perform tt.throws('select turnin.complete_onboarding(''student'', ''x'')', 'permission denied', 'anon cannot onboard');
  perform tt.throws('select turnin.join_course(''ABCDEFGH'')', 'permission denied', 'anon cannot join');
  perform tt.throws('select * from turnin.notifications', 'permission denied', 'anon cannot read notifications');
  perform tt.throws('select turnin.claim_roster()', 'permission denied', 'anon cannot claim roster');
  perform tt.throws('select turnin.can_read_attachment(''turnin-submissions'', ''x'')', 'permission denied', 'anon cannot probe attachments');
  -- an authenticated user without a profile can do nothing useful
  perform tt.as_user(tt.mkuser('ghost@tt.test'));
  perform tt.eq(tt.n('select * from turnin.v_me'), 0::bigint, 'no profile -> empty v_me');
  perform tt.throws(format($q$select turnin.save_draft(%L, 'x')$q$, a), 'not_member', 'no profile -> no access');
  perform tt.throws('select turnin.create_group(''Ghost Club'')', 'profile_required', 'no profile -> cannot create groups');
  perform tt.eq(jsonb_array_length(turnin.claim_roster() -> 'joined_course_ids'), 0, 'claim_roster for a user without profile is empty');
end $$;
rollback;
