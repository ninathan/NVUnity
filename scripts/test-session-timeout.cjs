/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies, globals = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    vm.runInNewContext(code, { exports, URL, console, ...globals, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
async function main() {
    const { checkStaffSession } = load('src/lib/auth/sessionTimeout.ts', {});
    const calls = [];
    let rpcResult = { data: { valid: true, expires_at: '2026-10-04T01:00:00Z', timeout_minutes: 30 } };
    const client = { rpc: async (name, args) => { calls.push([name, args.p_activity]); return rpcResult; } };
    assert.equal((await checkStaffSession(client)).status, 200);
    assert.equal((await checkStaffSession(client, true)).timeout_minutes, 30);
    assert.deepEqual(calls, [['check_staff_session', false], ['check_staff_session', true]]);
    rpcResult = { data: { valid: false } };
    assert.equal((await checkStaffSession(client, true)).status, 401);
    rpcResult = { error: { message: 'database down' } };
    assert.equal((await checkStaffSession(client)).status, 503);

    let denied = true, stored = 30, dbError = false;
    const deps = {
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : {
            sessionState: { expires_at: '2026-10-04T01:00:00Z' },
            supabase: { from: () => {
                const query = { select: () => query, eq: () => query,
                    update: values => { stored = values.session_timeout_minutes; return query; },
                    single: async () => ({ data: { session_timeout_minutes: stored }, error: dbError }) };
                return query;
            } },
        } },
    };
    const settings = load('src/app/api/admin/security-settings/route.ts', deps);
    const request = value => ({ json: async () => ({ session_timeout_minutes: value }) });
    assert.equal((await settings.GET()).status, 403);
    assert.equal((await settings.PATCH(request(15))).status, 403);
    denied = false;
    for (const value of [0, 14, 31, 90, '30', null, 15.5]) assert.equal((await settings.PATCH(request(value))).status, 400);
    assert.equal((await settings.PATCH({ json: async () => { throw Error(); } })).status, 400);
    for (const value of [15, 30, 60]) {
        assert.equal((await settings.PATCH(request(value))).status, 200);
        assert.equal((await settings.GET()).body.session_timeout_minutes, value);
    }
    dbError = true;
    assert.equal((await settings.GET()).status, 503);
    assert.equal((await settings.PATCH(request(30))).status, 503);

    // Simulate an open tab: timers check status; only trusted interaction extends it.
    let cleanup, timer, status = 200, signedOut = false, destination;
    const events = {}, methods = [];
    const watcher = load('src/components/StaffSessionWatcher.tsx', {
        react: { useEffect: callback => { cleanup = callback(); } },
        'next/navigation': { usePathname: () => '/SecurityPage/SecurityDashboard' },
        '@/lib/supabase/browser': { createSupabaseBrowserClient: () => ({ auth: {
            signOut: async () => { signedOut = true; },
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        } }) },
    }, {
        window: { addEventListener: (name, fn) => { events[name] = fn; }, removeEventListener() {},
            setInterval: fn => { timer = fn; return 1; }, location: { replace: path => { destination = path; } } },
        document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
        clearInterval() {},
        fetch: async (_url, options) => { methods.push(options.method); return { status, ok: status === 200, json: async () => ({ expires_at: '2099-01-01T00:00:00Z' }) }; },
    });
    const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
    watcher.StaffSessionWatcher(); await settle();
    timer(); await settle();
    assert.deepEqual(methods, ['GET', 'GET']);
    events.keydown({ isTrusted: false }); await settle();
    assert.equal(methods.length, 2);
    events.keydown({ isTrusted: true }); await settle();
    assert.equal(methods[2], 'POST');
    status = 401; timer(); await settle();
    assert.ok(signedOut);
    assert.equal(destination, '/AdminPage/AdminLogin?reason=timeout');
    cleanup();
    console.log('PASS: timeout policy validation/persistence, access denial, fail-closed checks, activity-only extension, and expired-session logout');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
