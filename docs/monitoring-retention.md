# Vehicle and sensor-event retention

Both modules archive records after **five calendar years by default**, preserving data for Admin access. No permanent deletion is performed.

## Vehicle monitoring

- Scope: `public.plate_logs`, starting at `detected_at`. The vehicle registration table is not modified by retention. Images remain stored and existing public image links stay public.
- Settings: the scrollable **Vehicle Monitoring** card contains its own duration control, default 5 years, editable from 1–10. Changing the duration updates unarchived expiry dates; existing archives remain archived.
- Admin monitoring has Current/Archived views, expiry dates, and retention holds. Holding a log pauses future archiving; it does not restore an existing archive.
- The existing recent-log fetch limit remains: latest 100 logs by default, up to 1000 when querying a detection-date range. Current/archive filtering happens before this limit.

Run these in Supabase SQL Editor as `postgres`, after the shared retention tables from the earlier modules exist:

1. `supabase/migrations/20261004_vehicle_retention.sql`
2. Review `select * from public.preview_vehicle_retention();`
3. `supabase/vehicle_retention_schedule.sql` to enable daily archiving at **02:45 Asia/Manila**.

## Facility Usage: Recent Sensor Events only

- Scope: `public.occupancy_events`, starting at `occurred_at`, with a default five-year period. Settings > Data Retention includes a Facility usage duration control, editable from 1?10 years. Saving recalculates unarchived event expiry dates; existing archives remain archived. Device records, facility state, signal strength, last seen, and trigger counters in `occupancy_devices` are not modified by retention.
- Recent Sensor Events shows **10 events per page**, fetched from the database, ordered by event timestamp and ID. Previous/Next controls and total counts apply separately to current and archived events. Counts represent all matching events, rather than just the former 20-row sample.
- Admins can switch to Archived events in that section. The Security page shares the current-event view; the archive endpoint requires an active Admin. Pagination applies only to the events; device status continues refreshing.
- If event retention is not installed yet, the API returns a separate event error and continues returning the live device data.
- Retention holds are supported in the database for events requiring preservation; only database/service-role administration can set them. The duration control shares the Data Retention settings card.

Run:

1. `supabase/migrations/20261004_sensor_event_retention.sql`
2. `supabase/migrations/20261004_sensor_event_retention_settings.sql`
3. Review `select * from public.preview_sensor_event_retention();`
4. `supabase/sensor_event_retention_schedule.sql` to enable daily archiving at **03:00 Asia/Manila**.

## Rollout behavior

Apply the migrations before deploying the updated list APIs. Both migrations calculate expiry for existing records using their actual detection/event timestamps, but do not archive rows or enable their schedules. Missing timestamps remain unexpired. Preview older records before activation. The schedule scripts install `pg_cron` when needed.

Each scheduled run handles up to 500 records and skips holds. For a large backlog, process additional batches or raise the batch parameter to at most 5000. Counts are stored in `public.data_retention_runs` for one year; failed batches roll back and are visible in Supabase Cron history. Existing permissive RLS policies remain necessary; the archive read restriction does not grant access itself.

Pause a module using `update public.data_retention_policies set enabled = false where module = 'plate_logs';` or `module = 'occupancy_events'`.

## Verification

- `node scripts/test-monitoring-retention.cjs`: permissions, holds, five-year settings input, current/archive filtering, event pagination, stable ordering, and live-device responses when events fail.
- `supabase/tests/monitoring_retention.sql`: optional rollback-only lifecycle/leap-year tests in a test database after both migrations. Do not run test fixtures as part of required production setup.
- In staging, preview and archive old test records, verify held and recent records are skipped, and check that device counters and vehicle registrations stay unchanged. Check Security denial for archived queries and traverse multiple event pages.

The local checks do not apply the SQL or run database tests against the live project.
