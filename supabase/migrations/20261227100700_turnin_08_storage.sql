-- Turnin 08: private buckets, attachment read authorisation, storage policies

create or replace function turnin.can_read_attachment(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare a turnin.attachments; v_uid uuid := auth.uid(); s turnin.submissions; asg turnin.assignments; d turnin.doubts; v_course uuid; v_group uuid;
begin
  if v_uid is null then return false; end if;
  select * into a from turnin.attachments where bucket = p_bucket and path = p_name;
  if not found or a.status = 'rejected' then return false; end if;
  if not exists (select 1 from turnin.profiles where id = v_uid and status = 'active') then return false; end if;
  if a.owner_id = v_uid then return true; end if;
  if a.status <> 'ready' or a.linked_id is null then return false; end if;
  if a.linked_type = 'submission' then
    select * into s from turnin.submissions where id = a.linked_id;
    if not found then return false; end if;
    select * into asg from turnin.assignments where id = s.assignment_id;
    return turnin_private.is_staff(asg.course_id, v_uid);
  elsif a.linked_type = 'assignment' then
    select * into asg from turnin.assignments where id = a.linked_id;
    if not found then return false; end if;
    return turnin_private.is_prof(asg.course_id, v_uid) or (turnin_private.is_member(asg.course_id, v_uid) and asg.status in ('published','closed'));
  elsif a.linked_type = 'post' then
    select course_id into v_course from turnin.course_posts where id = a.linked_id;
    return v_course is not null and turnin_private.is_member(v_course, v_uid);
  elsif a.linked_type = 'doubt' then
    select * into d from turnin.doubts where id = a.linked_id;
    return found and turnin_private.doubt_visible(d, v_uid);
  elsif a.linked_type = 'doubt_reply' then
    select dd.* into d from turnin.doubts dd join turnin.doubt_replies r on r.doubt_id = dd.id where r.id = a.linked_id;
    return found and turnin_private.doubt_visible(d, v_uid);
  elsif a.linked_type = 'group_post' then
    select group_id into v_group from turnin.group_posts where id = a.linked_id and not removed;
    return v_group is not null and turnin_private.can_read_group(v_group, v_uid);
  end if;
  return false;
end $$;

-- True only for the owner's own pending slot (used by the storage INSERT policy).
create or replace function turnin.can_upload_object(p_bucket text, p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from turnin.attachments a
     where a.bucket = p_bucket and a.path = p_name and a.owner_id = auth.uid() and a.status = 'pending'
       and split_part(p_name, '/', 1) = auth.uid()::text and split_part(p_name, '/', 2) = a.id::text)
$$;

-- Buckets (private; mime allow-lists are a first line, turnin-finalize checks magic bytes)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('turnin-submissions', 'turnin-submissions', false, 26214400,
   array['image/*','text/*','application/pdf','application/zip','application/x-zip-compressed','application/json','application/octet-stream',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation','application/x-ipynb+json']),
  ('turnin-materials', 'turnin-materials', false, 52428800,
   array['image/*','text/*','application/pdf','application/zip','application/x-zip-compressed','application/json','application/octet-stream',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation','application/x-ipynb+json'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Policies: clients may INSERT into their own pending slot and READ what can_read_attachment allows. No UPDATE / DELETE.
drop policy if exists turnin_objects_insert on storage.objects;
create policy turnin_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('turnin-submissions','turnin-materials') and turnin.can_upload_object(bucket_id, name));
drop policy if exists turnin_objects_select on storage.objects;
create policy turnin_objects_select on storage.objects for select to authenticated
  using (bucket_id in ('turnin-submissions','turnin-materials') and turnin.can_read_attachment(bucket_id, name));
