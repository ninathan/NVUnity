# Facility booking retention

The initial duration is **three calendar years**, matching incident reports because no separate booking duration was specified. Admin Settings → Data Retention lets an active Admin change it independently to 1–10 years. Saving the duration recalculates dates for unarchived bookings; existing archives remain stored.

## What starts the clock

- A Confirmed booking uses its scheduled end date and time in **Asia/Manila**. It cannot archive before its scheduled end. Pending bookings never expire automatically.
- A Cancelled booking uses the recorded cancellation transition time.
- An Admin must mark **Payment and refund review complete — no outstanding issues** in booking details. The later of this review and the end/cancellation date starts the retention period. This is a retention review, not a payment or refund transaction. Verify any outstanding balances, refunds, or disputes before marking it complete.
- A retention hold blocks automatic archiving without changing the original review date.
- Changes to booking status, dates/times, facility, total, payment amount/status/method, or payment proof clear financial review and any archive flag. The booking requires review again. Generated payment status is handled through its payment inputs instead of reading its unavailable value in a BEFORE trigger.
- Missing or invalid booking end times and unknown historical cancellation dates are not guessed. Existing records remain unexpired until financial review is completed and reliable lifecycle dates are available. Historical cancellation timestamps can be entered by a database administrator only after verification.

Bookings, payment proofs, cancellation records, and notification/audit history stay stored. This feature archives records; it does not delete them. Existing public storage links and already sent emails are unaffected.

## Required installation in the main database

1. Run `supabase/migrations/20261004_booking_retention.sql` as `postgres` in Supabase SQL Editor. It installs the fields, three-year policy, lifecycle triggers, preview, admin-only review functions, batch archiver, and archive read restrictions. The policy starts disabled.
2. Deploy the application changes. Facility Booking now has Current/Archived views. Booking details include archive dates, financial review, and retention hold controls. The updated API requires the migration.
3. Review `select * from public.preview_booking_retention();`. No existing record is automatically treated as settled. Admins can review confirmed bookings and cancellations using the new control.
4. Run `supabase/booking_retention_schedule.sql` to enable the policy and schedule daily archiving at **02:30 Asia/Manila**. It installs `pg_cron` if needed. Up to 500 records are processed per run; backlog continues the following day.

Pause with `update public.data_retention_policies set enabled = false where module = 'facility_reservations';`.

Successful run counts are recorded in `public.data_retention_runs` under `facility_reservations` and retained for one year. SQL errors roll back the batch; use Supabase Cron run history to inspect failures. The next scheduled run retries eligible records.

## Access and behavior

Archived bookings and their proof URLs require an active Admin through the application. Public lists exclude archives, public QR validation rejects them, and direct database reads require an existing permissive policy plus the new Admin archive restriction. Payment edits require reopening an archived booking first. Booking and payment workflows otherwise keep their existing behavior. Reopening through the Admin status control clears archiving and requires financial review again.

## Optional tests (not required in production)

- `node scripts/test-booking-retention.cjs`: archive access, list filters, detail and proof permissions, QR exclusion, policy input validation, and review permissions.
- `node scripts/test-visitor-payment.cjs`: existing payment and confirmation behavior.
- `supabase/tests/booking_retention.sql`: run after the migration in a test database; checks Philippine time conversion, leap dates, financial review, cancellation, holds, reopening, and unknown end dates. All fixture changes roll back.
- In staging, set a Confirmed test booking's end and financial-review timestamps more than three years in the past in separate updates (date changes clear review), then preview and invoke `select public.archive_expired_facility_reservations(500);` with the policy enabled. This processes all eligible bookings, not just the fixture. Check the archive view and payment proof, then test the same scenario on hold, with a missing review, with a future booking, and with cancelled/refund-pending records.

The local checks do not execute database migrations or enable the live schedule.
