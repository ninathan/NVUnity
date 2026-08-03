# Service Requests — Recent Work & Next Steps

Purpose: provide a clear handoff for another agent (or developer) working on the mobile app or backend so they know what was implemented and what to do next.

## Summary of what we implemented

- Database: created an isolated admin schema `nv_admin` and added `nv_admin.service_requests` migration (see `supabase/migrations/20260730_service_requests.sql`). We left the mobile app's `public.service_requests` untouched.
- API routes (server): added admin-facing endpoints
  - `GET /api/service-requests` — returns a merged, normalized list from `nv_admin.service_requests` and `service_requests` (public). It normalizes fields, resolves resident names where possible, and resolves photo paths to public URLs via Supabase Storage (bucket `service-requests`).
  - `POST /api/service-requests` — create a row in `nv_admin.service_requests` (admin-only insert path).
  - `GET /api/service-requests/[id]` — fetch a single admin request (from `nv_admin`).
  - `PATCH /api/service-requests/[id]` — updates status; tries `nv_admin` first, falls back to `service_requests` (public) with a status mapping.

- UI (Admin): wired `src/app/AdminPage/AdminServiceReq/page.tsx` to call the merged API, added status-change dropdowns, clickable rows that open a modal showing full details + photos, and defensive handling for inconsistent data.

## Files changed (important)

- `supabase/migrations/20260730_service_requests.sql` — added `nv_admin` schema and `nv_admin.service_requests` table + trigger.
- `supabase/migrations/20260730_service_requests_rls.sql` — existing RLS migration touches `public.service_requests` (left as-is).
- `src/app/api/service-requests/route.ts` — merged GET/POST logic, public/admin normalization, photo URL resolution.
- `src/app/api/service-requests/[id]/route.ts` — PATCH/GET handler updated to await params and fallback to public table.
- `src/app/AdminPage/AdminServiceReq/page.tsx` — client UI: fetch list, show table, modal, status updates.

## Important behavior & notes

- The admin API uses `createSupabaseAdminClient()` (service role key) — updates performed by the API will be applied server-side regardless of RLS.
- The GET endpoint merges rows from both `nv_admin.service_requests` and `service_requests`. Public rows are normalized:
  - `category` -> `request_type`
  - `location` -> `unit_number`
  - attempts to resolve `resident_name` by looking up `admin_users.auth_user_id` via the `created_by` field when present
  - `photos` field is coerced and converted into public URLs using the `service-requests` storage bucket via `supabase.storage.from('service-requests').getPublicUrl(...)` — it supports several shapes (string path, full URL, or object with path/url/name).
- PATCH behavior: admin statuses (`in-progress`, `completed`, etc.) are mapped to public-cased values for `service_requests` (e.g., `in-progress` -> `In Progress`) when updating the public table.

## Things that may require attention on the mobile app side

1. Photos format: ensure mobile app writes the `photos` column as an array of either full public URLs or storage paths relative to the `service-requests` bucket (e.g. `reports/2026/abc.jpg`). If object shape differs (e.g. `file: { key }`), provide one sample JSON so the resolver can be adapted.
2. `created_by`: if the mobile app sets `created_by` (auth.uid()), ensure it matches `admin_users.auth_user_id` if you want the admin UI to resolve a full name. Alternatively, store the user's name in a `requester_name` or `contact_name` field.
3. Status values: mobile app currently writes variants like `received` (lowercase). Admin API normalizes for display, but DB values remain. Consider normalizing on insert or adding the trigger below.

## Optional DB normalization (recommended)

Run a one-time normalization SQL to standardize existing `status` values and/or add a trigger so future rows are normalized.

One-off example (run in Supabase SQL editor):

```sql
UPDATE service_requests
SET status = CASE
  WHEN lower(status) IN ('received','received ') THEN 'Received'
  WHEN lower(status) IN ('in progress','in-progress','in_progress') THEN 'In Progress'
  WHEN lower(status) IN ('completed','complete') THEN 'Completed'
  WHEN lower(status) IN ('cancelled','canceled') THEN 'Cancelled'
  ELSE initcap(status)
END;

UPDATE nv_admin.service_requests
SET status = CASE
  WHEN lower(status) IN ('received','received ') THEN 'Received'
  WHEN lower(status) IN ('in progress','in-progress','in_progress') THEN 'In Progress'
  WHEN lower(status) IN ('completed','complete') THEN 'Completed'
  WHEN lower(status) IN ('cancelled','canceled') THEN 'Cancelled'
  ELSE initcap(status)
END;
```

Trigger example to normalize future inserts/updates (optional):

```sql
create or replace function public.normalize_service_request_status()
returns trigger language plpgsql as $$
begin
  if new.status is not null then
    case lower(trim(new.status))
      when 'received' then new.status := 'Received';
      when 'in progress' then new.status := 'In Progress';
      when 'in-progress' then new.status := 'In Progress';
      when 'in_progress' then new.status := 'In Progress';
      when 'completed' then new.status := 'Completed';
      when 'cancelled' then new.status := 'Cancelled';
      when 'canceled' then new.status := 'Cancelled';
      else new.status := initcap(trim(new.status));
    end case;
  end if;
  return new;
end;
$$;

drop trigger if exists normalize_service_request_status_trigger on public.service_requests;
create trigger normalize_service_request_status_trigger
before insert or update on public.service_requests
for each row execute function public.normalize_service_request_status();
```

Repeat for `nv_admin.service_requests` if desired.

## How to verify quickly

- Admin UI: open `/AdminPage/AdminServiceReq` and confirm your app-created requests appear and photos render in the modal.
- API: `curl http://localhost:3000/api/service-requests | jq .` — check `photos`, `resident_name`, `unit_number`, `status` fields.
- DB: run `SELECT id, request_code, created_by, status, photos FROM service_requests ORDER BY created_at DESC LIMIT 20;` in Supabase SQL editor.

## Next tasks for the other agent

1. Ensure the mobile app writes `photos` in a compatible shape (prefer public URL or storage path relative to bucket `service-requests`). Provide one sample JSON if different.
2. If you want `resident_name` resolved automatically, either populate `created_by` with the `auth.users.id` and ensure a matching `admin_users.auth_user_id` exists, or write the user's name into `requester_name`/`contact_name` on insert.
3. Optionally run DB normalization SQL and/or apply the normalization trigger migration to keep future data canonical.
4. (Optional) If you prefer admin updates to write back a canonical field (e.g., a `status_canonical`), or to log admin edits, tell me and I can add fields and API changes.

## Contacts & debug tips

- Admin API code: `src/app/api/service-requests/route.ts` and `src/app/api/service-requests/[id]/route.ts`.
- Admin UI: `src/app/AdminPage/AdminServiceReq/page.tsx`.
- Storage bucket used for photos: `service-requests` (public URLs are expected).

If you want, I can also create a small debug endpoint that returns raw `service_requests` rows and their `photos` field so the mobile agent can test exact shapes. Ask me to add it and I will.

---
Generated by the NVUnity admin integration work; update this file if you make DB or API changes.
