/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
    }).outputText;
    vm.runInNewContext(code, { exports, console, require: name => {
        assert.ok(name in dependencies, `Unexpected import: ${name}`); return dependencies[name];
    } });
    return exports;
}
const employees = load('src/lib/employees.ts');
const valid = { full_name: 'Contractor', employee_type: 'External Contractor', employment_status: 'Active',
    work_phone: '+639123456789', work_email: 'contractor@example.test', specializations: ['Plumbing'],
    working_hours: [{ iso_weekday: 1, start_time: '08:00', end_time: '17:00' }], unavailable_periods: [] };
const uid = '00000000-0000-4000-8000-000000000001';
async function main() {
    for (const value of [null, [], {}, { ...valid, full_name: 1 }, { ...valid, employee_type: 'Admin' },
        { ...valid, employment_status: 'unknown' }, { ...valid, work_email: 'bad' }, { ...valid, work_phone: 'bad' },
        { ...valid, auth_user_id: 'invalid' }, { ...valid, specializations: [] }, { ...valid, specializations: [null] },
        { ...valid, working_hours: [null] }, { ...valid, working_hours: [...valid.working_hours, ...valid.working_hours] },
        { ...valid, working_hours: [{ iso_weekday: 1, start_time: '17:00', end_time: '08:00' }] },
        { ...valid, unavailable_periods: [{ starts_at: '2030-01-01', ends_at: '2030-01-02' }] },
        { ...valid, availability_override: 'Available' }]) assert.throws(() => employees.parseEmployeeInput(value));
    assert.equal(employees.parseEmployeeInput({ ...valid, specializations: ['Plumbing', 'plumbing'] }).specializations.length, 1);
    let denied = true, saves = 0, creates = 0, deletes = 0, linkedRole = 'Resident', rpcError = null, lastPayload;
    const client = {
        from(table) { return { select() { return {
            limit: async () => ({ data: [] }),
            eq() { return { then(resolve) { resolve({ data: [{ role: linkedRole }] }); },
                single: async () => ({ data: { auth_user_id: uid } }) }; },
        }; } }; },
        auth: { admin: {
            createUser: async input => { creates++; assert.equal(input.user_metadata.role, undefined); return { data: { user: { id: uid } } }; },
            getUserById: async () => ({ data: { user: { id: uid } } }),
            deleteUser: async () => { deletes++; return {}; },
        } },
        rpc: async (name, args) => { assert.equal(name, 'save_employee'); saves++; lastPayload = args; return { data: rpcError ? null : uid, error: rpcError }; },
    };
    const route = load('src/app/api/admin/employees/route.ts', {
        '@/lib/employees': employees,
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: client } },
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    });
    const request = body => ({ json: async () => body });
    for (const method of ['GET', 'POST', 'PATCH']) assert.equal((await route[method]({})).status, 403);
    assert.equal(saves, 0);
    denied = false;
    assert.equal((await route.POST({ json: async () => { throw Error('Malformed JSON'); } })).status, 400);
    assert.equal((await route.POST(request(valid))).status, 201);
    assert.equal(creates, 0, 'Contractors must not receive login accounts');
    assert.equal(lastPayload.p_employee.auth_user_id, null);
    assert.equal((await route.POST(request({ ...valid, employee_type: 'In-House Employee', password: 'Abc123!' }))).status, 400);
    assert.equal(creates, 0);
    assert.equal((await route.POST(request({ ...valid, employee_type: 'In-House Employee', password: 'Abcd123!' }))).status, 201);
    assert.equal(creates, 1);
    assert.equal(lastPayload.p_employee.auth_user_id, uid);
    assert.equal(lastPayload.p_employee.password, undefined, 'Never persist a password in employee JSON');
    rpcError = { code: '23505', message: 'duplicate' };
    assert.equal((await route.POST(request({ ...valid, employee_type: 'In-House Employee', password: 'long-test-password' }))).status, 400);
    assert.equal(deletes, 1, 'Failed profile save cleans up only the newly created login');
    rpcError = null;
    linkedRole = 'Admin';
    assert.equal((await route.POST(request({ ...valid, auth_user_id: uid }))).status, 400);
    assert.equal(deletes, 1, 'Never delete an existing linked account');
    assert.equal((await route.PATCH(request({ ...valid, id: uid }))).status, 400);
    rpcError = { code: '40001', message: 'Reload before saving' };
    assert.equal((await route.PATCH(request({ ...valid, id: uid, updated_at: '2030-01-01T00:00:00Z', auth_user_id: null }))).status, 409);
    assert.equal(lastPayload.p_employee.auth_user_id, uid, 'Editing preserves the existing Auth link');
    rpcError = null;
    assert.equal((await route.PATCH(request({ ...valid, id: uid, updated_at: '2030-01-01T00:00:00Z', employment_status: 'Inactive' }))).status, 200);
    assert.equal(lastPayload.p_employee.employment_status, 'Inactive');
    console.log('PASS: employee validation, authorization, contractor creation, Auth linking/cleanup, stale updates and deactivation');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
