/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
    vm.runInNewContext(code, { exports, URL, console, process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://test.invalid', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test' } }, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
const response = (body, options = {}) => ({ body, status: options.status || 200, cookies: { getAll: () => [], set() {} }, headers: new Headers() });
const next = { NextResponse: { json: response, next: () => response(null), redirect: url => ({ ...response(null, { status: 307 }), destination: String(url) }) } };
async function main() {
    const id = '00000000-0000-4000-8000-000000000001';
    let user = null, profile = null, rpcError = null;
    const client = { auth: { getUser: async () => ({ data: { user } }) }, rpc: async () => ({ data: profile, error: rpcError }) };
    const accessErrors = load('src/lib/auth/employeeAccessError.ts');
    assert.match(accessErrors.employeeAccessError('PGRST202'), /Phase 4/);
    const portal = load('src/lib/employeePortal.ts');
    assert.equal(portal.employeeHome(['Plumbing']), '/EmployeePage/Requests');
    assert.equal(portal.employeeHome(['Incident Responder']), '/EmployeePage/Incidents');
    assert.equal(portal.employeeHome([]), '/EmployeePage/Profile');
    assert.equal(portal.employeePortalAccess(['Incident Responder', 'Electrical']).requests, true);
    assert.equal(portal.employeePortalAccess([' incident responder ']).requests, false);
    const auth = load('src/lib/auth/employee.ts', { '@/lib/employeePortal': portal, 'next/server': next, '@/lib/auth/employeeAccessError': accessErrors, '@/lib/supabase/server': { createSupabaseServerClient: async () => client } });
    assert.equal((await auth.requireEmployee()).response.status, 401);
    user = { id }; assert.equal((await auth.requireEmployee()).response.status, 403);
    rpcError = { message: 'missing migration' }; assert.equal((await auth.requireEmployee()).response.status, 503);
    rpcError = null; profile = { id, full_name: 'Employee' }; assert.equal((await auth.requireEmployee()).profile.id, id);
    profile.specializations = ['Incident Responder'];
    assert.equal((await auth.requireEmployee('requests')).response.status,403);
    assert.equal((await auth.requireEmployee('incidents')).profile.id,id);
    profile.specializations = ['Plumbing'];
    assert.equal((await auth.requireEmployee('incidents')).response.status,403);
    assert.equal((await auth.requireEmployee('requests')).profile.id,id);
    profile.specializations = ['Incident Responder','Plumbing'];
    assert.equal((await auth.requireEmployee('requests')).profile.id,id);
    assert.equal((await auth.requireEmployee('incidents')).profile.id,id);
    let denied = true, calls = 0, results = [];
    const endpoint = load('src/app/api/employee/requests/route.ts', {
        'next/server': next, '@/lib/employees': load('src/lib/employees.ts'),
        '@/lib/auth/employee': { requireEmployee: async () => denied ? { response: response({}, { status: 403 }) } : { supabase: {
            rpc: async (name, args) => { assert.equal(name, 'get_employee_requests'); assert.equal(args.employee_id, undefined); calls++; return { data: results }; },
        } } },
    });
    assert.equal((await endpoint.GET({})).status, 403); assert.equal(calls, 0);
    denied = false;
    const req = query => ({ nextUrl: new URL(`https://example.test/api/employee/requests${query}`) });
    assert.equal((await endpoint.GET(req('?id=bad&source=public'))).status, 400);
    assert.equal((await endpoint.GET(req(`?id=${id}&source=public`))).status, 404);
    results = [{ id }]; assert.equal((await endpoint.GET(req(`?id=${id}&source=public&employee_id=forged`))).status, 200);
    const staffDenied = { requireStaff: async () => ({ response: response({}, { status: 403 }) }) };
    const forbiddenAdmin = { createSupabaseAdminClient: () => { throw new Error('Service-role client must not be created before authorization'); } };
    const legacyList = load('src/app/api/service-requests/route.ts', { 'next/server': next, '@/lib/auth/staff': staffDenied, '@/lib/supabase/admin': forbiddenAdmin });
    assert.equal((await legacyList.GET({})).status, 403); assert.equal((await legacyList.POST({})).status, 403);
    const legacyDetail = load('src/app/api/service-requests/[id]/route.ts', { 'next/server': next, '@/lib/auth/staff': staffDenied,
        '@/lib/supabase/admin': forbiddenAdmin, '@/lib/supabase/server': {}, '@/lib/cancellationReason': {} });
    assert.equal((await legacyDetail.GET({}, {})).status, 403); assert.equal((await legacyDetail.PATCH({}, {})).status, 403);
    let staff = null;
    const proxy = load('src/proxy.ts', {
        '@/lib/auth/roles': load('src/lib/auth/roles.ts', {}),
        'next/server': next, '@supabase/ssr': { createServerClient: () => client },
        '@/lib/auth/employeeAccessError': accessErrors,
        '@/lib/auth/sessionTimeout': { checkStaffSession: async () => ({ status: 200 }) },
        '@/lib/rate-limit': { pruneExpiredRateLimitEntries() {}, checkRateLimit: () => ({ allowed: true, remaining: 10, resetAt: Date.now() + 1000 }) },
        '@/lib/supabase/admin': { createSupabaseAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: staff }) }) }) }) }) },
    }).proxy;
    const page = (path, method = 'GET') => ({ method, url: `https://example.test${path}`, nextUrl: new URL(`https://example.test${path}`), headers: new Headers(), cookies: { getAll: () => [] } });
    user = null; assert.equal((await proxy(page('/api/employee/profile'))).status, 401);
    assert.equal((await proxy(page('/EmployeePage/Requests'))).destination, 'https://example.test/EmployeePage/Login');
    user = { id }; profile = null; staff = { role: 'Admin', status: 'Active' };
    assert.equal((await proxy(page('/api/employee/profile'))).status, 403);
    profile = { id }; staff = null;
    assert.equal((await proxy(page('/EmployeePage/Requests'))).status, 200);
    assert.equal((await proxy(page('/api/admin/employees'))).status, 403);
    assert.equal((await proxy(page('/AdminPage/AdminDashboard'))).status, 307);
    assert.equal((await proxy(page('/SecurityPage/SecurityDashboard'))).status, 307);
    const shared = [
        ['/api/admin/incident-responders', 'GET'],
        ['/api/admin/incident-assignments', 'GET'], ['/api/admin/incident-assignments', 'POST'],
        ['/api/admin/incident-updates', 'GET'], ['/api/admin/incident-updates', 'PATCH'],
        ['/api/admin/incident-links', 'GET'],
    ];
    for (const role of ['Security', 'Admin', 'Super Admin']) {
        staff = { role, status: 'Active' };
        for (const [path, method] of shared) {
            assert.equal((await proxy(page(path, method))).status, 200, `${role} ${method} ${path}`);
            assert.equal((await proxy(page(path + '/', method))).status, 200);
        }
    }
    staff = { role: 'Super Admin', status: 'Active' };
    assert.equal((await proxy(page('/AdminPage/AdminDashboard'))).status, 200);
    assert.equal((await proxy(page('/api/admin/employees'))).status, 200);
    staff = { role: 'Security', status: 'Active' };
    for (const [path, method] of [
        ['/api/admin/employees', 'GET'], ['/api/admin/employees', 'POST'],
        ['/api/admin/service-request-assignments', 'POST'], ['/api/admin/incident-links', 'POST'],
        ['/api/admin/incident-responders', 'POST'], ['/api/admin/incident-assignments/extra', 'GET'],
    ]) assert.equal((await proxy(page(path, method))).status, 403, `${method} ${path}`);
    assert.equal((await proxy(page('/AdminPage/AdminDashboard'))).status, 307);
    assert.equal((await proxy(page('/SecurityPage/SecurityDashboard'))).status, 200);
    for (const deniedStaff of [null, { role: 'Security', status: 'Inactive' }, { role: 'Employee', status: 'Active' }]) {
        staff = deniedStaff;
        for (const [path, method] of shared) assert.equal((await proxy(page(path, method))).status, 403);
    }
    user = null;
    for (const [path, method] of shared) assert.equal((await proxy(page(path, method))).status, 401);
    console.log('PASS: employee access and proxy guards, shared Security incident APIs, method/path restrictions, inactive and unauthenticated denial');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
