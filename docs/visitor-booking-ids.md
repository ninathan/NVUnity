# Visitor IDs in Facility Booking

Apply `supabase/migrations/20261105_visitor_booking_ids.sql` in Supabase. It creates a
private Storage bucket and restrictive policies, with no new application table or columns.

In Admin Facility Bookings, open a Visitor reservation's details. The **Visitor valid ID**
section lets active Admin and Super Admin accounts upload a front image and an optional
back image. JPG/PNG files up to 5 MB each are accepted; both sides are validated before
upload. Images are grouped by upload and ID type with separate front/back previews.

The API `/api/reservations/[code]/valid-ids` verifies staff access before reading or
writing anything. Files are stored under the reservation's database UUID, not matched
by visitor name/email. Saved images have 120-second preview links, renewable with Refresh.
Browser Storage access is denied even if legacy policies allow broad reads. Public
reservation and QR validation responses do not include ID links or file paths.

Cancelled/archived bookings retain read access for Admins but reject new uploads.
New uploads add a set of photos without replacing previous documents. Failed uploads
attempt to remove only their new paths; if cleanup fails, the UI asks staff to refresh
before retrying. If a response is lost after a successful upload, refresh before retrying
to avoid another copy. Uploading does not verify identity or confirm the reservation.

Run `scripts/test-visitor-booking-ids.cjs` with PGlite available through `PGLITE_MODULE`
for API authorization, invalid files, cross-folder filtering, partial failure cleanup,
closed booking restrictions, and Storage boundary regression checks.
