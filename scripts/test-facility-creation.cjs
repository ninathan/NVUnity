/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function main() {
    let denied = 401;
    let databaseError = null;
    const inserts = [];
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync('src/app/api/admin/facilities/route.ts', 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const dependencies = {
        'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } },
        '@/lib/auth/staff': { requireStaff: async roles => {
            assert.deepEqual(Array.from(roles), ['Admin']);
            if (denied) return { response: { status: denied } };
            return { supabase: { from: table => {
                assert.equal(table, 'occupancy_devices');
                return { insert: payload => {
                    inserts.push(payload);
                    return { select: () => ({ single: async () => ({
                        data: databaseError ? null : { id: 'facility-1', ...payload }, error: databaseError,
                    }) }) };
                } };
            } } };
        } },
    };
    vm.runInNewContext(code, { exports, console: { error() {} }, require: name => {
        assert.ok(name in dependencies, name);
        return dependencies[name];
    } });
    const request = body => ({ json: async () => body });
    const valid = { facility_name: '  Community Gym  ', device_id: ' esp32-gym-01 ' };
    assert.equal((await exports.POST(request(valid))).status, 401);
    denied = 403;
    assert.equal((await exports.POST(request(valid))).status, 403);
    assert.equal(inserts.length, 0);
    denied = 0;
    for (const body of [null, [], {}, { ...valid, facility_name: ' ' }, { ...valid, facility_name: 'x'.repeat(121) },
        { ...valid, device_id: 'bad id' }, { ...valid, device_id: 12 }, { ...valid, device_id: 'x'.repeat(101) }]) {
        assert.equal((await exports.POST(request(body))).status, 400);
    }
    assert.equal((await exports.POST({ json: async () => { throw Error('invalid JSON'); } })).status, 400);
    assert.equal(inserts.length, 0);
    const result = await exports.POST(request({ ...valid, status: 'online', state: 'occupied', api_key: 'ignored' }));
    assert.equal(result.status, 201);
    assert.equal(result.body.facility.id, 'facility-1');
    assert.deepEqual(JSON.parse(JSON.stringify(inserts[0])), {
        facility_name: 'Community Gym', device_id: 'esp32-gym-01', state: 'pending', status: 'offline',
    });
    databaseError = { code: '23505' };
    assert.equal((await exports.POST(request(valid))).status, 409);
    databaseError = { code: 'XX000', message: 'private database details' };
    const failure = await exports.POST(request(valid));
    assert.equal(failure.status, 500);
    assert.ok(!failure.body.error.includes('private database details'));
    console.log('PASS: admin-only access, input validation, pending facility creation, duplicate device IDs, and database errors');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
