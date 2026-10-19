/* eslint-disable @typescript-eslint/no-require-imports */
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
(async () => {
    const db = new PGlite();
    try {
        await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
            create schema auth;
            create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
            grant usage on schema auth to anon,authenticated,service_role;
            create table public.admin_users(auth_user_id uuid,role text,status text);
            insert into public.admin_users values('${uid(1)}','Resident','Active'),('${uid(2)}','Resident','Active'),('${uid(3)}','Admin','Active'),('${uid(4)}','Security','Active'),('${uid(5)}','Super Admin','Active');
            create schema storage;
            create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
            create table storage.objects(bucket_id text,name text);
            alter table storage.objects enable row level security;
            grant usage on schema storage to anon,authenticated,service_role;
            grant all on storage.objects to anon,authenticated,service_role;
            create policy legacy_all on storage.objects for all to anon,authenticated using(true) with check(true);`);
        const migration = fs.readFileSync('supabase/migrations/20261104_resident_valid_ids.sql','utf8');
        await db.exec(migration);
        const settings = (await db.query('select * from storage.buckets')).rows[0];
        assert.equal(settings.public,false);
        assert.equal(Number(settings.file_size_limit),5*1024*1024);
        assert.deepEqual(settings.allowed_mime_types,['image/jpeg','image/png']);
        const identity = async n => {
            await db.exec('reset role');
            await db.query("select set_config('request.jwt.claim.sub',$1,false)",[n?uid(n):'']);
            await db.exec(n?'set role authenticated':'set role anon');
        };
        const path = `${uid(1)}/national-id--front--1234-abcd.jpg`;
        const insert = name => db.query("insert into storage.objects values('resident-valid-ids',$1)",[name]);
        await identity(1); await insert(path);
        assert.equal((await db.query('select * from storage.objects')).rows.length,1);
        await assert.rejects(insert(`${uid(2)}/passport--front--1234.jpg`),/row-level security/);
        await assert.rejects(insert(`${uid(1)}/national-id--front--1234.pdf`),/row-level security/);
        await assert.rejects(insert(`${uid(1)}/../other/escape.jpg`),/row-level security/);
        await assert.rejects(insert(`${uid(1)}/unknown--front--1234.jpg`),/row-level security/);
        assert.equal((await db.query("update storage.objects set name='changed' returning *")).rows.length,0);
        for (const actor of [2,3,4,5,6,null]) {
            await identity(actor);
            assert.equal((await db.query('select * from storage.objects')).rows.length,0);
            assert.equal((await db.query('delete from storage.objects returning *')).rows.length,0);
            if(actor!==2) await assert.rejects(insert(`${uid(actor||1)}/passport--front--1234.jpg`),/row-level security/);
        }
        await identity(1);
        assert.equal((await db.query('delete from storage.objects returning *')).rows.length,1);
        await insert(path);
        await db.exec('reset role');
        await db.query("update public.admin_users set status='Inactive' where auth_user_id=$1",[uid(1)]);
        await identity(1);
        assert.equal((await db.query('select * from storage.objects')).rows.length,0);
        await assert.rejects(insert(`${uid(1)}/passport--front--1234.jpg`),/row-level security/);
        await db.exec('reset role'); await db.exec(migration);
        console.log('PASS: private bucket, file limits, owner-only upload/read/delete, cross-account and staff denial, inactive denial, immutable files, legacy policy protection, migration rerun');
    } finally { await db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
