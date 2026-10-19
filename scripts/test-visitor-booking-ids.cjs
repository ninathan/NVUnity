/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
function load(file,deps={}) { const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,File,Uint8Array,require:name=>{assert.ok(name in deps,name);return deps[name];}});return exports; }
const rules=load('src/lib/visitorBookingIds.ts');
const id='00000000-0000-4000-8000-000000000001';
const batch='00000000-0000-4000-8000-000000000002';
let role='Admin',active=true,kind='Visitor',status='Pending',archived=null,found=true,changed=false,failBack=false;
const uploaded=[],removed=[];let queries=0;
const storage={
    upload:async(path,bytes)=>{uploaded.push({path,marker:bytes[3]});return {error:failBack&&path.includes('--back--')?{message:'failure'}:null};},
    remove:async paths=>{removed.push(...paths);return {error:null};},
    list:async prefix=>{assert.equal(prefix,id);return {data:[{id:'front',name:`passport--front--${batch}.jpg`,created_at:'2026-10-19'}, {id:'escape',name:'../other/file.jpg'}]};},
    createSignedUrls:async(paths,ttl)=>{assert.equal(ttl,120);assert.deepEqual(Array.from(paths),[`${id}/passport--front--${batch}.jpg`]);return {data:paths.map(path=>({path,signedUrl:'https://example.test/private'}))};},
};
const supabase={from:()=>{queries++;let latest=false;const q={select:field=>{latest=field==='id';return q;},eq:()=>q,neq:()=>q,is:()=>q,maybeSingle:async()=>({data:!found||(latest&&changed)?null:{id,reservation_type:kind,status,archived_at:archived}})};return q;},storage:{from:bucket=>{assert.equal(bucket,rules.VISITOR_ID_BUCKET);return storage;}}};
const api=load('src/app/api/reservations/[code]/valid-ids/route.ts',{
    'node:crypto':{randomUUID:()=>batch},
    'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status,headers:options.headers})}},
    '@/lib/auth/staff':{requireStaff:async()=>active&&['Admin','Super Admin'].includes(role)?{supabase,actor:{role}}:{response:{status:403}}},
    '@/lib/visitorBookingIds':rules,
});
const context={params:Promise.resolve({code:'RF-test'})};
const jpg=marker=>new File([Uint8Array.from([255,216,255,marker])],'id.jpg',{type:'image/jpeg'});
function request(front=jpg(1),back=jpg(2)) {const form=new FormData();form.set('type','passport');if(front)form.set('front',front);if(back)form.set('back',back);return {headers:new Headers(),formData:async()=>form};}
(async()=>{
    for(const denied of [null,'Resident','Security','Employee']) {role=denied;assert.equal((await api.GET({},context)).status,403);assert.equal((await api.POST({},context)).status,403);}
    role='Admin';active=false;assert.equal((await api.POST({},context)).status,403);assert.equal(queries,0);active=true;
    for(const allowed of ['Admin','Super Admin']) {role=allowed;const response=await api.GET({},context);assert.equal(response.status,200);assert.equal(response.headers['Cache-Control'],'private, no-store');assert.equal(response.body.documents.length,1);assert.equal(response.body.documents[0].side,'front');assert.equal(response.body.documents[0].path,undefined);}
    found=false;assert.equal((await api.POST(request(),context)).status,404);found=true;
    kind='Resident';assert.equal((await api.GET({},context)).status,400);assert.equal((await api.POST(request(),context)).status,400);kind='Visitor';
    status='Cancelled';assert.equal((await api.POST(request(),context)).status,409);assert.equal((await api.GET({},context)).body.can_upload,false);status='Pending';
    archived='2026-10-19';assert.equal((await api.POST(request(),context)).status,409);archived=null;
    assert.equal((await api.POST(request(null),context)).status,400);
    assert.equal((await api.POST(request(jpg(1),new File(['not an image'],'fake.png',{type:'image/png'})),context)).status,400);
    assert.equal(uploaded.length,0);
    assert.equal((await api.POST(request(),context)).status,201);assert.equal(uploaded.length,2);
    assert.ok(uploaded[0].path.includes('/passport--front--'));assert.ok(uploaded[1].path.includes('/passport--back--'));assert.equal(uploaded[0].marker,1);assert.equal(uploaded[1].marker,2);
    failBack=true;assert.equal((await api.POST(request(),context)).status,503);assert.equal(removed.length,2);failBack=false;
    changed=true;assert.equal((await api.POST(request(jpg(1),null),context)).status,503);assert.equal(removed.length,3);changed=false;
    assert.throws(()=>rules.visitorIdExtension(new Uint8Array(5*1024*1024+1),'image/jpeg'),/5 MB/);
    const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
    try {
        await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema storage;
            create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
            create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;
            grant usage on schema storage to anon,authenticated,service_role;grant all on storage.objects to anon,authenticated,service_role;
            create policy legacy_all on storage.objects for all to anon,authenticated using(true) with check(true);
            insert into storage.objects values('visitor-booking-ids','existing.jpg');`);
        const migration=fs.readFileSync('supabase/migrations/20261105_visitor_booking_ids.sql','utf8');await db.exec(migration);
        assert.equal((await db.query('select public from storage.buckets')).rows[0].public,false);
        for(const actor of ['anon','authenticated']) {
            await db.exec(`set role ${actor}`);
            assert.equal((await db.query('select * from storage.objects')).rows.length,0);
            await assert.rejects(db.query("insert into storage.objects values('visitor-booking-ids','bypass.jpg')"),/row-level security/);
            assert.equal((await db.query('delete from storage.objects returning *')).rows.length,0);
            await db.exec('reset role');
        }
        await db.exec('set role service_role');assert.equal((await db.query('select * from storage.objects')).rows.length,1);
        await db.exec('reset role');await db.exec(migration);
    } finally {await db.close();}
    console.log('PASS: private staff ID access, visitor-only uploads, file validation, separate sides, failure cleanup, closed booking restrictions and Storage RLS');
})().catch(error=>{console.error(error);process.exitCode=1;});
