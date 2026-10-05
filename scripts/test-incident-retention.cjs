/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    vm.runInNewContext(code, { exports, URL, console, require: name => {
        assert.ok(name in dependencies, name);
        return dependencies[name];
    } });
    return exports;
}

async function main() {
    const reporters = load('src/lib/incidentReporter.ts', {});
    let denied = true;
    let touched = 0;
    const auth = { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: {
        schema(source) {
            assert.equal(source, 'public');
            return { from(table) {
                assert.equal(table, 'incident_reports');
                return { update(payload) {
                    touched++;
                    assert.deepEqual(JSON.parse(JSON.stringify(payload)), { retention_hold: true });
                    return { eq: () => ({ select: () => ({ single: async () => ({ data: payload }) }) }) };
                } };
            } };
        },
    } } };
    const next = { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } };
    const route = load('src/app/api/incident-reports/retention/route.ts', {
        'next/server': next, '@/lib/auth/staff': auth,
    });
    const valid = { id: '12345678-1234-1234-1234-123456789012', source: 'public', retention_hold: true };
    assert.equal((await route.GET()).status, 403);
    assert.equal((await route.PATCH({ json: async () => valid })).status, 403);
    assert.equal(touched, 0);
    denied = false;
    for (const body of [null, {}, { ...valid, source: 'incident_reports' }, { ...valid, retention_hold: 'true' }, { ...valid, id: 'bad' }]) {
        assert.equal((await route.PATCH({ json: async () => body })).status, 400);
    }
    assert.equal((await route.PATCH({ json: async () => { throw new Error(); } })).status, 400);
    assert.equal(touched, 0);
    assert.equal((await route.PATCH({ json: async () => valid })).status, 200);
    assert.equal(touched, 1);
    let policyWrites = 0;
    let policyDenied = true;
    const policyRoute = load('src/app/api/incident-reports/retention/policy/route.ts', {
        'next/server': next,
        '@/lib/auth/staff': { requireStaff: async () => policyDenied ? { response: { status: 403 } } : { supabase: {
            rpc: async (name, args) => {
                assert.equal(name, 'set_incident_report_retention_years');
                policyWrites++;
                return { data: { retention_years: args.p_years } };
            },
        } } },
    });
    assert.equal((await policyRoute.PATCH({ json: async () => ({ retention_years: 2 }) })).status, 403);
    policyDenied = false;
    for (const years of [0, -1, 11, 1.5, '2', null, undefined]) {
        assert.equal((await policyRoute.PATCH({ json: async () => ({ retention_years: years }) })).status, 400);
    }
    assert.equal((await policyRoute.PATCH({ json: async () => { throw new Error(); } })).status, 400);
    assert.equal(policyWrites, 0);
    for (const years of [1, 2, 10]) {
        const result = await policyRoute.PATCH({ json: async () => ({ retention_years: years }) });
        assert.equal(result.status, 200);
        assert.equal(result.body.policy.retention_years, years);
    }
    assert.equal(policyWrites, 3);
    let reporterLookups = 0;
    const list = load('src/app/api/incident-reports/route.ts', {
        'next/server': next, '@/lib/auth/staff': { requireStaff: async () => ({ response: { status: 403 } }) },
        '@/lib/incidentReporter': { resolveReporterLabels: async () => { reporterLookups++; throw new Error('Unauthorized lookup'); } },
    });
    assert.equal((await list.GET({ url: 'https://example.test/api/incident-reports?archived=true' })).status, 403);
    assert.equal(reporterLookups, 0);
    let selectedFilter;
    let requestedRoles;
    const listWithData = load('src/app/api/incident-reports/route.ts', {
        'next/server': next,
        '@/lib/incidentReporter': reporters,
        '@/lib/auth/staff': { requireStaff: async roles => {
            requestedRoles = Array.from(roles);
            const query = {
                select: () => query,
                is: (column, value) => { selectedFilter = [column, 'is', value]; return query; },
                not: (column, operator, value) => { selectedFilter = [column, `not ${operator}`, value]; return query; },
                order: async () => ({ data: [], error: null }),
            };
            return { supabase: { from: table => { assert.equal(table, 'incident_reports'); return query; } } };
        } },
    });
    assert.equal((await listWithData.GET({ url: 'https://example.test/api/incident-reports' })).status, 200);
    assert.deepEqual(requestedRoles, ['Admin', 'Security']);
    assert.deepEqual(selectedFilter, ['archived_at', 'is', null]);
    assert.equal((await listWithData.GET({ url: 'https://example.test/api/incident-reports?archived=true' })).status, 200);
    assert.deepEqual(requestedRoles, ['Admin']);
    assert.deepEqual(selectedFilter, ['archived_at', 'not is', null]);
    const accessHelpers = load('src/lib/incidentArchiveAccess.ts', { 'next/server': next });
    let row = { id: valid.id, archived_at: '2026-10-04T00:00:00Z' };
    const db = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }) }) };
    assert.equal((await accessHelpers.checkIncidentArchiveAccess(db, valid.id, 'Security')).status, 403);
    assert.equal(await accessHelpers.checkIncidentArchiveAccess(db, valid.id, 'Admin'), null);
    row = { id: valid.id, archived_at: null };
    assert.equal(await accessHelpers.checkIncidentArchiveAccess(db, valid.id, 'Security'), null);
    row = null;
    assert.equal((await accessHelpers.checkIncidentArchiveAccess(db, valid.id, 'Admin')).status, 404);
    console.log('PASS: archive and hold authorization, scoped hold updates, policy authorization and duration validation');
}
main().catch(error => { console.error(error); process.exitCode = 1; });

