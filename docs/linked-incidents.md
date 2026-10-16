# Related incident reports

Apply `supabase/migrations/20261026_linked_incidents.sql` after the existing employee, incident responder, progress and resident-photo migrations through `20261025`. The migration is not applied to the hosted project automatically.

In Admin Incident Reports, open Details and use **Related reports & possible duplicates**. Suggestions compare normalized incident types, occurrence times within four hours, and either the same normalized location text or coordinates within 150 metres. Similar description words are an additional explanation, never proof that incidents match. Suggestions inspect up to 100 open reports in that time window and show the best 20 matches. Admin can also search by report code when the time/location differs. Suggestions do not auto-link reports.

Choose **Compare & link** to review both descriptions and photos, choose the primary report, and give a required reason. The earlier occurrence is the default primary, unless the current report already has related reports. **Keep separate** records the decision and suppresses that pair in future automatic suggestions. A manual code search can still find it if Admin wants to reconsider.

Every report keeps its original ID, resident ownership, description, location and attachments. Active relationships are stored in `incident_report_links`; link/unlink and separate decisions are audited. Only Admin can edit links. A report has one primary incident; self-links, nesting, cycles, closed/archived links and stale edits are rejected. A primary report with a pending completion must have that review handled before another report is attached.

Linking ends the secondary report's current responder assignment, retaining its history and superseding any pending completion update. It does not move its progress history to the primary. Admin confirms this effect before linking. All further assignments and work occur on the primary report. The primary responder sees a Related resident reports section with each description and original photos. Reporter identity is excluded from the employee projection, including anonymous reports. Completed assignment snapshots retain the related evidence as it existed at closure.

The primary incident's status changes propagate atomically to linked reports, including completion, cancellation and reopening. A secondary cannot change status independently or receive another active assignment. Completing a linked group requires Admin; the existing completion verification and resolution form remain in use. Linked records retain their own retention fields, so the existing retention triggers run on each status change.

Use **Unlink** for a mistaken association while both reports are open and unarchived. The detached report returns to Received with no active responder and can be assigned separately. Its original content and assignment/link history remain. Closed groups must be reopened before changing associations.

This change does not add notifications for linked residents. The existing resolution PDF/email concerns the primary report only; it is not copied to other residents because it can contain report-specific information. Related residents' own report statuses update together. Mobile notifications remain deferred.

Validation uses `scripts/test-incident-links.cjs` for suggestion boundaries and API authorization, and `scripts/test-employee-database.cjs` for real PostgreSQL link invariants, RLS, assignment closure, stale changes, unlinking, synchronized resolution and safe responder projections.
