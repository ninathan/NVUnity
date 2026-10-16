/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS test runner. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    vm.runInNewContext(code, { exports, console, Error, require(name) {
        assert.ok(name in dependencies, name);
        return dependencies[name];
    } });
    return exports;
}

async function main() {
    const dates = load('src/lib/bookingAvailability.ts');
    const now = new Date('2026-10-13T16:00:00Z'); // Midnight in Manila, still Oct 13 in UTC.
    assert.equal(dates.getTodayDateInputValue(now), '2026-10-14');
    assert.equal(dates.getTodayDateInputValue(new Date('2026-10-13T15:59:59Z')), '2026-10-13');
    for (const facility of ['Multipurpose Hall', 'Second Floor Clubhouse']) {
        assert.equal(dates.getMinimumBookingDate(facility, now), '2026-10-15');
        assert.match(dates.validateBookingDate(facility, '2026-10-14', now), /same-day/);
        assert.equal(dates.validateBookingDate(facility, '2026-10-15', now), '');
        assert.equal(dates.getMinimumBookingDate(facility, new Date('2026-12-31T12:00:00Z')), '2027-01-01');
        assert.equal(dates.getMinimumBookingDate(facility, new Date('2028-02-28T12:00:00Z')), '2028-02-29');
    }
    assert.equal(dates.getMinimumBookingDate('Basketball Court', now), '2026-10-14');
    assert.equal(dates.validateBookingDate('Basketball Court', '2026-10-14', now), '');
    for (const facility of ['Basketball Court', 'Multipurpose Hall', 'Second Floor Clubhouse']) {
        for (const date of ['2026-10-13', '2026-02-30', 'bad-date', '2026-1-15']) {
            assert.notEqual(dates.validateBookingDate(facility, date, now), '');
        }
    }

    let databaseTouched = false;
    const { POST } = load('src/app/api/reservations/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
        crypto: require('node:crypto'),
        '@/lib/reservationValidation': load('src/lib/reservationValidation.ts'),
        '@/lib/bookingAvailability': { ...dates, validateBookingDate: (facility, date) => dates.validateBookingDate(facility, date, now) },
        '@/lib/supabase/admin': { createSupabaseAdminClient() {
            databaseTouched = true;
            throw new Error('Reached database after date validation');
        } },
        '@/lib/notifications/sendNotificationEmail': {},
        '@/lib/auth/staff': {},
        '@/lib/visitorPayment': {},
    });
    for (const reservationType of ['Resident', 'Visitor']) {
        for (const facilityName of ['Basketball Court', 'Multipurpose Hall', 'Second Floor Clubhouse']) {
            for (const reservationDate of ['2026-10-13', '2026-10-14', '2026-10-15', '2026-02-30']) {
                databaseTouched = false;
                const result = await POST({ json: async () => ({
                    reservationType, facilityName, reservationDate,
                    fullName: 'Juan Cruz', email: 'juan@example.com', unitNumber: 'Unit 1',
                    reservationTime: '09:00 AM', reservationEndTime: '10:00 AM', purpose: 'Event',
                }) });
                const allowed = reservationDate === '2026-10-15' || (facilityName === 'Basketball Court' && reservationDate === '2026-10-14');
                assert.equal(databaseTouched, allowed, `${reservationType}: ${facilityName} ${reservationDate}`);
                if (!allowed) assert.equal(result.status, 400);
                else assert.equal(result.body.error, 'Reached database after date validation');
            }
        }
    }
    console.log('PASS: facility date rules, Manila midnight, calendar boundaries, and API enforcement for residents and visitors');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
