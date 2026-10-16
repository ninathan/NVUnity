# Phase 3: service request assignment

Open **Service Requests → View details → Assigned Personnel**.

The Admin can assign an employee or contractor, edit the assignment schedule,
reassign with an optional reason, remove an assignment, and inspect history.
Suggestions match category names case-insensitively and default to Available
personnel, sorted by active workload. Select All availability for future work,
or include other specializations when necessary. Inactive/on-leave personnel
cannot receive assignments. Nonmatching specialization and unavailable personnel
show warnings. Confirmed assignment/leave conflicts are rejected by PostgreSQL.

The section shows work contacts, company, specializations, hours, availability,
assignment dates and schedules. Add New Contractor reuses the Phase 2 form and
saves the contractor before returning to personnel selection. Saving a contractor
does not itself assign them; the Admin must confirm the assignment.

## Setup

Apply Phase 1 and Phase 2 first, then:

`supabase/migrations/20261016_service_request_assignment_ui.sql`

The migration is not applied to hosted Supabase by this implementation. It adds
the checked assignment RPC and employee notification trigger. It requires the
existing notifications table from the supplied schema, including recipient_user_id,
user_id, source_type, source_id, status, category and is_read. The original
assignment RPC continues to enforce permissions, eligibility, history and audit.
The checked RPC locks the request and compares the current assignment ID with
the version the Admin saw, preventing stale reassignment overwrites.

## Notifications

**Resident notifications are deliberately deferred to the NVUnity mobile phase.**

For personnel with a linked Auth account, a new assignment creates an unread
record in the existing `public.notifications` table in the same transaction:

- recipient_user_id and user_id: assigned employee's Auth user ID
- category: `employee_assignment`
- source_type: `service_request_assignment`
- source_id: assignment row ID (links to the source request and personnel)
- status: `Assigned`; is_read: false; read_at uses the existing null default

No-op saves do not insert another assignment or notification. Schedule changes
produce a new assignment/history row and notification. If notification insertion
fails, the entire assignment transaction rolls back. No email or push is sent;
display/delivery uses the employee client's existing notification inbox support.
This Admin phase does not implement an employee inbox screen.

Contractors without an Auth account have no inbox recipient. Their assignment
still succeeds, and the UI prompts the Admin to contact them using work details.
Removal and automatic request closure retain history without issuing a new
assignment notification. Existing notification read/unread handling is unchanged.

## Verification

- `node scripts/test-service-request-assignment.cjs`: validation, source selection,
  matching, authorization, removal, stale-update and missing-migration responses.
- `node scripts/test-employee-database.cjs` with PGLITE_MODULE configured: actual
  migrations for public-only and dual-schema databases, notification recipients,
  no-op deduplication, rollback, conflicts, RLS, history and stale assignment checks.
- `npx tsc --noEmit` and `npm run build`.

The hosted Auth, notifications schema/policies, and browser workflow require
staging verification after migrations are applied. No live notifications were
sent during development. Database tests use isolated fixtures.
