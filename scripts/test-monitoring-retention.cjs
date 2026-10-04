/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    vm.runInNewContext(code, { exports, URL, console, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
async function main() {
    let denied = true, calls = [], filters = [], ranges = [], orders = [], eventsError = false, policyError = false;
    const next = { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } };
    const client = {
        rpc: async (name, args) => { calls.push(name); return { data: { retention_years: args?.p_years }, error: policyError ? { message: "unavailable" } : null }; },
        from(table) {
            calls.push(table);
            let payload;
            const query = {
                select: () => query, eq: () => query, limit: () => query,
                order: (field, options) => { orders.push([table, field, options.ascending]); return query; },
                range: (start, end) => { ranges.push([table, start, end]); return query; },
                is: (field, value) => { filters.push([table, field, 'is', value]); return query; },
                not: (field, op, value) => { filters.push([table, field, `not ${op}`, value]); return query; },
                update: value => { payload = value; return query; },
                single: async () => ({ data: { id: 42, ...payload } }),
                then: resolve => resolve({
                    data: table === 'occupancy_devices' ? [{ id: 'sensor', device_id: 'PIR1', facility_name: 'Hall', state: 'occupied', status: 'online', last_seen: new Date().toISOString(), trigger_count: 73 }] : [],
                    count: table === 'occupancy_events' ? 25 : null,
                    error: table === 'occupancy_events' && eventsError ? { message: 'missing archived_at' } : null,
                }),
            };
            return query;
        },
    };
    const dependencies = {
        'next/server': next,
        '@/lib/supabase/admin': { createSupabaseAdminClient: () => client },
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: client } },
    };
    const vehicle = load('src/app/api/vehicle-monitoring/route.ts', dependencies);
    const policy = load('src/app/api/vehicle-monitoring/retention/policy/route.ts', dependencies);
    const holds = load('src/app/api/vehicle-monitoring/retention/route.ts', dependencies);
    const sensorPolicy = load('src/app/api/occupancy/retention/policy/route.ts', dependencies);
    const sensorRetention = load('src/app/api/occupancy/retention/route.ts', dependencies);
    const occupancy = load('src/app/api/occupancy/route.ts', dependencies);
    const vehicleGet = suffix => vehicle.GET({ nextUrl: new URL(`https://example.test/api/vehicle-monitoring${suffix}`) });
    const eventGet = suffix => occupancy.GET({ url: `https://example.test/api/occupancy${suffix}` });
    assert.equal((await vehicleGet('?archived=true')).status, 403);
    assert.equal((await eventGet('?events_archived=true')).status, 403);
    assert.equal((await policy.PATCH({ json: async () => ({ retention_years: 5 }) })).status, 403);
    assert.equal((await holds.PATCH({ json: async () => ({ id: '42', retention_hold: true }) })).status, 403);
    assert.equal((await sensorRetention.GET()).status, 403);
    assert.equal((await sensorPolicy.PATCH({ json: async () => ({ retention_years: 5 }) })).status, 403);
    assert.equal(calls.length, 0);
    denied = false;
    for (const value of [0, -1, 11, 2.5, '5', null]) assert.equal((await policy.PATCH({ json: async () => ({ retention_years: value }) })).status, 400);
    assert.equal((await policy.PATCH({ json: async () => ({ retention_years: 5 }) })).body.policy.retention_years, 5);
    assert.equal((await holds.PATCH({ json: async () => ({ id: '42', retention_hold: true }) })).body.retention_hold, true);
    assert.equal((await holds.PATCH({ json: async () => ({ id: 'bad id', retention_hold: true }) })).status, 400);
    for (const value of [0, -1, 11, 2.5, '5', null]) assert.equal((await sensorPolicy.PATCH({ json: async () => ({ retention_years: value }) })).status, 400);
    assert.equal((await sensorPolicy.PATCH({ json: async () => { throw new Error('bad JSON'); } })).status, 400);
    for (const value of [1, 5, 10]) assert.equal((await sensorPolicy.PATCH({ json: async () => ({ retention_years: value }) })).body.policy.retention_years, value);
    assert.ok(calls.includes('set_sensor_event_retention_years'));
    assert.equal((await sensorRetention.GET()).status, 200);
    assert.ok(calls.includes('preview_sensor_event_retention'));
    policyError = true;
    assert.equal((await sensorRetention.GET()).status, 503);
    assert.equal((await sensorPolicy.PATCH({ json: async () => ({ retention_years: 3 }) })).status, 503);
    policyError = false;
    filters = [];
    await vehicleGet('');
    assert.deepEqual(filters, [['plate_logs', 'archived_at', 'is', null]]);
    assert.ok(calls.includes('vehicle_plate_registry'));
    filters = [];
    await vehicleGet('?archived=true');
    assert.deepEqual(filters, [['plate_logs', 'archived_at', 'not is', null]]);
    ranges = []; orders = []; filters = [];
    const result = await eventGet('?event_page=2');
    assert.equal(result.status, 200);
    assert.deepEqual(ranges, [['occupancy_events', 10, 19]]);
    assert.deepEqual(filters, [['occupancy_events', 'archived_at', 'is', null]]);
    assert.equal(result.body.events_pagination.total_pages, 3);
    assert.equal(result.body.devices[0].state, 'occupied');
    assert.equal(result.body.devices[0].trigger_count, 73);
    assert.ok(orders.some(([table, field]) => table === 'occupancy_events' && field === 'id'));
    ranges = []; filters = [];
    await eventGet('?events_archived=true&event_page=3');
    assert.deepEqual(ranges, [['occupancy_events', 20, 29]]);
    assert.deepEqual(filters, [['occupancy_events', 'archived_at', 'not is', null]]);
    for (const page of ['0', '-1', '1.5', 'abc', '1000000']) assert.equal((await eventGet(`?event_page=${page}`)).status, 400);
    eventsError = true;
    const partial = await eventGet('');
    assert.equal(partial.status, 200); assert.ok(partial.body.events_error);
    assert.equal(partial.body.devices[0].trigger_count, 73);
    console.log('PASS: five-year policy validation, holds, archive permissions, registry isolation, ten-event database pagination, stable ordering, and live-device preservation on event errors');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
