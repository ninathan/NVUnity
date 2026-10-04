# Service-request retention

Service requests are archived after a configurable number of calendar years (default: one) following completion or finalized cancellation, in both `public.service_requests` and `nv_admin.service_requests` (when present). Approval alone does not start retention. Active requests and holds are excluded. Reopening clears the closure, expiry, and archive dates; closing again starts a new retention period. Photos, cancellation records, and audit history remain stored. This is archiving, not permanent disposal.

## Installation

1. Apply `supabase/migrations/20261004_service_request_retention.sql` using the Supabase SQL editor or your migration process. It installs lifecycle triggers, restrictive archive read policies, a disabled policy, preview and batch functions, and count-only run history. Existing permissive RLS policies remain required. The migration does not archive any rows.
2. Deploy the application changes. If the optional `nv_admin` schema exists, ensure it is exposed to the Data API and the service role has access. The API now uses `.schema('nv_admin')` to address it correctly.
3. Open Admin → Service Requests. The retention panel shows eligible records and closed records missing dates. The current/archive switch controls the list. Request details contain the retention date and a hold checkbox.
4. Review `select * from public.preview_service_request_retention();`. Historical records deliberately receive no guessed closure date. A database administrator can set `closed_at` to an independently verified date; the trigger calculates expiry. Do not use creation dates or generic update timestamps.
5. Run `supabase/service_request_retention_schedule.sql` as the `postgres` role in the Supabase SQL editor. It installs `pg_cron` if needed, enables archiving, and schedules it daily at **02:00 Asia/Manila**. Each run handles up to 500 eligible records per table; backlog continues the next day. Increase the batch (maximum 5000) if necessary.

If an older script reports `schema "cron" does not exist`, enable `pg_cron` under Dashboard → Integrations → Cron and rerun the entire scheduling script, or use the updated script that installs the extension first. Do not manually create an empty `cron` schema. If extension installation is denied, enable it through the dashboard using a project administrator account. Verify installation with `select jobname, schedule, active from cron.job where jobname = 'archive-service-requests-daily';`.

Check `public.data_retention_runs` for successful run counts and Supabase Cron run history for failures. Database errors roll back the entire batch so the next scheduled run retries. Run history is kept for one year. Pause using `update public.data_retention_policies set enabled = false where module = 'service_requests';`.

## Access and scope

Archive listing, archived record retrieval, and retention holds require an active Admin through the server. Restrictive SELECT policies also hide archived rows from direct anonymous/mobile queries unless an existing policy permits an active Admin to read them. Existing mobile queries may need UI handling for records disappearing after archiving. Existing public photo URLs remain public; archiving does not make the storage bucket private.

The archive does not have a deletion deadline. Permanent disposal and other modules are outside this change.

## Duration settings

After the original migration, apply `supabase/migrations/20261004_service_request_retention_settings.sql`. This additional migration is required even if the original retention system is already installed. It makes the lifecycle and archive runner use the configured duration, and recalculates existing unarchived requests when the duration changes.

In Admin Settings, the Data Retention card replaces the commented-out Notifications card. Active admins can save a whole number from 1 to 10 years using **Save Retention Duration**. Default is one year. Shortening the duration can make requests eligible on the next scheduled run. Existing archives and unknown historic closure dates are preserved. Saving the duration does not enable or run archiving. The other settings controls retain their existing behavior.

The policy update and date recalculation commit together; a failure rolls both back. The service-request retention banner displays the saved duration. Run `supabase/tests/service_request_retention_settings.sql` in a test database to check configurable lifecycle dates and policy validation.

## Verification

- `node scripts/test-service-request-retention.cjs` tests route permissions and hold validation without a database.
- `npx tsc --noEmit --incremental false` checks application types.
- Run `supabase/tests/service_request_retention.sql` after the migration in a test database for rollback-only lifecycle tests (completion, cancellation, leap year, reopening, holds, legacy dates).
- Before enabling production, verify preview totals and a batch in staging, including both source tables, concurrent holds, archived read access, and mobile queries.

Cron setup follows the [Supabase Cron documentation](https://supabase.com/docs/guides/cron/quickstart).
