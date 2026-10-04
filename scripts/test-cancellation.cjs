// Run with: node scripts/test-cancellation.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
function load(relative, dependencies = {}) {
    const code = ts.transpileModule(fs.readFileSync(path.join(root, relative), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, { exports, URL, console: { error() {} }, require(name) {
        if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
    }});
    return exports;
}

async function main() {
    const helpers = load('src/lib/cancellation.ts');
    for (const type of ['booking', 'incident', 'request']) assert.equal(helpers.isCancellationType(type), true);
    assert.equal(helpers.isCancellationType('admin_users'), false);
    assert.equal(helpers.parseCancellationReview({ decision: 'Approved' }).note, '');
    assert.equal(helpers.parseCancellationReview({ decision: 'Rejected', note: '  Duplicate  ' }).note, 'Duplicate');
    for (const input of [null, {}, {decision:'Pending'}, {decision:'Rejected',note:' '}, {decision:'Approved',note:5}, {decision:'Approved',note:'x'.repeat(501)}]) {
        assert.throws(() => helpers.parseCancellationReview(input));
    }

    let calls = 0;
    let rpcError = null;
    let denied = null;
    let received;
    const supabase = {
        async rpc(name, args) {
            calls++;
            received = { name, args };
            return { data: { id: args.p_request_id, status: args.p_decision }, error: rpcError };
        },
    };
    const dependencies = {
        'next/server': { NextResponse: { json: (body, options = {}) => ({ body, status: options.status || 200 }) } },
        '@/lib/auth/staff': { requireStaff: async () => denied ? { response: { status: denied } } : { actor: {id:'verified-admin'}, supabase } },
        '@/lib/cancellation': helpers,
    };
    const route = load('src/app/api/admin/cancellation-requests/[id]/route.ts', dependencies);
    const context = {params: Promise.resolve({id:'12345678-1234-1234-1234-123456789abc'})};
    const request = body => ({json: async () => body});
    for (const status of [401,403]) {
        denied = status;
        assert.equal((await route.PATCH(request({decision:'Approved'}),context)).status,status);
    }
    assert.equal(calls,0);
    denied = null;
    assert.equal((await route.PATCH(request({decision:'Approved'}),{params:Promise.resolve({id:'bad'})})).status,400);
    assert.equal((await route.PATCH(request({decision:'Rejected',note:' '}),context)).status,400);
    assert.equal(calls,0);
    assert.equal((await route.PATCH({json:async()=>{throw new SyntaxError('Invalid JSON')}},context)).status,400);
    for (const decision of ['Approved','Rejected']) {
        assert.equal((await route.PATCH(request({decision,note:'Reviewed',p_reviewer:'attacker'}),context)).status,200);
        assert.equal(received.name,'review_cancellation_request');
        assert.equal(received.args.p_reviewer,'verified-admin');
        assert.equal(received.args.p_decision,decision);
    }
    for (const [code,status] of [['P0001',409],['P0002',404],['42501',403],['23514',500]]) {
        rpcError = {code,message:'Database error'};
        assert.equal((await route.PATCH(request({decision:'Approved'}),context)).status,status);
    }
    const list = load('src/app/api/admin/cancellation-requests/route.ts',dependencies);
    for (const query of ['type=invalid','type=booking&page=0','type=request&status=Other','type=incident&page=1.5']) {
        assert.equal((await list.GET({url:`https://example.test/api/admin/cancellation-requests?${query}`})).status,400);
    }
    // Match the existing database schema: submission time is requested_at.
    const requestedAt = '2026-09-25T00:00:00Z';
    const filters = {};
    supabase.from = table => {
        if (table === 'admin_users') return {
            select: () => ({in: async () => ({data: [{auth_user_id:'resident-id',full_name:'Test Resident'}],error:null})}),
        };
        assert.equal(table, 'cancellation_requests');
        const query = {
            select(columns) {
                assert.ok(columns.split(',').includes('requested_at'));
                assert.ok(!columns.split(',').includes('created_at'));
                return query;
            },
            eq(column,value) { filters[column] = value; return query; },
            order(column) { assert.ok(['requested_at','id'].includes(column)); return query; },
            async range(first,last) {
                assert.equal(first,0); assert.equal(last,9);
                return {data:[{id:'test',requested_by:'resident-id',requested_at:requestedAt}],count:1,error:null};
            },
        };
        return query;
    };
    for (const type of ['booking','incident','request']) {
        const result = await list.GET({url:`https://example.test/?type=${type}`});
        assert.equal(result.status,200);
        assert.equal(filters.target_type,type);
        assert.equal(filters.status,'Pending');
        assert.equal(result.body.requests[0].requested_at,requestedAt);
        assert.equal(result.body.requests[0].requester_name,'Test Resident');
    }
    denied = 403;
    assert.equal((await list.GET({url:'https://example.test/?type=booking'})).status,403);
    console.log('PASS: review validation, admin authorization, invalid IDs/JSON, verified actor, approval/rejection RPC, conflict/error responses list filters, and requested_at schema compatibility.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
