# Resident vehicle registration

Mobile now has a Vehicles tab with plate number, owner name, unit/address, and separate OR and CR photo uploads. Gallery and camera photos are converted to JPEG without cropping and checked against a 5 MB limit. The screen lists the signed-in resident's vehicles and opens private document previews through two-minute signed URLs. This version accepts document photos, not PDF attachments.

Apply `supabase/migrations/20261029_resident_vehicle_registration.sql` once in the shared Supabase database. The same migration is included in nvunityMob for convenience; do not run both copies. It extends the existing `vehicle_plate_registry` with the resident Auth ID and two document paths, adds the registration function, duplicate-plate guard, ownership RLS, and a private Storage bucket. No new registry table is created. The migration has not been applied to hosted Supabase.

Legacy registry entries remain intact and visible to staff, but are not automatically claimed by residents using names or units. An existing plate asks the resident to contact the office. New submissions appear in the staff registry as Pending. Apply the follow-up 20261030 migration described below to require verification before owner matching. The resident type and Auth ownership are assigned by the server. Inactive/nonresident staff profiles cannot register via the resident function. Anonymous and direct resident table writes are denied.

The existing vehicle-monitoring API now requires active Admin/Security access for reading and writing the registry. Archived logs retain their existing Admin-only rule. Its selected response fields do not expose OR/CR paths. The mobile app reads its own registry rows through RLS and does not use this staff endpoint.

Uploads are immutable. Unsubmitted uploads may remain in the private bucket after cancellation/failure; they are not vehicle registrations and should be included in a future orphan-file cleanup process. The form reuses uploaded paths during retries and the database handles a repeated submission with the same plate/owner/document paths without creating another record.

Validation uses `scripts/test-resident-vehicles.cjs` with PGlite, `scripts/test-vehicle-api-access.cjs`, mobile `scripts/test-vehicle-registration.cjs`, and targeted mobile TypeScript checks. Device camera/gallery and hosted Storage verification should be performed after applying the migration. Full mobile TypeScript remains affected by the previously identified password-reset function syntax error.

## Verification preparation (20261030)

Apply `20261030_vehicle_verification.sql` after 20261029, once in the shared Supabase project. The matching migration in nvunityMob is an identical copy. It has not been applied to hosted Supabase. No new tables are created.

All new registrations default to Pending. Existing entries also become Pending because no previous verification evidence is recorded; camera owner matching pauses for them until Admin review. Vehicle logs continue to be recorded. The vehicle-monitoring API includes only Approved entries when matching a detection to its owner, using normalized plate numbers. Pending/Rejected submissions remain visible in the staff registry and the resident review modal.

Mobile displays Pending verification, Approved, or Rejected, review notes and the review date. It refreshes every ten seconds while focused/foreground and supports pull-to-refresh. Submission success now says it is waiting for verification. Residents can correct and resubmit their own registrations using the Edit vehicle action after applying migration 20261031.

The Admin vehicle-verification endpoint loads `id`, `updated_at`, `verification_status`, resident information and private document paths through an authenticated Admin server route. Generate short-lived signed URLs on the server for OR/CR review. Submit decisions through `review_resident_vehicle(p_id, p_approve, p_expected_updated_at, p_note)`, using the existing audited service-role client or authenticated Admin. Only an active Admin is allowed; Security and residents are denied. Rejection needs a reason, approval requires both stored documents, and stale/nonpending decisions return 40001. Successful decisions record reviewer/date/note and append an audit entry. Changing plate, owner details or documents returns the record to Pending and clears its current review, while the audit history remains.

The review modal is available at Admin ? User Management ? resident row ? Verify vehicles. Approval alerts are enabled by migration 20261031; mobile status polling also reflects review decisions. Default insertion remains Pending even through the existing staff registration endpoint. The modal uses the database review function and displays current submissions, private OR/CR previews, rejection feedback, and review dates.


## User Management review modal

`GET /api/admin/vehicle-verifications?resident_user_id=<auth UUID>` is Admin-only, scopes rows to that resident, pages through registrations, and signs only documents under that resident's storage prefix for five minutes. It returns no storage paths and disables caching. Failed/missing documents are shown as unavailable. The modal allows a manual refresh to renew expired previews.

`PATCH /api/admin/vehicle-verifications` validates the resident/registration relationship, decision, expected update timestamp and note before calling the audited review RPC. The UI requires confirmation of document review for approval and a reason for rejection. A stale decision reloads the registrations rather than overwriting another Admin's review. Pending submissions are selected first when the modal opens; approved/rejected decisions remain visible as history. Existing legacy rows without an Auth owner are not assigned to residents by name matching and do not appear in this per-account modal.

Verification: TypeScript, vehicle-verification API tests, and the 59 existing database/matching access checks pass. No additional migration is needed beyond 20261029 and 20261030. Browser/device testing against hosted Supabase remains pending deployment.


## Resident editing and approval alerts (20261031)

Apply `20261031_vehicle_edits_notifications.sql` after 20261030 and the mobile resident-notifications migration (20260926). This extends the existing registry and notifications workflow with functions/triggers only; no tables are created. The migration is also copied into nvunityMob. Apply only one copy to the shared database; it has not been applied by this change.

The mobile Edit vehicle button preloads the plate, owner name and unit/address. Existing OR/CR documents are retained unless replaced, and previews remain private. `edit_resident_vehicle` verifies account ownership, active resident access, duplicate plates, document ownership/existence/size/type, and the expected `updated_at` before saving. Changed values and rejected resubmissions become Pending and must be reviewed again. An unchanged approved submission remains Approved. Edits record an audit entry; stale forms must be closed and reopened so they cannot overwrite a newer review.

A transition to Approved inserts one personal in-app notification with source_type=vehicle and the vehicle UUID. It is part of the same database transaction as the approval. Saving internal notes or retrying a stale review does not duplicate the notification. A later reapproval after editing generates a new alert. Existing approvals are not backfilled. The alert opens a detail message with a View my vehicles button, and the bottom-tab bell now reflects the notification provider's unread count instead of email delivery logs. This change adds no push/email delivery.

Validation: 61 PostgreSQL checks, the existing vehicle API/matching tests, mobile feed and plate/document validation tests, and targeted TypeScript checks for both Vehicles and notification views. Full mobile TypeScript remains blocked by the previously noted password-reset function syntax error. Hosted/device validation remains pending migration deployment.


## Removing approved registrations

Vehicle Monitoring now lists only Approved registrations under Registered plates. Admin accounts have a Remove button with confirmation; Security can view the approved list but cannot remove registrations. Apply `20261101_remove_registered_vehicle.sql` to enable the checked, audited removal function. It rejects stale or nonapproved records, preserves camera detections and private document files, and records the removed row in the audit log. The registration itself is deleted, so it disappears from the resident's vehicle list and no longer matches an owner. A future registration must be submitted and verified again. This migration has not been applied to hosted Supabase.


## Staff registration and immediate visitors (20261102)

Apply `20261102_staff_vehicle_registration.sql` after the earlier vehicle migrations. It has not been run against hosted Supabase. This adds a checked staff registration function and adjusts the existing verification-reset trigger; no new tables are created.

Vehicle Monitoring defaults the manual form to Visitor. Active Admin and Security can enter the visitor name, plate, host/unit and notes. It saves immediately, without OR/CR, approval or an expiration date, and is shown as Visitor - saved. Existing standalone visitor entries are enabled too. Internally the existing Approved value means eligible for owner matching; visitor records have no reviewer or review timestamp. Camera detection log retention remains unchanged; there is no new expiration on visitor registration records.

For Resident, staff must select an active resident account, enter an address and attach JPG/PNG OR and CR photos (5 MB each). The server validates image signatures, uploads to that resident's private folder, and submits a Pending registration linked by Auth UUID. It appears in User Management > Verify vehicles and in that resident's mobile Vehicles list. Only Admin review enables resident owner matching. This workflow never silently overwrites an existing registration for the same normalized plate.

Registration and staff identity are verified again in the database and each staff submission is audited. Visitor requests cannot carry resident ownership or documents. Resident edits still reset approval; visitor detail corrections remain eligible for matching. The existing Admin-only removal rule is unchanged. As with the mobile uploader, unsuccessful submissions can leave private orphan documents for later cleanup.

Checks: web TypeScript, 80 PostgreSQL registration checks, and staff API tests including immediate Admin/Security visitor registration. Hosted uploads/camera verification remain pending migration application.
