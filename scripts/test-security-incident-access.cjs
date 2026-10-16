/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText,
        { exports, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
(async () => {
    let role = 'Security', active = true, evidenceCalls = 0, rpcCalls = 0;
    const next = { NextResponse: { json: (body, opts) => ({ body, status: opts?.status || 200 }) } };
    const query = table => {
        const q = { select(fields) {
            if (table === 'employees') {
                assert.ok(!fields.includes('*')); assert.ok(!fields.includes('auth_user_id')); assert.ok(!fields.includes('notes'));
            }
            return q;
        }, order() { return q; }, eq() { return q; }, in() { return q; }, range() { return q; },
        then(resolve) { return Promise.resolve({ data: table === 'employees' ? [
            { id: 'responder', full_name: 'Responder', employee_specialization_links: [{ employee_specializations: { name: 'Incident Responder' } }], employee_working_hours: [] },
            { id: 'plumber', full_name: 'Plumber', employee_specialization_links: [{ employee_specializations: { name: 'Plumbing' } }], employee_working_hours: [] },
        ] : table === 'employee_availability' ? [{ employee_id: 'responder', availability: 'Available', active_assignments: 2 }] : [{ id: 'update', evidence_paths: ['photo'] }] }).then(resolve); } };
        return q;
    };
    const staff = { requireStaff: async roles => roles.includes(role) && active ? { actor: { role }, supabase: { from: query, rpc: async () => { rpcCalls++; return { data: {} }; } } } : { response: { status: 403 } } };
    const dependencies = { 'next/server': next, '@/lib/auth/staff': staff, '@/lib/employees': { uuidPattern: /^[a-f0-9-]{36}$/ },
        '@/lib/workEvidence': { withEvidence: async (_, updates) => { evidenceCalls++; return updates; } },
        '@/lib/employeeStatusUpdates': { parseStatusReview: body => body }, '@/lib/statusUpdateResponse': { statusUpdateError: () => ({ status: 400 }) } };
    const directory = load('src/app/api/admin/incident-responders/route.ts', dependencies);
    const updates = load('src/app/api/admin/incident-updates/route.ts', dependencies);
    const request = { nextUrl: { searchParams: new URLSearchParams() } };
    for (const allowed of ['Admin', 'Security']) {
        role = allowed;
        const response = await directory.GET(); assert.equal(response.status, 200); assert.equal(response.body.employees.length, 1);
        assert.equal(response.body.employees[0].id, 'responder'); assert.equal(response.body.employees[0].active_assignments, 2);
        assert.equal((await updates.GET(request)).status, 200);
        assert.equal((await updates.PATCH({ json: async () => ({ p_approve: false }) })).status, 200);
        assert.equal((await updates.PATCH({ json: async () => ({ p_approve: true }) })).status, 400);
    }
    assert.equal(evidenceCalls, 2); assert.equal(rpcCalls, 2);
    for (const denied of ['Employee', 'Resident', 'Security']) {
        role = denied; active = denied !== 'Security';
        assert.equal((await directory.GET()).status, 403);
        assert.equal((await updates.GET(request)).status, 403);
        assert.equal((await updates.PATCH({})).status, 403);
    }
    assert.equal(evidenceCalls, 2); assert.equal(rpcCalls, 2);
    console.log('PASS: Admin/Security dispatch directory and update access, limited projection, role denials, inactive denial, evidence and resolution-form requirement');
})().catch(error => { console.error(error); process.exitCode = 1; });
