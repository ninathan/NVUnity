/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
    vm.runInNewContext(code, { exports, console, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
async function main() {
    const employees = load('src/lib/employees.ts');
    const assignment = load('src/lib/serviceRequestAssignment.ts', { '@/lib/employees': employees });
    const id = '00000000-0000-4000-8000-000000000001';
    const valid = { request_id: id, source: 'public', employee_id: id, expected_assignment_id: null };
    for (const payload of [null, {}, { ...valid, source: 'other' }, { ...valid, employee_id: 'bad' },
        { ...valid, expected_assignment_id: undefined }, { ...valid, reason: 'x'.repeat(1001) },
        { ...valid, scheduled_start: '2030-01-01T08:00:00Z' },
        { ...valid, scheduled_start: '2030-01-01', scheduled_end: '2030-01-02' },
        { ...valid, scheduled_start: '2030-01-02T08:00:00Z', scheduled_end: '2030-01-01T08:00:00Z' }]) assert.throws(() => assignment.parseAssignment(payload));
    assert.ok(assignment.matchesSpecialization([' Electrical '], 'electrical'));
    assert.ok(!assignment.matchesSpecialization(['Plumbing'], 'electrical'));
    let denied = true, writes = 0, rpcError = null;
    const route = load('src/app/api/admin/service-request-assignments/route.ts', {
        '@/lib/employees': employees, '@/lib/serviceRequestAssignment': assignment,
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: {
            rpc: async (name, payload) => { assert.equal(name, 'assign_service_request_checked'); assert.equal(payload.p_source, 'public'); writes++; return { data: id, error: rpcError }; },
        } } },
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
    });
    assert.equal((await route.GET({})).status, 403);
    assert.equal((await route.POST({})).status, 403);
    denied = false;
    assert.equal((await route.POST({ json: async () => null })).status, 400);
    assert.equal(writes, 0);
    assert.equal((await route.POST({ json: async () => valid })).status, 200);
    assert.equal((await route.POST({ json: async () => ({ ...valid, employee_id: null }) })).status, 200);
    rpcError = { code: '40001', message: 'Assignment changed' };
    assert.equal((await route.POST({ json: async () => valid })).status, 409);
    rpcError = { code: 'PGRST202', message: 'Missing RPC' };
    assert.equal((await route.POST({ json: async () => valid })).status, 503);
    console.log('PASS: assignment validation, specialization matching, authorization, unassignment, stale updates and migration errors');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
