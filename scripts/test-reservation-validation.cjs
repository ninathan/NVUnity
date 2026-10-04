// Run with: node scripts/test-reservation-validation.cjs
/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS test runner. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}) {
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, { exports, console, require(name) {
        if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
    } });
    return exports;
}

async function main() {
    const helpers = load('src/lib/reservationValidation.ts');
    for (const name of ['Juan Dela Cruz', 'José Peña', 'Jose\u0301', "Anne-Marie O’Neill", "O'Brien", '李明', 'Juan Dela Cruz Jr.']) {
        assert.equal(helpers.validateReservationName(name), '', name);
    }
    for (const name of ['@', 'Juan@Cruz', 'Juan123', '123', '...', '   ', null, 123, {}]) {
        assert.notEqual(helpers.validateReservationName(name), '', String(name));
    }
    for (const phone of ['', null, undefined, '09123456789', '+63 912 345 6789', '(02) 8123-4567']) {
        assert.equal(helpers.validateReservationPhone(phone), '', String(phone));
    }
    for (const phone of ['@', '0912@3456789', '0912abc5678', '123', '+6391234567890123', '09+123456789', 9123456789, {}]) {
        assert.notEqual(helpers.validateReservationPhone(phone), '', String(phone));
    }
    let databaseTouched = false;
    const { POST } = load('src/app/api/reservations/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
        crypto: require('node:crypto'),
        '@/lib/reservationValidation': helpers,
        '@/lib/bookingAvailability': {},
        '@/lib/supabase/admin': { createSupabaseAdminClient() { databaseTouched = true; throw new Error('Database must not be reached'); } },
        '@/lib/notifications/sendNotificationEmail': {},
        '@/lib/auth/staff': {},
        '@/lib/visitorPayment': {},
    });
    for (const body of [{ fullName: '@' }, { fullName: 'Juan Cruz', phone: '@' }, { fullName: 123 }, { fullName: 'Juan Cruz', phone: 123 }]) {
        const result = await POST({ json: async () => body });
        assert.equal(result.status, 400);
        assert.ok(result.body.error);
    }
    assert.equal(databaseTouched, false);
    console.log('PASS: names, phone numbers, and API rejection before database access');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
