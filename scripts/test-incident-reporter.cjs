/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, dependencies = {}) {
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
    const reporters = load('src/lib/incidentReporter.ts');
    let accountName = 'Francis Paul S. Santos';
    let profileError = null;
    const lookupIds = [];
    const authIds = [];
    const db = {
        from(table) {
            assert.equal(table, 'admin_users');
            return { select: () => ({ in: async (_column, ids) => {
                lookupIds.push(Array.from(ids));
                return { data: ids.includes('resident-id') ? [{ auth_user_id: 'resident-id', full_name: accountName }] : [], error: profileError };
            } }) };
        },
        auth: { admin: { getUserById: async id => {
            authIds.push(id);
            return { data: { user: { user_metadata: { full_name: 'Adrian Delos Santos' }, email: 'resident@example.test' } } };
        } } },
    };
    assert.equal(await reporters.resolveReporterLabel(db, 'resident-id'), 'Francis Paul S. Santos');
    assert.equal(authIds.length, 0);
    accountName = 'Another Updated Name';
    assert.equal(await reporters.resolveReporterLabel(db, 'resident-id'), 'Another Updated Name');
    assert.equal(await reporters.resolveReporterLabel(db, 'mobile-id'), 'Adrian Delos Santos');
    const labels = await reporters.resolveReporterLabels(db, ['resident-id', 'resident-id', 'mobile-id']);
    assert.deepEqual(lookupIds.at(-1), ['resident-id', 'mobile-id']);
    assert.equal(labels.get('resident-id'), 'Another Updated Name');
    assert.equal(await reporters.resolveReporterLabel(db, null), 'System / mobile app');
    profileError = { message: 'Database unavailable' };
    await assert.rejects(reporters.resolveReporterLabel(db, 'resident-id'));
    profileError = null;

    // Anonymous identities must never enter either profile or Auth lookups.
    const next = { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } };
    const incidents = [{ id: 'incident-1', created_by: 'resident-id', is_anonymous: false },
        { id: 'incident-2', created_by: 'private-id', is_anonymous: true }];
    const incidentDb = { ...db, from: table => table === 'admin_users' ? db.from(table) : {
        select: () => ({ is: () => ({ order: async () => ({ data: incidents }) }) }),
    } };
    let role = 'Admin';
    const list = load('src/app/api/incident-reports/route.ts', {
        'next/server': next, '@/lib/incidentReporter': reporters,
        '@/lib/auth/roles': load('src/lib/auth/roles.ts'),
        '@/lib/auth/staff': { requireStaff: async () => ({ actor: { role }, supabase: incidentDb }) },
    });
    const response = await list.GET({ url: 'https://example.test/api/incident-reports' });
    assert.equal(response.status, 200);
    assert.equal(response.body.incidents[0].reporter_label, 'Another Updated Name');
    assert.equal(response.body.incidents[1].reporter_label, 'Anonymous resident');
    assert.equal(response.body.incidents[1].created_by, null);
    assert.ok(lookupIds.every(ids => !ids.includes('private-id')));
    assert.ok(!authIds.includes('private-id'));

    role = 'Super Admin';
    const revealed = await list.GET({ url: 'https://example.test/api/incident-reports' });
    assert.equal(revealed.body.incidents[1].created_by, 'private-id');
    assert.equal(revealed.body.incidents[1].reporter_label, 'Adrian Delos Santos');
    role = 'Security';
    const hidden = await list.GET({ url: 'https://example.test/api/incident-reports' });
    assert.equal(hidden.body.incidents[1].created_by, null);

    let savedProfile, savedAuth, targetRole = 'Resident';
    const accountDb = {
        from: () => {
            const chain = { select: () => chain, eq: () => chain,
                update: updates => { savedProfile = updates; return chain; },
                single: async () => ({ data: savedProfile ? { id: 'account-1', ...savedProfile } :
                    { id: 'account-1', auth_user_id: 'resident-id', role: targetRole } }),
            };
            return chain;
        },
        auth: { admin: { updateUserById: async (id, updates) => {
            assert.equal(id, 'resident-id'); savedAuth = updates; return { error: null };
        } } },
    };
    const accounts = load('src/app/api/admin/users/route.ts', {
        'next/server': next,
        '@/lib/auth/staff': { requireStaff: async () => ({ supabase: accountDb }) },
        '@/lib/notifications/sendNotificationEmail': {},
    });
    const edit = body => accounts.PATCH({ json: async () => ({ id: 'account-1', ...body }) });
    assert.equal((await edit({ fullName: ' Francis Paul S. Santos ' })).status, 200);
    assert.equal(savedProfile.full_name, 'Francis Paul S. Santos');
    assert.equal(savedAuth.user_metadata.full_name, 'Francis Paul S. Santos');
    savedProfile = null;
    assert.equal((await edit({ fullName: 'Francis Paul S. Santos', role: 'Security' })).status, 200);
    assert.equal(savedAuth.user_metadata.full_name, 'Francis Paul S. Santos');
    assert.equal(savedAuth.user_metadata.role, 'Security');
    assert.equal((await edit({ fullName: '   ' })).status, 400);
    savedProfile = null; savedAuth = null;
    assert.equal((await edit({ role: 'Super Admin' })).status, 403);
    assert.equal(savedAuth, null);
    targetRole = 'Super Admin';
    assert.equal((await edit({ password: 'takeover-password' })).status, 403);
    assert.equal((await edit({ status: 'Inactive' })).status, 403);
    assert.equal((await accounts.DELETE({ url: 'https://example.test/api/admin/users?id=account-1' })).status, 403);
    assert.equal(savedAuth, null);
    assert.equal((await accounts.POST({ json: async () => ({ fullName:'Super Admin', unit:'Office',email:'superadmin@nvunity.ph',phone:'123',role:'Super Admin',password:'test-password' }) })).status,403);
    console.log('PASS: current reporter names, mobile fallback, batched lookup, anonymous redaction, and account/Auth name synchronization');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
