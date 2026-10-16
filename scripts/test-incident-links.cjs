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
    const first = '00000000-0000-4000-8000-000000000001', second = '00000000-0000-4000-8000-000000000002';
    const employees = load('src/lib/employees.ts');
    const links = load('src/lib/incidentLinks.ts', { '@/lib/employees': employees });
    const report = { id: first, incident_code: 'IR-1', incident_type: 'Noise complaint', location: 'Clubhouse', occurred_at: '2026-10-16T14:00:00Z', description: 'Loud party music near clubhouse' };
    const other = { ...report, id: second, location: ' CLUBHOUSE! ', occurred_at: '2026-10-16T14:15:00Z', description: 'Loud party speakers near clubhouse' };
    assert.equal(links.duplicateReasons(report, other).length, 4);
    assert.equal(links.duplicateReasons(report, { ...other, occurred_at: '2026-10-17T14:15:00Z' }).length, 0);
    assert.equal(links.duplicateReasons(report, { ...other, location: 'Gate 3' }).length, 0);
    assert.equal(links.duplicateReasons(report, { ...other, incident_type: 'Fire' }).length, 0);
    assert.equal(links.duplicateReasons(report, { ...other, occurred_at: 'invalid' }).length, 0);
    assert.equal(links.duplicateReasons({ ...report, location_coordinates: '14.7000,121.0900' }, { ...other, location: 'Nearby house', location_coordinates: '14.7001,121.0901' }).length, 4);
    assert.equal(links.duplicateReasons({ ...report, location: '', location_coordinates: ',' }, { ...other, location: '', location_coordinates: ',' }).length, 0);
    const body = { incident_id: first, primary_id: second, action: 'link', reason: 'Same party confirmed', expected_primary_id: null };
    for (const invalid of [null, {}, { ...body, primary_id: first }, { ...body, action: 'merge' }, { ...body, reason: '' }, { ...body, expected_primary_id: undefined }]) assert.throws(() => links.parseIncidentLink(invalid));
    let denied = true, calls = 0, rpcError = null;
    const route = load('src/app/api/admin/incident-links/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
        '@/lib/employees': employees, '@/lib/incidentLinks': links,
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: { rpc: async (name, args) => {
            calls++; assert.equal(name, 'manage_incident_link'); assert.equal(args.p_incident_id, first); assert.equal(args.p_primary_id, second);
            return { data: {}, error: rpcError };
        } } } },
    });
    assert.equal((await route.GET({})).status, 403); assert.equal((await route.POST({})).status, 403); assert.equal(calls, 0);
    denied = false;
    assert.equal((await route.POST({ json: async () => ({}) })).status, 400);
    assert.equal((await route.POST({ json: async () => body })).status, 200);
    rpcError = { code: '40001', message: 'Link changed' };
    assert.equal((await route.POST({ json: async () => body })).status, 409);
    rpcError = { code: 'PGRST202', message: 'Missing migration' };
    assert.equal((await route.POST({ json: async () => body })).status, 503);
    console.log('PASS: duplicate suggestions, location/time boundaries, manual link validation, Admin API authorization and stale decisions');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
