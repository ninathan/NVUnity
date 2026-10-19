/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const owner = '00000000-0000-4000-8000-000000000001';
let role = 'Admin', active = true, resident = true, listError = null, signError = null, storageCalls = 0;
const files = [
    { id:'front', name:'national-id--front--1234-abc.jpg',created_at:'2026-10-19T01:00:00Z' },
    { id:'back', name:'national-id--back--1234-def.jpg',created_at:'2026-10-19T01:01:00Z' },
    { id:'escape', name:'../someone-else/passport--front--1234.jpg' },
    { id:null, name:'folder' },
];
const deps = {
    'next/server': { NextResponse: { json:(body,options)=>({body,status:options.status,headers:options.headers}) } },
    '@/lib/employees': { uuidPattern:/^[0-9a-f-]{36}$/ },
    '@/lib/auth/staff': { requireStaff:async()=> active && ['Admin','Super Admin'].includes(role) ? { actor:{role},supabase:{
        from: table => { assert.equal(table,'admin_users'); const q={select:()=>q,eq:(key,value)=>{ assert.equal(value,key==='role'?'Resident':owner);return q;},maybeSingle:async()=>({data:resident?{auth_user_id:owner}:null})};return q; },
        storage:{from:bucket=>{storageCalls++;assert.equal(bucket,'resident-valid-ids');return {
            list:async prefix=>{assert.equal(prefix,owner);return {data:files,error:listError};},
            createSignedUrls:async(paths,seconds)=>{
                assert.equal(seconds,120); assert.equal(paths.length,2);
                for(const path of paths) { assert.ok(path.startsWith(owner+'/national-id--'));assert.ok(!path.includes('..')); }
                return {data:paths.map(path=>({path,signedUrl:'https://example.test/private/'+path})),error:signError};
            },
        };}},
    }} : {response:{status:403}} },
};
const out={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/api/admin/resident-valid-ids/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,
    {exports:out,require:name=>deps[name]});
const get = (id=owner)=>out.GET({nextUrl:{searchParams:new URLSearchParams({resident_user_id:id})}});
(async()=>{
    for(const denied of ['Security','Employee','Resident',null]) { role=denied;assert.equal((await get()).status,403); }
    role='Admin';active=false;assert.equal((await get()).status,403);assert.equal(storageCalls,0);active=true;
    assert.equal((await get('../escape')).status,400);assert.equal(storageCalls,0);
    resident=false;assert.equal((await get()).status,404);assert.equal(storageCalls,0);resident=true;
    for(const allowed of ['Admin','Super Admin']) {
        role=allowed;const response=await get();assert.equal(response.status,200);
        assert.equal(response.headers['Cache-Control'],'private, no-store');
        assert.equal(response.body.documents.length,2);assert.equal(response.body.documents[0].side,'back');
        assert.equal(response.body.documents[0].label,'National ID');assert.ok(response.body.documents[0].url);
        assert.equal(response.body.documents[0].path,undefined);
    }
    listError={message:'Bucket not found'};assert.equal((await get()).status,503);listError=null;
    signError={message:'Storage failure'};assert.equal((await get()).status,503);signError=null;
    files.length=0;const empty=await get();assert.equal(empty.status,200);assert.equal(empty.body.documents.length,0);
    console.log('PASS: Admin/Super Admin ID access, denied roles/inactive users, target validation, owner-scoped signing, traversal filtering, front/back metadata, private caching and storage failures');
})().catch(error=>{console.error(error);process.exitCode=1;});
