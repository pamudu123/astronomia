# Supabase

The database and sign in (docs/19). Staging is project `ihzvwnwkbcqldhrvsrle`, Singapore.

## Migrations

`migrations/` holds every change to the database, applied in name order. The backend never
makes tables on PostgreSQL: it checks at start up that its tables are there and stops with a
message naming the missing ones. Local runs and tests without `ASTRONOMIA_DATABASE_URL` use
SQLite, which makes its own tables.

- The app's tables are in the private schema `sidera`, which the Data API does not publish.
  Only the database owner (the backend) may use it. Row level security is on, with no policies.
- To change a table, add a new file named `<yyyymmddhhmmss>_<what>.sql`. Never edit a file that
  has been applied. Apply it to staging (Supabase MCP `apply_migration`, or `supabase db push`),
  run the security and performance advisors, and later apply it to production in the same order.
- The backend's PostgreSQL tests build their database from these files (`backend/tests/pg.py`),
  so CI checks every migration too.
- `20261121120030_temporary_guest_sessions.sql` kept the guest cookie working until sign in
  moved to Supabase Auth. `20261121130000_drop_guest_sessions.sql` (docs/19, step 2) drops it.
- `20261122021500_delete_idle_guests.sql` (docs/19, step 5) adds `sidera.delete_idle_guests()`
  and schedules it daily with pg_cron (job `sidera-delete-idle-guests`, 20:30 UTC). See the
  jobs below.
- `20261122090000_free_reports_expire.sql` (docs/18, step 2) gives each free saved report an
  `expires_at` (7 days after saving; none when paid), adds `sidera.delete_expired_reports()`
  and runs it every hour with pg_cron (job `sidera-expire-free-reports`).
- `20261123184715_payments.sql` (docs/23) adds `sidera.payments` and who took the money for an
  order. **Apply it before deploying the backend that reads it.** Applied to staging
  on 2026-11-24; production still needs it.
- `20261208152233_compare_readings.sql` (docs/18) lets `report_chapters` keep an AI comparison,
  and `20261208152244_report_chat.sql` (docs/21) gives `chat_turns` the order a paid report's
  question belongs to. **Apply both before deploying the backend that uses them.** Applied to
  staging on 2026-12-08; production still needs them.
- `20261208153537_feedback.sql` (docs/27) adds `sidera.feedback`, the text of messages sent from
  the Feedback page, and `sidera.delete_old_feedback()`, run daily by pg_cron (job
  `sidera-delete-old-feedback`) to delete feedback older than 12 months. **Apply it before
  deploying the backend that writes it.** Applied to staging on 2026-12-08; production still
  needs it.

## Scheduled jobs

Jobs run inside the database with pg_cron, so they work while the free backend sleeps and need
no key outside the database.

**On a new project (production), switch pg_cron on first:** Supabase dashboard → Database →
Extensions → pg_cron → on, with the default schema. Then apply the migrations. The migrations
only schedule the jobs when pg_cron is already on; they do not create the extension, because on
Supabase `create extension pg_cron` inside a migration runs Supabase's own set-up again, which
fails with "dependent privileges exist" (seen on staging, 2026-11-23). After the migrations, check
that every job below is listed.

| Job | When | Does |
|---|---|---|
| `sidera-delete-idle-guests` | Daily, 20:30 UTC (02:00 Sri Lanka) | Deletes anonymous users with nothing saved and unused for 7 days, from `auth.users` and `sidera.users` |
| `sidera-expire-free-reports` | Hourly, 7 minutes past (`7 * * * *`) | Deletes free saved reports 7 days after saving (docs/18, section 3). A guest left with nothing is then removed by the job above once idle 7 days |
| `sidera-delete-old-feedback` | Daily, 21:00 UTC (02:30 Sri Lanka) | Deletes feedback older than 12 months (docs/27). The copies in the Google Sheet and Drive are cleaned by the Sheet's own script |

- See them: `select jobname, schedule, active from cron.job;` and the last runs:
  `select * from cron.job_run_details order by start_time desc limit 20;`
- Run one now: `select sidera.delete_idle_guests();` or `select sidera.delete_expired_reports();`
  (each returns how many went).
- A new table that points at `sidera.users` needs `on delete cascade` (or `set null` for
  records that must stay), or the clean up fails for a guest with a row in it.
