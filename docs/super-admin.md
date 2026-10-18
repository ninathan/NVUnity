# Super Admin setup

Super Admin uses `/AdminPage/AdminLogin` and all existing Admin modules. Its role is
stored in `public.admin_users`; Auth user metadata is never trusted for authorization.
Only active Super Admin accounts receive anonymous reporter names and user IDs in
incident list/detail APIs. Anonymous reports remain manageable by regular Admin and
Security staff. The reporting resident retains access to their own report.

## Apply and provision

1. Apply `supabase/migrations/20261103_super_admin.sql` in the Supabase SQL editor
   after the existing employee, incident, session-timeout and vehicle migrations.
   This migration creates no tables. It extends existing Admin checks and policies,
   installs privacy boundaries and protects reserved accounts against elevation or edits.
2. From the web repository, run:

   ```powershell
   node scripts/provision-super-admin.cjs superadmin11@nvunity.ph "Super Admin"
   ```

   The script uses the local server environment, checks that the migration is installed,
   then creates Auth and profile records. It prints a generated initial password only
   after successful provisioning. Store that password securely and change it after login.
   No account details or passwords are committed to the repository.
3. Sign in on the existing Admin login page. The sidebar says **Super Admin Portal**.
   Anonymous incident details identify the reporter field as **Super Admin only**.

An existing Admin can be promoted using the same command with `--promote-existing`.
That option preserves the existing password and does not promote Resident or Security
profiles. User Management cannot create, promote, edit, reset or delete Super Admins.
Reserved account maintenance requires trusted Supabase administration.

## Privacy boundaries

- Restrictive RLS prevents raw anonymous report and cancellation queries by other
  residents or ordinary staff, even if older permissive policies exist.
- The web server uses its trusted service client to return redacted report projections
  for Admin/Security. Reporter lookups occur only when disclosure is permitted.
- Direct clients cannot change an existing report's owner or anonymity flag.
- Personal notifications stay scoped to their recipients. Delivery logs, which contain
  recipient email addresses, are server-only.
- Anonymous reporter names in incident audit entries are redacted for regular Admins.
- Shared resolution forms/PDFs remain anonymous even for Super Admin; identity is
  disclosed in the protected incident view, not added to shared attachments.
- These rules protect account identity fields and links. They do not remove identifying
  information a resident writes in a description or includes in a photograph.

## Validation

Run `npx tsc --noEmit`, `node scripts/test-super-admin-access.cjs`,
`node scripts/test-incident-reporter.cjs`, `node scripts/test-employee-access.cjs`
and `node scripts/test-incident-pdf.cjs`.
`scripts/test-super-admin-database.cjs` uses PGlite (or `PGLITE_MODULE`) to exercise
the migration against permissive legacy policies, including role escalation attempts,
anonymous direct reads, protected accounts, inactive users and migration reruns.

The hosted migration must be applied before the account can be provisioned; repository
changes alone do not install database permissions.
