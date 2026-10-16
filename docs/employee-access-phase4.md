# Phase 4: employee login and access control

Entry point: `/EmployeePage/Login` (also linked from the Admin/Security login).
Use the Auth login created or linked through Employee Accounts; a work-contact
email edited later does not change the Auth login email. There is no public
employee signup. Contractors can sign in only when they have an explicitly
linked Auth account.

## Deployment

Apply Phases 1–3, then `supabase/migrations/20261017_employee_access.sql`.
No migration was applied to hosted Supabase during implementation.

The migration adds a safe profile RPC, an ownership-scoped request RPC, and
restrictive service-request RLS policies. It updates the shared employee identity
helper to exclude any account with Admin/Security membership. Profiles must have
employment_status = Active; Inactive and On Leave cannot use the employee portal.
This also removes their existing self-read grants through the helper.

## Enforcement

- Supabase Auth verifies the session. Employee identity comes only from
  `employees.auth_user_id = auth.uid()`, never a URL, body field or user metadata.
- Employee proxy, protected server layout, server pages and API handlers all check
  access. The employee navigation contains My requests, My profile and Sign out.
- `/api/employee/profile` returns only the caller's safe profile projection.
- `/api/employee/requests` and detail URLs use the caller's authenticated Supabase
  client. They do not use service-role credentials. PostgreSQL rechecks the
  active employee and current assignment for every read.
- Request detail URLs include source and ID. Unknown, wrong-source, reassigned,
  archived or unassigned requests return no details (404 in the API/page).
- The restrictive RLS boundary prevents legacy permissive SELECT policies from
  exposing other requests to employee accounts. Employees cannot insert, update
  or delete service requests directly. Nonemployee policies remain unchanged.
- Admin/Security accounts cannot use the employee portal, including an account
  accidentally linked to both a personnel record and a staff role. Such dual
  accounts also have employee request restrictions through direct REST; separate
  staff and employee Auth identities should be used.
- Legacy `/api/service-requests` list/create and `/api/service-requests/[id]`
  read/update now require staff authentication before creating a service-role
  client. Reads/updates retain Admin/Security support; creation requires Admin.
  This closes the prior unauthenticated request-data paths. Mobile clients should
  continue using their existing Supabase policies, not these staff web endpoints.
- Existing Admin/Security route guards reject employee-only accounts.
- Protected responses are private/no-store. Open employee tabs recheck access
  every 30 seconds and on focus. Every subsequent API/page read checks immediately.
  Supabase session expiration applies; the separate staff idle-timeout mechanism
  is not extended to employee accounts in this phase.

The portal is read-only: request status updates, completion workflows and an
employee notification inbox UI are separate work. This phase does not add
resident notifications, which remain deferred to the mobile codebase.

## Verification

- `node scripts/test-employee-access.cjs`: authentication, unlinked/inactive profile
  rejection, setup failure, API ownership parameters, inaccessible legacy endpoints,
  employee route guards and rejection from staff routes.
- `node scripts/test-employee-database.cjs` with PGLITE_MODULE: both schema setups,
  safe profile mapping, wrong-employee and wrong-source request lookups, restrictive
  RLS against deliberately broad legacy policies, write denial, deactivation with
  an existing JWT, and dual-role/Admin/Security/unlinked/anonymous denial.
- Existing service-request retention authorization tests and production build.

Before release, apply the migrations in staging and sign in with two separate
employee accounts. Assign different requests; try swapping URL IDs and sources,
then deactivate/reassign while a tab remains open. Confirm the employee client
cannot access Admin/Security pages or staff request APIs. Browser/hosted Auth
verification was not performed because no test employee credentials were supplied.
