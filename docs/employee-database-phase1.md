# Phase 1: employee records and assignments

## Review (15 October 2026)

The supplied schema and existing app use `auth.users` for login identity and
`public.admin_users` for staff authorization. The configured Supabase REST API
returned table-not-found for `public.users_table`, `employee`, `employees`,
`assignment`, `assignments`, and `service_request_assignments`. Do not create a
second users table or add employees to `admin_users`: neither Admin nor Security
access is appropriate for maintenance personnel.

There are 18 public service requests. Categories include Plumbing, Electrical,
Landscaping, Painting, Carpentry, General Maintenance, and maintenance, with case
variants. Specializations are seeded from existing request values, deduplicated
case-insensitively. Custom specializations can be inserted by administrators.
No authoritative category catalog exists in this repository; unused categories
in the mobile app will need adding when its catalog becomes available.

The web API also queries `nv_admin.service_requests`, but Supabase does not expose
that schema through REST. Its existence cannot be confirmed through that API.
The migration checks the database catalog and adds a real foreign key when the
table exists; otherwise it prohibits assignments to that source. It does not
create or expose that schema.

## Delivery and application

Migration: `supabase/migrations/20261015_employee_assignments.sql`.

**Not applied to the hosted project.** This checkout has REST credentials, but
no database connection string or linked Supabase CLI project. REST credentials
cannot execute schema DDL. Run this migration in the project's Supabase SQL
Editor, or deploy it through your normal migration tooling. It requires the
existing `admin_users`, `service_requests` (including `archived_at`), `audit_logs`,
and Supabase Auth tables. PostgreSQL 15+ is required for the security-invoker view.
The file is a single transaction and is intended to run once.

No real personnel were created: names, work contacts, schedules, and Auth user
IDs have not been supplied. No existing Auth accounts were modified.

## Record creation

1. Create/invite each in-house employee through Supabase Auth or select their
   existing verified Auth account. Never insert directly into `auth.users`.
2. Insert into `public.employees` with `auth_user_id`, `full_name`, `work_phone`,
   and `work_email`. The database generates the ID and employee number. Each Auth
   account can link to only one employee. In-house employees require this link;
   external contractors may omit it. Auth deletion is restricted while linked.
3. Insert their specialization IDs into `employee_specialization_links`.
4. Insert one `employee_working_hours` row per working day, using ISO weekdays
   1–7 (Monday–Sunday), in Asia/Manila time. This phase supports one same-day
   interval per weekday. Split shifts and overnight schedules are not supported.
5. Insert leave/unavailable timestamps in `employee_unavailable_periods`.
   Store private administrative notes only in `employee_admin_notes`.

Authenticated active Admins can create/update these records through Supabase;
server code must use the existing `requireStaff()` guard before using the service
client, which bypasses RLS. Employment status supports Active, Inactive, On Leave.
Deactivate records instead of deleting them so historical links remain valid.

`employee_availability` computes availability from employment status, leave,
optional restrictive override, current working hours, and assignments. Missing
working hours means Off Duty. Active assignment count includes every open
assignment; only assignments happening now (or without a schedule) make the
employee Busy. Use null to clear the manual override.

## Assignments

Use the RPC `assign_service_request(p_request_id, p_employee_id, p_source,
p_reason, p_scheduled_start, p_scheduled_end)`:

- `p_source` is `public` (default) or `nv_admin`.
- Pass a null employee ID to unassign. Reassignment closes the previous row and
  inserts a new one atomically. Closed rows remain the assignment history.
- An unchanged employee and schedule is a no-op. Schedule changes create a new
  history row. One current primary assignee is enforced per request.
- Scheduled intervals must include both timestamps. Confirmed overlaps with
  assignments or leave are rejected. Employee row locks serialize concurrent
  assignments to the same person; request locks serialize reassignment.
- Inactive/on-leave personnel and closed/archived requests are rejected.
  Off-duty/manual-unavailable warnings and specialization mismatch warnings
  belong to the later assignment UI. Unscheduled work has no provable time
  conflict, so multiple unscheduled requests are permitted.
- Completing/cancelling a request closes its active assignment automatically.
  Reopening a request does not restore its old assignment.
- Changes are recorded in the existing audit log. Service-role RPC callers must
  use `createSupabaseAdminClient(actor)` from `requireStaff()`: the RPC rechecks
  that the supplied actor is an active Admin. Browser actor headers are ignored.

## Access rules

Anonymous users receive no personnel access. Active employees may read their
own profile, availability, schedules, leave, assignment history, specialization
catalog, and currently assigned request details. They cannot change records or
assignments. Security staff and residents receive no new personnel access.
Private notes are Admin-only. Assignment table writes are RPC-only, including
for the service role. Existing service-request policies and restrictive archive
policies remain in force; this migration adds assigned-employee SELECT access.
Review any existing broad request policies separately before opening an employee
client, because permissive PostgreSQL policies combine with OR.

Resident-facing personnel projection, notifications, employee UI, and employee
login screens are later phases. Full personnel rows are not exposed to residents.

## Validation

`scripts/test-employee-database.cjs` runs the actual SQL in isolated PGlite
PostgreSQL instances with and without `nv_admin`. It tests Auth linkage,
case-insensitive category seeding, validation, assignment replacement and no-op,
history preservation, conflict rejection, closure, audit behavior, and RLS for
Admin, employee, resident, Security, anonymous, and service-role callers.

Install `@electric-sql/pglite` in a temporary directory, set `PGLITE_MODULE` to
its module path, then run `node scripts/test-employee-database.cjs`. No hosted
database or repository dependencies are modified. These tests use minimal
representative tables and cannot verify the hosted project's existing policies
or concurrent transactions. Run staging integration checks after deployment.
