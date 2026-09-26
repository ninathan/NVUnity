# Audit logs

Apply `supabase/migrations/20260924_audit_logs.sql` to the project's Supabase database before using the feature. It expects the existing `admin_users`, `facility_reservations`, and `incident_reports` tables. The migration runs as one transaction. No historical activity is backfilled.

Open `/AdminPage/AdminAuditLogs` as an active Admin. The server verifies the current authenticated user and staff role. Entries are read-only, with action/date filters and 20 records per page.

## Recorded events

- Account profile creation, role changes, relevant profile changes and deletion.
- Reservation status changes, including confirmation/approval.
- Incident status, type, location and occurrence-time updates.
- Explicit kiosk QR/code validation, both confirmed and rejected reservations. Merely viewing a receipt does not create a validation event.

Database triggers record profile/reservation/incident events in the same transaction as the change. API routes attach the actor only after verifying their session and staff role. The trigger trusts actor headers only from service-role requests. Other authenticated database callers are attributed using auth.uid(); unattributed database/service activity is labeled System / database.

QR validation remains public and is labeled Public kiosk. It means a confirmed reservation was found, not physical admission or staff identity verification. A failed audit insert prevents the kiosk from reporting successful validation.

No passwords, tokens, raw QR payloads or incident descriptions are stored in audit details. Browser roles cannot read or write the audit table directly. The service role has select/insert privileges only, and a trigger blocks update/delete/truncate. Database owners remain able to change schema protections.

## Verification after applying the migration

1. Create a test account as Admin and change its role. Verify actor, timestamp and before/after role.
2. Confirm a reservation and update an incident. Verify one event per actual change, and no event for an unchanged status.
3. Validate confirmed, pending/cancelled and nonexistent reservation codes at the kiosk. Verify success/rejected outcomes.
4. Sign in as Security and confirm incident updates work but the audit API returns 403. A signed-out audit API request must return 401.
5. Verify action/date filters, pagination and refresh. Date boundaries and displayed timestamps use Philippine time.
6. Verify anon/authenticated cannot insert or read audit rows directly, and audit rows cannot be edited/deleted.

Supabase Auth account creation/password changes and public profile writes are separate transactions in the existing users API. This feature audits the database profile changes; it does not claim to audit Auth-only password changes or provide atomicity across the Auth service and Postgres.
