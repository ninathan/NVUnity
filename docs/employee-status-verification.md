# Employee status updates and completed tasks

Apply `supabase/migrations/20261018_employee_status_review.sql` after Phases 1–4.
The hosted database has not been modified. The migration adds the status-update
review table/RPCs, ownership policies, completion snapshots, and task-list support.

If status approvals already work but completed tasks disappear, apply
`supabase/migrations/20261019_completed_employee_tasks_repair.sql`. This separate,
repeatable repair adds the missing completion column, capture trigger, historical
backfill and employee query without recreating existing review tables. It is safe
after either the review-only version or the complete preceding migration. Then
use **My tasks → Refresh tasks → Completed**.

## Employee workflow

In **My tasks → View request → Update work status**, employees can propose
**In Progress** or **Completed** with a required work note. The verified request
status stays unchanged until an active Admin approves the update. There is at
most one pending update per request. Rejected updates show feedback and can be
resubmitted; new submissions require the employee's current active assignment.

The task list has **All**, **Assigned**, **In Progress**, **Awaiting verification**,
and **Completed** filters, counts and search. Received/Pending/Approved requests
are grouped as Assigned; the detail page retains the official status label.
The task list refreshes every 10 seconds while visible and on returning to the
tab. The details page polls review feedback on the same schedule and refreshes
the verified status when the review changes, without clearing an unsent work note.

## Admin workflow

**Admin → Service Requests → Employee updates** lists pending submissions from
all employees, including the request code, employee, proposed status and note.
Approve/Reject opens a confirmation with an optional approval note or required
rejection reason. Approval changes the actual request status in the same database
transaction as the review. Rejection keeps the existing status. Existing manual
Admin request controls remain available.

Approving completion runs the existing closure/retention triggers and closes
the active assignment. The task remains visible in the employee's Completed
filter. Reassignment, removal or request closure supersedes pending submissions.
Approval rejects stale submissions if the request status changed, the assignment
ended or the employee is inactive. Reject stale updates to allow resubmission.

## Completed-task history and access

Completion saves an immutable-by-client snapshot of employee-visible fields on
the assignment: code, category, description, location, priority, and completed
status. Later request edits, reopening or archiving do not change that snapshot.
The RPC returns the caller's own active requests and completed snapshots only;
it does not grant direct access to another employee's current request data.

Pre-migration completions are recovered when their assignment was closed with
the existing `Request Completed` marker and the request is still Completed.
Requests completed without an assignment cannot be attributed to an employee.
For repeated assignments of the same request to the same employee, the task list
shows the latest eligible assignment, rather than duplicate cards for one request.

Employee direct request mutations remain blocked. The review table is read-only
to API roles; submission/review must use the guarded RPCs. All submissions and
admin decisions create audit entries. Resident notifications remain deferred.

## Checks

- `node scripts/test-employee-status-updates.cjs`: input validation, authorization,
  required rejection feedback, duplicate submission and stale-review errors.
- `node scripts/test-employee-database.cjs` with PGLITE_MODULE configured: actual
  migrations, unchanged status before review, approval/rejection, permissions,
  duplicate prevention, superseded updates, status mapping for both schemas,
  completion visibility and snapshot preservation after reopening/archiving.
- Production build and TypeScript.

Verify the employee submit → Admin approve/reject → employee task/history flow
in staging after applying the migration. No live notifications or real employee
status changes are performed during development tests.
