/* eslint-disable @typescript-eslint/no-require-imports */
// Run locally. This script is never imported by the web application.
const { loadEnvConfig } = require('@next/env');
const { createClient } = require('@supabase/supabase-js');
const { randomBytes } = require('node:crypto');
loadEnvConfig(process.cwd());

async function main() {
    const email = process.argv[2];
    const name = process.argv[3] || 'Super Admin';
    if (!/^[^@\s]+@nvunity\.ph$/i.test(email || '')) throw new Error('Usage: node scripts/provision-super-admin.cjs superadmin11@nvunity.ph "Super Admin"');
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } });
    // Check the migration before creating any Auth account. This deliberately invalid
    // UUID cannot provision an account; a missing RPC yields the migration instruction.
    const probe = await client.rpc('provision_super_admin', { p_user_id: '00000000-0000-0000-0000-000000000000', p_name: name });
    if (!probe.error || probe.error.message !== 'A valid NVUnity Auth account and name are required') {
        throw new Error('Apply 20261103_super_admin.sql before provisioning. ' + (probe.error?.message || 'Unexpected provisioning response.'));
    }
    let existing;
    for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 });
        if (error) throw error;
        existing = data.users.find(user => user.email?.toLowerCase() === email.toLowerCase());
        if (existing || data.users.length < 100) break;
    }
    if (existing && !process.argv.includes('--promote-existing')) {
        throw new Error('An Auth account already uses this email. No changes made. Use --promote-existing only to promote that account; its password will remain unchanged.');
    }
    let user = existing, password;
    if (!user) {
        password = randomBytes(24).toString('base64url') + 'aA1!';
        const { data, error } = await client.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
        if (error) throw error;
        user = data.user;
    }
    const { error } = await client.rpc('provision_super_admin', { p_user_id: user.id, p_name: name });
    if (error) {
        // Only remove an account this execution created; never remove an existing account.
        if (!existing) {
            const cleanup = await client.auth.admin.deleteUser(user.id);
            if (cleanup.error) console.error('Account cleanup failed; inspect the newly created Auth account before retrying.');
        }
        throw error;
    }
    console.log('Super Admin provisioned. Login: /AdminPage/AdminLogin');
    console.log('Email:', email);
    if (password) console.log('Initial password (store securely and change after login):', password);
    else console.log('Use the existing account password; it was not changed.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
