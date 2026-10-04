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
    vm.runInNewContext(code, { exports, URL, console, require(name) {
        assert.ok(name in dependencies, name);
        return dependencies[name];
    } });
    return exports;
}

async function main() {
    const next = { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } };
    let denied = true, calls = 0, filters = [], row = null;
    const db = {
        rpc: async (name, args) => { calls++; return { data: { retention_years: args.p_years, ...args } }; },
        from() {
            calls++;
            const query = {
                select: () => query, eq: () => query, order: () => query,
                insert: () => query,
                is: (field, value) => { filters.push([field, 'is', value]); return query; },
                not: (field, op, value) => { filters.push([field, `not ${op}`, value]); return query; },
                maybeSingle: async () => ({ data: row }),
                then: resolve => resolve({ data: [] }),
            };
            return query;
        },
    };
    const dependencies = {
        'next/server': next,
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: db } },
        '@/lib/supabase/admin': { createSupabaseAdminClient: () => db },
        crypto: {}, '@/lib/reservationValidation': {}, '@/lib/bookingAvailability': {}, '@/lib/notifications/sendNotificationEmail': {},
        '@/lib/visitorPayment': load('src/lib/visitorPayment.ts', {}),
    };
    const policy = load('src/app/api/reservations/retention/policy/route.ts', dependencies);
    const review = load('src/app/api/reservations/retention/route.ts', dependencies);
    const list = load('src/app/api/reservations/route.ts', dependencies);
    const detail = load('src/app/api/reservations/[code]/route.ts', dependencies);
    const proof = load('src/app/api/reservations/[code]/proof/route.ts', dependencies);
    const validate = load('src/app/api/reservations/[code]/validate/route.ts', dependencies);
    const id = '12345678-1234-4234-8234-123456789012';
    const send = (route, body) => route.PATCH({ json: async () => body });
    assert.equal((await send(policy, { retention_years: 3 })).status, 403);
    assert.equal((await send(review, { id, field: 'retention_hold', value: true })).status, 403);
    assert.equal((await list.GET({ url: 'https://example.test/api/reservations?archived=true' })).status, 403);
    assert.equal(calls, 0);
    denied = false;
    for (const years of [0, 11, 1.5, '3', null, undefined]) assert.equal((await send(policy, { retention_years: years })).status, 400);
    for (const body of [null, {}, { id, field: 'status', value: true }, { id, field: 'retention_hold', value: 'true' }, { id: 'bad', field: 'retention_hold', value: true }]) {
        assert.equal((await send(review, body)).status, 400);
    }
    assert.equal(calls, 0);
    assert.equal((await send(policy, { retention_years: 3 })).body.policy.retention_years, 3);
    for (const field of ['retention_hold', 'financial_settled']) {
        const result = await send(review, { id, field, value: true });
        assert.equal(result.status, 200); assert.equal(result.body.p_field, field);
    }
    filters = [];
    await list.GET({ url: 'https://example.test/api/reservations' });
    assert.deepEqual(filters, [['archived_at', 'is', null]]);
    filters = [];
    await list.GET({ url: 'https://example.test/api/reservations?archived=true' });
    assert.deepEqual(filters, [['archived_at', 'not is', null]]);
    row = { id, archived_at: '2026-10-04T00:00:00Z', proof_of_payment_uri: 'https://example.test/proof.jpg' };
    const context = { params: Promise.resolve({ code: 'RF-test' }) };
    denied = true;
    assert.equal((await detail.GET({}, context)).status, 403);
    assert.equal((await proof.GET({}, context)).status, 403);
    denied = false;
    assert.equal((await detail.GET({}, context)).status, 200);
    assert.equal((await proof.GET({}, context)).status, 200);
    row = null; filters = [];
    assert.equal((await validate.POST({}, context)).status, 404);
    assert.deepEqual(filters, [['archived_at', 'is', null]]);
    console.log('PASS: booking archive access, list filtering, public detail/proof restrictions, QR exclusion, policy validation and review permissions');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
