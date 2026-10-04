# Incident report retention

Incident reports are archived **three calendar years** after resolution (`Completed` in this application, also accepting `Resolved`) or finalized cancellation. Received and In Progress incidents do not expire. Holds pause automatic archiving. Reopening clears closure, expiry, and archive dates; resolving again starts a fresh period.

Photos, resolution forms, saved PDFs, cancellation history, and audit logs remain stored. This is archiving, not deletion. Existing public storage URLs remain accessible; this change does not convert storage buckets to private.

## Required installation in the main database

1. Apply `supabase/migrations/20261004_incident_report_retention.sql` in the Supabase SQL editor as `postgres`. It installs the three-year policy, fields, triggers, restricted archive access, preview, configurable duration, and batch runner. It does not archive records or enable the schedule. Existing dates are not inferred from occurrence, creation, or update timestamps.
2. Deploy the application changes. Admin Incident Reports has Current/Archived views and a hold checkbox in report details. Settings → Data Retention has an independent incident duration (default 3 years, editable from 1–10). Changing it recalculates dates for unarchived records only, without enabling or running archiving.
3. Review `select * from public.preview_incident_report_retention();`. Historical completed/cancelled reports without closure dates require review. Set `closed_at` only from verified evidence; the trigger derives expiry automatically.
4. Run `supabase/incident_report_retention_schedule.sql`. It installs `pg_cron` if needed and schedules archiving at **02:15 Asia/Manila** daily, separately from service requests. Up to 500 incidents are processed per run; backlog continues next day.

To pause: `update public.data_retention_policies set enabled = false where module = 'incident_reports';`.

For successful run counts, query `public.data_retention_runs` where `module = 'incident_reports'`. Failures are recorded by Supabase Cron; a failed transaction rolls back and retries on the next run. Run counts contain no incident details and are retained for one year.

## Access

Active Admins can access archived incidents, resolution forms, and PDF downloads. Security staff continue to access current incidents only. Direct database reads of archived incident rows also require an active Admin and an existing permissive RLS policy; the new restrictive policy does not grant access itself. Mobile lists will stop showing archived incidents. Existing public attachment URLs and already emailed copies remain available outside the application.

## Optional tests (test database only)

- `node scripts/test-incident-retention.cjs`: API permissions, duration validation, holds, and current/archive filtering.
- `node scripts/test-incident-pdf.cjs`: resolution PDF behavior and archived PDF access.
- `supabase/tests/incident_report_retention.sql`: rollback-only lifecycle, three-year leap-date, reopening, holds, and missing-date checks. Not required in production.
- In staging, backdate a completed test incident's `closed_at` by three years and one day, preview, then call `select public.archive_expired_incident_reports(500);` with the incident policy enabled. The batch processes all eligible incidents, not just the test incident. Confirm current/archive views, holds, repeated runs, and Security denial for detail/form/PDF endpoints. Verify shortening/lengthening the duration updates eligible dates and leaves existing archives unchanged.

Production SQL is not applied by the local application build. Apply the migration before using the updated incident API.
