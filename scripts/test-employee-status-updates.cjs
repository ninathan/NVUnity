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
    const id = '00000000-0000-4000-8000-000000000001';
    const employees = load('src/lib/employees.ts');
    const validation = load('src/lib/employeeStatusUpdates.ts', { '@/lib/employees': employees });
    const payload = { request_id: id, source: 'public', status: 'Completed', note: 'Work is complete.' };
    for (const value of [null, {}, { ...payload, status: 'Cancelled' }, { ...payload, source: 'other' }, { ...payload, note: '' }, { ...payload, note: 'x'.repeat(2001) }]) assert.throws(() => validation.parseEmployeeStatusUpdate(value));
    for (const value of [null, {}, { id, approve: 'yes' }, { id, approve: false }, { id, approve: true, note: 12 }]) assert.throws(() => validation.parseStatusReview(value));
    assert.equal(validation.parseStatusReview({ id, approve: false, note: ' Needs more work ' }).p_note, 'Needs more work');
    assert.throws(() => validation.parseEmployeeStatusUpdate({ ...payload, evidence_paths: ['a','b','c','d'] }));
    const evidence = load('src/lib/workEvidence.ts');
    assert.equal(evidence.evidenceExtension(new Uint8Array([255,216,255])), 'jpg');
    assert.equal(evidence.evidenceExtension(new Uint8Array([1,2,3])), null);
    let denied = true, calls = 0, rpcError = null;
    const next = { NextResponse: { json: (body, opts) => ({ body, status: opts?.status || 200 }) } };
    const access = async () => denied ? { response: { status: 403 } } : { profile: { id }, supabase: {
        rpc: async (name, args) => { calls++; assert.equal(args.employee_id, undefined); return { data: name === 'record_employee_work' ? id : { approved: true }, error: rpcError }; },
    } };
    const dependencies = { '@/lib/workEvidence': load('src/lib/workEvidence.ts'), 'next/server': next, '@/lib/employees': employees, '@/lib/employeeStatusUpdates': validation,
        '@/lib/statusUpdateResponse': load('src/lib/statusUpdateResponse.ts', { 'next/server': next }) };
    const employee = load('src/app/api/employee/status-updates/route.ts', { ...dependencies, '@/lib/auth/employee': { requireEmployee: access } });
    const admin = load('src/app/api/admin/employee-status-updates/route.ts', { ...dependencies, '@/lib/auth/staff': { requireStaff: access } });
    for (const action of [() => employee.POST({}), () => employee.GET({}), () => admin.GET(), () => admin.PATCH({})]) assert.equal((await action()).status, 403);
    assert.equal(calls, 0); denied = false;
    assert.equal((await employee.POST({ json: async () => ({ ...payload, note: '' }) })).status, 400);
    assert.equal(calls, 0);
    assert.equal((await employee.POST({ json: async () => payload })).status, 201);
    assert.equal((await admin.PATCH({ json: async () => ({ id, approve: true }) })).status, 200);
    assert.equal((await admin.PATCH({ json: async () => ({ id, approve: false }) })).status, 400);
    rpcError = { code: '23505', message: 'duplicate' };
    assert.equal((await employee.POST({ json: async () => payload })).status, 409);
    rpcError = { code: '40001', message: 'stale review' };
    assert.equal((await admin.PATCH({ json: async () => ({ id, approve: true }) })).status, 409);
    console.log('PASS: status update validation, employee/admin API authorization, review reasons, pending duplicates and stale-review handling');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
