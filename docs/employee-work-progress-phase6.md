# Employee work progress and verification

Apply `supabase/migrations/20261019_completed_employee_tasks_repair.sql` first if it has not been applied, then run `supabase/migrations/20261020_employee_work_progress.sql` in Supabase SQL Editor. Earlier employee, assignment, access and status-review migrations are prerequisites. The new migration has not been applied to the hosted database by this code change.

Employees open a task and record these actions:

1. Accept the assignment, with a remark.
2. Start work.
3. Add progress remarks and optional photos as needed.
4. Submit completion for admin verification.

Acceptance, starting and progress are recorded immediately without changing the official service request status. Completion stays pending until an Admin approves it. Rejection includes feedback and returns work to In Progress for correction and resubmission. Approval finalizes the official request and preserves the employee's completed task. The employee screens refresh every 10 seconds while visible, and on focus.

Admin Service Request Details now includes all employee updates, remarks, photo links and review feedback for that request. The existing global pending-review queue remains available. Employees can only submit for their active assignment, and the database enforces the action sequence. The older submission RPC is no longer directly executable by employee clients.

Photo evidence supports up to three JPEG, PNG or WebP images per update, each at most 5 MB. Uploads use the employee's authenticated session, validate file signatures, and are stored in the private `employee-work-evidence` bucket. Database validation requires each photo to exist under the submitting employee and assignment. Read links expire after five minutes; refresh the updates to obtain new links. Restrictive storage policies protect this bucket even if other buckets have broad policies. Abandoned uploads may remain private orphan files; there is no automatic cleanup job in this change.

Resident notifications remain deferred to the NVUnity mobile codebase, per the earlier project decision. This change does not send resident notifications.

Validation: the PostgreSQL harness exercises both supported schema configurations, transition checks, completion review, historical tasks, and photo access under a simulated broad legacy storage policy. API tests cover authorization and payload validation. A real Supabase/browser upload and review should be checked after applying the migration.
