# Phase 2: Admin Employee Management

Open **Employee Accounts** in the Admin sidebar (`/AdminPage/AdminEmployees`).
The route and API require an active Admin and the existing staff session checks.

## Database setup

Apply these migrations in order through your Supabase SQL Editor or deployment process:

1. `supabase/migrations/20261015_employee_assignments.sql` (Phase 1; skip if already applied).
2. `supabase/migrations/20261015_employee_management.sql` (atomic profile save RPC).

The hosted database has not been changed by this implementation. Until setup is
complete, the page reports an error instead of displaying mock employees.

The second migration adds `save_employee`, with an active-Admin check, audit
events, transaction rollback, and an `updated_at` check to reject stale edits.
It saves profile details, private notes, specializations, working hours, and leave
as one transaction. Leave that overlaps scheduled active assignments is rejected.

## Available workflows

- Add in-house employees using a new Auth login or an existing Auth user ID.
  New logins use the work email and an administrator-supplied initial password;
  no invitation email is sent. Deliver the password separately. Existing Auth
  accounts with Admin/Security membership cannot be linked through this form.
  Personnel are never inserted into `admin_users` or granted portal access.
- Register contractors without creating a login. Capture company details,
  work contacts, description, and multiple specializations.
- Edit records, schedules and leave. Add custom specializations inline; the
  initial catalog comes from Phase 1's existing request-category seed.
- View contact details, working hours, calculated availability, active assignment
  count, assignment history, and private administrative notes.
- Deactivate/reactivate personnel while preserving history. Deactivation blocks
  new assignments but does not automatically remove existing ones; the dialog
  displays the outstanding assignment count.
- Search name, generated employee number, email or company, and filter by type,
  employment status, availability, or specialization. The table is paginated.

Working hours and leave controls use **Asia/Manila**, including for administrators
whose browser uses a different timezone. Availability is recalculated on each
fetch; use Refresh to update the directory. One same-day shift per weekday is
supported. No schedule means Off Duty.

Editing a work email does not change the linked Auth login email. Auth identity
cannot be replaced through Edit. New Auth creation follows the project's Auth
policies; if its existing email-domain restriction is still installed, use an
allowed email or link a suitable existing account. The API displays Auth errors.

No assignment mutations or resident notifications are introduced in this phase.
Admin-schema assignment history shows its request ID when a public request join
is unavailable. Profile picture upload remains outside this phase.

## Validation

- `node scripts/test-employee-management.cjs` — input validation and API authorization,
  account creation/linking/cleanup, contractor behavior, deactivation, stale edits.
- `node scripts/test-employee-database.cjs` with `PGLITE_MODULE` set to a temporary
  PGlite installation — both migrations, RLS, assignments, transactional rollback,
  child record replacement, audit logging and stale-edit rejection in PostgreSQL.
- `npx tsc --noEmit` — TypeScript checks.

After applying migrations, verify the Add → View → Edit → Deactivate → Reactivate
workflow with an Admin account in staging. Hosted Auth behavior, browser layout,
and the project's existing RLS policies require integration verification there.
