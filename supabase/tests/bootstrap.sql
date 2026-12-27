-- Test-only bootstrap. The supabase/postgres image used for tests ships an older auth.users; add the columns the real
-- project has (email_confirmed_at, phone, phone_confirmed_at). No-op on a real project.
alter table auth.users add column if not exists email_confirmed_at timestamptz;
alter table auth.users add column if not exists phone text;
alter table auth.users add column if not exists phone_confirmed_at timestamptz;
alter table auth.users add column if not exists created_at timestamptz default now();
-- storage.buckets in the image predates these columns (the real storage service adds them)
alter table storage.buckets add column if not exists public boolean default false;
alter table storage.buckets add column if not exists file_size_limit bigint;
alter table storage.buckets add column if not exists allowed_mime_types text[];
