# Admin incident responder assignments

Apply `supabase/migrations/20261021_incident_responders.sql` in Supabase SQL Editor after the existing employee database migrations and incident retention migration. The application changes do not apply this SQL to the hosted database automatically.

In **Admin → Employee Accounts**, use **Add responder**, or edit existing personnel and check **Incident Responder**. This uses the existing employee account and specialization tables. A person can have other service specializations too. Existing employee login, contact details, schedules, employment status and contractor support are reused.

In **Admin → Incident Reports → Details**, use **Incident responder** to select an active responder. Available personnel appear first. The selector shows availability and total active service/incident assignments, with contact details and schedule for the selected person. Admins can still dispatch busy or off-duty responders after confirming they can attend. Changing or removing a responder requires a reason.

Assignments are stored in `incident_responder_assignments`, with one current responder per incident and retained history. Updates go through an Admin-validated transaction, lock the incident and employee, check the expected assignment ID, and write an audit entry. Inactive personnel and employees without the Incident Responder specialization cannot be newly assigned. Removing the specialization or deactivating a person does not erase an existing assignment; Admins can see their eligibility status and reassign them.

Completion, cancellation and archival automatically end the current assignment. Reopening an incident requires a new assignment. Incident assignments contribute to the existing Admin employee availability/workload view.

Employee portal access is added by `supabase/migrations/20261022_employee_incident_access.sql`. Apply this after the responder assignment migration. Employees open **My incidents** to see existing and new assignments, including instructions, location, description and official status. Lists and details refresh every 10 seconds while visible and on focus. No reassignment is needed for existing active assignments.

The employee RPC uses the authenticated employee identity and returns only selected operational fields; reporter identity and internal report fields are excluded. A restrictive policy blocks employee direct access to the incident table even under broad legacy policies. Reassignment/removal revokes access to that active incident. Admin completion/cancellation retains a snapshot for the assigned employee's history; reopening does not change that snapshot. Previously closed assignments are recovered when the current incident status matches their closing reason.

This does not grant Admin/Security privileges or add employee incident status updates or notifications. Admin continues to manage incident resolution.

Validation: `scripts/test-incident-assignments.cjs` covers API validation and authorization. `scripts/test-employee-database.cjs` also tests responder eligibility, stale updates, history, workload counts, direct-write denial, employee/Security denial, and automatic closure in both service-request schema configurations. After applying the migration, check creation/editing and dispatch in the browser against your Supabase project.


## Responder progress and review

Apply `20261023_incident_work_progress.sql` after the employee incident access migration. Responders can accept, start, add remarks, and submit completion; work progress is separate from the official incident status. Each update is retained. Admin Incident Reports includes a Responder activity section with the latest 100 updates, refreshed every 10 seconds while visible. Each incident detail includes the full update history.

Admins can reject a completion with feedback or choose Verify and resolve to complete the existing resolution form. Submitting that form atomically approves the responder update and completes the incident before the existing PDF email delivery. Pending responder completion cannot be bypassed through the ordinary resolution action. Approval is Admin-only and validates the incident, active assignment, current status and employee. Reassignment/closure supersedes pending updates. Completed tasks remain in responder history. Incident remarks support optional photos after applying the incident photo evidence migration.

The existing resolution form still requires a reporter account with an email address. Email failure does not undo an approved completion; the form supports a retry. These database migrations have not been applied to the hosted project by this change.


## Responder photo evidence

Apply `20261024_incident_photo_evidence.sql` after `20261023_incident_work_progress.sql`. Responders can attach up to three JPG, PNG or WebP photos per update (5 MB each), using the same picker, previews and removal controls as service requests. Photos upload when the update is submitted. Admin activity and incident details show signed photo links alongside the remark; links expire after five minutes and refresh with the updates.

Photos are stored in the private `incident-work-evidence` bucket. Upload permissions check the current assignment and active employee. Saving a remark validates each photo against that exact employee, assignment and bucket. Invalid evidence rolls back the entire progress update. Completed-assignment evidence remains readable by its employee and Admin. Broad legacy storage policies cannot bypass the bucket restrictions. Abandoned uploads remain private; automatic orphan cleanup is not included.


## Original resident attachments

Apply `20261025_resident_incident_photos.sql` to include the original report photo references in the existing employee-scoped incident RPC. The responder details page displays a separate Resident photos gallery with full-image links, matching the attachments available in Admin incident details. Only photo reference strings are exposed; attachment metadata and reporter identity are excluded. Existing URL/object formats are normalized, and only HTTP(S) image URLs are rendered. Missing/deleted images show an unavailable state. This does not change storage bucket permissions or make private files public.

Future completed/cancelled assignment snapshots retain these references. Older snapshots recover the current attachments only if the report still has the same closed status; this cannot reconstruct photos that were deleted or replaced before this migration. Photos stored as non-URL paths remain unavailable, as the original incident gallery also expects URLs.
