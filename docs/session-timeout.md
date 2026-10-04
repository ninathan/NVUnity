# Staff session timeout

Apply `supabase/migrations/20261004_staff_session_timeout.sql` before deploying. It creates a shared policy (30 minutes by default), server-owned activity records, and an authenticated session-check RPC. Existing sessions older than the timeout must sign in again on rollout.

In Admin Settings > Security Settings, select 15 minutes, 30 minutes, or 1 hour and click Save Changes. Reset to Default selects 30 minutes; saving persists it. Only Admins can change the policy; it applies to Admin and Security sessions. Other frontend settings are not persisted by this endpoint.

Trusted pointer, keyboard, touch, and scroll interactions send activity at most once per 15 seconds per tab. Periodic checks, token refresh, and background data polling do not extend the deadline. Tabs sharing a Supabase session share its database activity timestamp. Open tabs check every 15 seconds and when returning to visibility. Expired sessions require a fresh login and cannot be revived by a heartbeat. Sleeping/offline tabs check on return; the server checks protected routes independently.

The proxy protects staff pages and admin APIs. `requireStaff` enforces timeout for other staff-only APIs. Public APIs stay public. This is application-level enforcement; it does not change Supabase Auth JWT lifetime or add timeout restrictions to existing direct browser-to-Supabase RLS policies. See [Supabase sessions](https://supabase.com/docs/guides/auth/sessions) for the distinction between sessions and access-token lifetime.

Run `node scripts/test-session-timeout.cjs`, TypeScript, and targeted ESLint checks locally. In staging, confirm policy persistence after reload, activity across two tabs, logout after inactivity, and rejection of expired protected API requests. Database migration and live timeout checks must be run against the deployment; local tests use mocked services.
