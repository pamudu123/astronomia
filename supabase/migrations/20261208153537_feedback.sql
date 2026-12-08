-- Feedback, complaints and problem reports sent from the site's Feedback page (docs/27).
--
-- The backend keeps the text here and passes each message on to the owner's Google Sheet,
-- which also emails the owner and keeps any attached pictures in Google Drive. Pictures are
-- never kept here. This table is the lasting copy: a message whose hand-over to the Sheet
-- failed still has its text here, with sent_at left empty.
--
-- This table matches backend/app/store/feedback.py.

create table sidera.feedback (
  id uuid primary key,
  kind text not null check (kind in ('idea', 'complaint', 'problem', 'payment', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  -- Only when the sender wants a reply.
  email text check (email is null or char_length(email) between 3 and 254),
  lang text not null check (lang in ('en', 'si')),
  -- The page it was sent about: a path on the site, never its query or hash.
  page text not null default '' check (char_length(page) <= 300),
  user_agent text not null default '' check (char_length(user_agent) <= 300),
  -- The sender's account when signed in. Deleting the account deletes its feedback.
  user_id uuid references sidera.users (id) on delete cascade,
  -- A keyed hash of the sender's network, never the address: for the hourly limit.
  network text check (char_length(network) <= 64),
  -- How many pictures went to the Sheet with it.
  images integer not null default 0 check (images between 0 and 3),
  created_at timestamptz not null,
  -- When the Google Sheet took it. Empty: not passed on (no Sheet set up, or it failed).
  sent_at timestamptz,
  -- For the owner, in the Supabase dashboard.
  status text not null default 'new' check (status in ('new', 'seen', 'done')),
  note text not null default ''
);
create index feedback_network on sidera.feedback (network, created_at) where network is not null;
create index feedback_created on sidera.feedback (created_at);
create index feedback_user on sidera.feedback (user_id) where user_id is not null;

alter table sidera.feedback enable row level security;

revoke all on sidera.feedback from public, anon, authenticated, service_role;

-- Feedback is kept for 12 months, then deleted by the daily job below.
create function sidera.delete_old_feedback(kept interval default interval '12 months')
returns integer
language sql
set search_path = ''
as $$
  with gone as (
    delete from sidera.feedback where created_at < now() - kept returning 1
  )
  select count(*)::integer from gone;
$$;

comment on function sidera.delete_old_feedback(interval) is
  'Deletes feedback older than 12 months. Run daily by pg_cron (job sidera-delete-old-feedback).';

revoke execute on function sidera.delete_old_feedback(interval)
  from public, anon, authenticated, service_role;

-- Every day at 21:00 UTC, 02:30 in Sri Lanka. Guarded like the other jobs, so the migrations
-- also run on a plain PostgreSQL without pg_cron (the backend's CI).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'sidera-delete-old-feedback', '0 21 * * *', 'select sidera.delete_old_feedback()'
    );
  end if;
end
$$;
