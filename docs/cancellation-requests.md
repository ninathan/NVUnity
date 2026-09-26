# Cancellation review

Bookings, Incident Reports and Service Requests each contain a cancellation queue.
The queue defaults to Pending and includes Approved/Rejected history, reasons,
submission time and review notes. It refreshes every 15 seconds and supports pagination.

Approval sets the corresponding public record to `Cancelled`. Rejection leaves
that record unchanged and requires a note. Completed/cancelled or missing records
cannot be approved. Decisions and original-record updates run in one transaction,
with row locks preventing two administrators from deciding the same request.
Both outcomes are recorded in the existing audit log.

## Database setup

The existing table is reused. The migration adds only the missing `review_note`
column, indexes, and the review function; `requested_at`, `reviewed_at`, and
`reviewed_by` already exist. Do not recreate the table.


Apply `supabase/migrations/20260925_cancellation_review.sql` before using the panel.
It depends on the existing mobile `public.cancellation_requests` table and the
`20260924_audit_logs.sql` migration. The cancellation table must have UUID `id` and
`target_id`, `requested_by`, `target_type`, `target_code`, `reason`, `status`, and
`requested_at`. Its status type/check must allow `Pending`, `Approved`, `Rejected`.
Target types from mobile are `booking`, `incident`, and `request`.

Existing duplicate Pending rows for the same requester/type/target will stop the
migration at the unique index; reconcile those explicitly before applying it again.
No existing requests are deleted by this migration. Existing mobile submission
policies are preserved; verify those policies enforce ownership in your deployment.

The API uses `requireStaff()` to enforce active Admin membership, and the database
review function is executable only by the server service role. Do not expose the
service role key to browsers. A schema or transaction failure leaves the original
record and cancellation decision unchanged.

## Verification

- Submit a cancellation in mobile for each of the three record types.
- Check it appears only in its corresponding website module.
- Approve: both records change, the module updates immediately, and an audit entry appears.
- Reject with a note: the target keeps its status and the note appears under Rejected.
- Try approving from two admin sessions: only the first decision succeeds.
- Complete a target before approval: approval is refused, but rejection remains available.
- Verify signed-out and non-Admin calls receive 401/403.

Cancellation does not automatically refund booking payments. The existing mobile
screen does not yet display review notes or rejection history.
