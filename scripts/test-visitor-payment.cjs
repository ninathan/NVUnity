/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS test runner. */
// Run with: node scripts/test-visitor-payment.cjs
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
    vm.runInNewContext(code, { exports, File, Uint8Array, console: { error() {} }, require(name) {
        if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
    } });
    return exports;
}

async function main() {
    const helpers = load('src/lib/visitorPayment.ts');
    for (const value of ['0', '-1', '@', '1.001', 'Infinity', '1e3', '', null]) assert.throws(() => helpers.parsePaymentAmount(value));
    assert.equal(helpers.parsePaymentAmount('250.50'), 250.5);
    assert.throws(() => helpers.proofExtension(new Uint8Array([60, 104, 116, 109, 108]), 'image/png'));
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(helpers.proofExtension(png, 'image/png'), 'png');

    let denied = false, uploadFails = false, conflict = false, updateError = null, saved, tables, uploads, removes, filters;
    let booking;
    function reset() {
        denied = false; uploadFails = false; conflict = false; updateError = null; saved = undefined; tables = []; uploads = []; removes = []; filters = [];
        booking = { id: 'booking-id', reservation_type: 'Visitor', status: 'Pending', total_price: 1000, downpayment_amount: null, proof_of_payment_uri: 'old.png' };
    }
    const client = {
        from(table) {
            tables.push(table);
            let updating = false;
            const chain = {
                select() { return chain; }, eq(field, value) { if (updating) filters.push([field, value]); return chain; }, neq() { return chain; }, is() { return chain; },
                update(value) { updating = true; saved = value; return chain; },
                async maybeSingle() { return { data: updating ? (conflict ? null : saved) : booking, error: updating ? updateError : null }; },
                async single() { return { data: saved, error: conflict ? { code: 'PGRST116' } : null }; },
            };
            return chain;
        },
        storage: { from(bucket) {
            assert.equal(bucket, 'proof-of-payment');
            return {
                async upload(file) { uploads.push(file); return { error: uploadFails ? new Error('failed') : null }; },
                async remove(files) { removes.push(...files); return { error: null }; },
            };
        } },
    };
    const { PATCH } = load('src/app/api/reservations/[code]/payment/route.ts', {
        crypto: require('node:crypto'),
        'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
        '@/lib/visitorPayment': helpers,
        '@/lib/auth/staff': { requireStaff: async roles => {
            assert.deepEqual(Array.from(roles), ['Admin']);
            return denied ? { response: { status: 403 } } : { supabase: client };
        } },
    });
    async function send(amount = '250', proof) {
        const data = new FormData(); data.set('amount', amount); if (proof) data.set('proof', proof);
        return PATCH({ headers: new Headers(), formData: async () => data }, { params: Promise.resolve({ code: 'RF-test' }) });
    }
    reset(); denied = true; assert.equal((await send()).status, 403); assert.equal(tables.length, 0);
    reset(); booking.reservation_type = 'Resident'; booking.payment_method = 'GCash';
    const residentPartial = await send();
    assert.equal(residentPartial.body.payment.payment_status, 'Partially paid');
    assert.equal(saved.downpayment_amount, 250); assert.equal(saved.payment_method, 'GCash');
    assert(filters.some(([field, value]) => field === 'reservation_type' && value === 'Resident'));
    booking.status = 'Confirmed';
    assert.equal((await send('500')).body.payment.payment_status, 'Partially paid');
    assert.equal((await send('1000', new File([png], 'proof.png', { type: 'image/png' }))).body.payment.payment_status, 'Paid');
    assert(uploads[0].startsWith('resident/booking-id/'));
    reset(); booking.reservation_type = 'Unknown'; assert.equal((await send()).status, 400); assert.equal(saved, undefined);
    reset(); booking.archived_at = '2026-10-04T00:00:00Z'; assert.equal((await send()).status, 409); assert.equal(saved, undefined);
    reset(); booking.status = 'Cancelled'; assert.equal((await send()).status, 409); assert.equal(saved, undefined);
    reset(); assert.equal((await send('1001')).status, 400); assert.equal(saved, undefined);
    reset(); const partial = await send(); assert.equal(partial.body.payment.downpayment_amount, 250);
    assert.equal(saved.payment_status, undefined); assert.equal(saved.proof_of_payment_uri, 'old.png'); assert.equal(saved.status, undefined);
    assert.equal(helpers.visitorPaymentStatus(saved.downpayment_amount, 1000), 'Partially paid');
    assert(tables.every(table => table === 'facility_reservations'));
    reset(); await send('1000', new File([png], 'proof.png', { type: 'image/png' }));
    assert.equal(saved.payment_status, undefined); assert.equal(saved.proof_of_payment_uri, uploads[0]);
    assert.equal(helpers.visitorPaymentStatus(saved.downpayment_amount, 1000), 'Paid');
    assert.equal(helpers.visitorPaymentStatus(null, 1000), 'Not paid');
    reset(); updateError = { code: '23514', message: 'Payment constraint rejected the update.' };
    const rejected = await send(); assert.equal(rejected.status, 400); assert.equal(rejected.body.code, '23514');
    assert(rejected.body.error.includes(updateError.message));
    reset(); uploadFails = true;
    assert.equal((await send('250', new File([png], 'proof.png', { type: 'image/png' }))).status, 503); assert.equal(saved, undefined);
    reset(); conflict = true;
    assert.equal((await send('250', new File([png], 'proof.png', { type: 'image/png' }))).status, 409);
    assert.deepEqual(removes, uploads);
    reset(); booking.status = 'Confirmed';
    assert.equal((await send('250')).status, 409); assert.equal(saved, undefined);
    await send('1000'); assert.equal(saved.downpayment_amount, 1000);
    assert(filters.some(([field, value]) => field === 'status' && value === 'Confirmed'));

    const statusRoute = load('src/app/api/reservations/[code]/status/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: 403 } } : { supabase: client } },
        '@/lib/visitorPayment': helpers,
        '@/lib/cancellationReason': { parseCancellationReason: reason => reason },
    });
    const confirm = () => statusRoute.PATCH({ json: async () => ({ status: 'Confirmed' }) }, { params: Promise.resolve({ code: 'RF-test' }) });
    for (const amount of [null, 0, 250, 999.99, 1000.01]) {
        reset(); booking.downpayment_amount = amount;
        assert.equal((await confirm()).status, 409); assert.equal(saved, undefined);
    }
    reset(); booking.downpayment_amount = 1000;
    assert.equal((await confirm()).status, 200); assert.equal(saved.status, 'Confirmed');
    assert(filters.some(([field, value]) => field === 'downpayment_amount' && value === 1000));
    assert(filters.some(([field, value]) => field === 'total_price' && value === 1000));
    reset(); booking.downpayment_amount = 1000; conflict = true;
    assert.equal((await confirm()).status, 409);
    reset(); booking.reservation_type = 'Resident';
    assert.equal((await confirm()).status, 200);
    console.log('PASS: visitor full-payment confirmation, resident flow, confirmed payment edits, concurrent-change guard');
    assert.equal(helpers.recordedBookingRevenue([
        { status: 'Confirmed', downpayment_amount: null, total_price: 1000 },
        { status: 'Confirmed', downpayment_amount: 250, total_price: 1000 },
        { status: 'Pending', downpayment_amount: 100.25, total_price: 1000 },
        { status: 'Cancelled', downpayment_amount: 1000, total_price: 1000 },
    ]), 350.25);
    console.log('PASS: resident and visitor payment recording, partial/full labels, receipts, Admin restrictions, archived/cancelled protection, upload failures, conflicts, recorded-payment revenue');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
