# Resident valid IDs

The mobile Profile tab's Info section includes a **Valid IDs** card. Residents can
choose an ID type and front/back, capture or select a photo, preview it before saving,
view uploaded images and remove a file with confirmation. Upload is independent of
the profile's Save Changes button. Uploading does not verify identity.

Apply `supabase/migrations/20261104_resident_valid_ids.sql` in the Supabase SQL editor.
It creates a private `resident-valid-ids` Storage bucket and access policies, with no
new application table. Copying/running the mobile app does not apply this migration.

Files use `<auth UUID>/<ID type>--<side>--<unique token>.jpg`. The Storage object record
provides its creation date and file name; names contain no ID numbers or legal names.
The app converts images to JPG without cropping, validates the file bytes and rejects
files larger than 5 MB. Storage also enforces a 5 MB limit and JPG/PNG MIME types.

Access requires an active Resident profile in `admin_users`. A resident missing that
profile should save their profile first. Other residents, Admin, Security and Super
Admin cannot directly read these files with their user sessions. In web User Management,
Admin and Super Admin can use **View IDs** on a resident row. The server-only
`/api/admin/resident-valid-ids` endpoint checks active Admin membership and the target's
Resident role, lists only that resident's folder, validates file names, and signs private
previews for 120 seconds. Security, employees and residents cannot call this endpoint.
This is viewing only; it does not approve or verify IDs. No additional migration is required.
Restrictive policies prevent existing broad Storage policies from granting access.
Renaming/overwriting is blocked; replacement means a new upload and removal of the old
file. Deletion uses the Storage API so both object data and metadata are removed.

Previews use fresh 120-second signed URLs, cleared when the app leaves the foreground,
the Profile tab loses focus, or the account changes. A previously issued link can remain
usable until it expires. Uploads persist across app restarts and are loaded from Storage.

Database validation: `scripts/test-resident-valid-ids.cjs` with PGlite available via
`PGLITE_MODULE`. Test on a physical device for camera permissions, gallery cancellation,
legibility, upload/retry, preview, deletion and switching accounts.
