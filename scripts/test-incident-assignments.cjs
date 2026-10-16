/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
    vm.runInNewContext(code, { exports, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
async function main() {
    const id = '00000000-0000-4000-8000-000000000001';
    const employees = load('src/lib/employees.ts');
    const validation = load('src/lib/incidentResponders.ts', { '@/lib/employees': employees });
    const body = { incident_id: id, employee_id: id, expected_assignment_id: null, note: ' Respond now ' };
    assert.equal(validation.isIncidentResponder({ specializations: [' incident RESPONDER '] }), true);
    assert.equal(validation.isIncidentResponder({ specializations: ['Plumbing'] }), false);
    for (const invalid of [null, {}, { ...body, incident_id: 'bad' }, { ...body, employee_id: undefined }, { ...body, expected_assignment_id: 'bad' }, { ...body, note: 'a'.repeat(2001) }]) assert.throws(() => validation.parseIncidentAssignment(invalid));
    assert.equal(validation.parseIncidentAssignment(body).p_note, 'Respond now');
    assert.equal(validation.parseIncidentAssignment({ ...body, employee_id: null }).p_employee_id, null);
    let denied = true, calls = 0, rpcError = null;
    const route = load('src/app/api/admin/incident-assignments/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
        '@/lib/employees': employees, '@/lib/incidentResponders': validation,
        '@/lib/auth/staff': { requireStaff: async roles => { assert.equal(JSON.stringify(roles), JSON.stringify(['Admin', 'Security'])); return denied ? { response: { status: 403 } } : { supabase: { rpc: async (name, args) => {
            calls++; assert.equal(name, 'assign_incident_responder'); assert.equal(args.p_expected_assignment_id, null);
            return { data: id, error: rpcError };
        } } }; } },
    });
    assert.equal((await route.GET({})).status, 403);
    assert.equal((await route.POST({})).status, 403);
    assert.equal(calls, 0); denied = false;
    assert.equal((await route.GET({ nextUrl: { searchParams: new URLSearchParams('incident_id=bad') } })).status, 400);
    assert.equal((await route.POST({ json: async () => ({}) })).status, 400);
    assert.equal((await route.POST({ json: async () => body })).status, 200);
    rpcError = { code: '40001', message: 'Assignment changed' };
    assert.equal((await route.POST({ json: async () => body })).status, 409);
    rpcError = { code: 'PGRST202', message: 'Missing RPC' };
    assert.equal((await route.POST({ json: async () => body })).status, 503);
    let employeeDenied = true, employeeError = null, employeeRows = [];
    const employeeRoute = load('src/app/api/employee/incidents/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
        '@/lib/employees': employees, '@/lib/employeeIncidents': load('src/lib/employeeIncidents.ts'),
        '@/lib/auth/employee': { requireEmployee: async () => employeeDenied ? { response: { status: 403 } } : { supabase: { rpc: async (name, args) => {
            assert.equal(name, 'get_employee_incidents'); assert.equal(args.p_employee_id, undefined);
            return { data: employeeRows, error: employeeError };
        } } } },
    });
    const employeeRequest = query => ({ nextUrl: { searchParams: new URLSearchParams(query) } });
    assert.equal((await employeeRoute.GET({})).status,403);
    employeeDenied=false;
    assert.equal((await employeeRoute.GET(employeeRequest('id=bad'))).status,400);
    assert.equal((await employeeRoute.GET(employeeRequest(`id=${id}`))).status,404);
    employeeRows=[{ id }];
    assert.equal((await employeeRoute.GET(employeeRequest(`id=${id}`))).status,200);
    employeeError={ code:'42501' };
    assert.equal((await employeeRoute.GET(employeeRequest(''))).status,403);
    employeeError={ code:'PGRST202' };
    assert.equal((await employeeRoute.GET(employeeRequest(''))).status,503);
    console.log('PASS: responder eligibility, assignment validation, admin API authorization, stale assignment missing migration errors and employee incident API access');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
