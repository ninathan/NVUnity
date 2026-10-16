# Security incident access

Apply `supabase/migrations/20261027_security_incident_access.sql` after migrations through `20261026_linked_incidents.sql`. The migration has not been applied to the hosted database by this change.

Active Admin and Security accounts can assign, reassign, or remove incident responders, view updates and signed photo evidence, reject completion submissions with remarks, and verify completion through the existing resolution form. Audit entries record the actual staff role. Inactive staff and residents/employees cannot use these staff APIs.

The responder directory exposes dispatch contact details, schedules, availability, and assignment counts, without employee login information or private notes. Employee account administration remains Admin-only. Server routes use the existing authenticated staff guard and audited service-role client; direct table grants and RLS are not broadened.

Security can view linked reports and open the primary incident. Linking/unlinking and duplicate decisions remain Admin-only. Security verification on the primary incident also completes its linked reports through the existing synchronization trigger. Existing resolution delivery behavior is preserved.

Validation: `npx tsc --noEmit`, `node scripts/test-security-incident-access.cjs`, existing incident assignment/link/photo tests, and `scripts/test-employee-database.cjs` with the existing temporary PGlite setup (415 checks across both schema configurations). Hosted account/browser verification remains to be performed after applying the migration.
