/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
let role = 'Resident', rpcCalls = 0, lookup = true, rpcError = null, signFailure = false;
const filters = [];
const query = { select() { return this; }, eq(key,value) { filters.push([key,value]);return this; }, order() { return this; },
 range() { return Promise.resolve({data:[{id,resident_user_id:id,or_document_path:`${id}/attempt/or.jpg`,cr_document_path:`${other}/attempt/cr.jpg`}]}); },
 maybeSingle() {return Promise.resolve({data:lookup ? {id}:null});} };
const dependencies = {
 'next/server': {NextResponse:{json:(body,options)=>({body,status:options?.status||200,headers:options?.headers})}},
 '@/lib/auth/staff': {requireStaff:async (roles=['Admin'])=>roles.includes(role)?{supabase:{from:()=>query,
   storage:{from:bucket=>{assert.equal(bucket,'vehicle-registration-documents');return {createSignedUrls:async(paths,expiry)=>{
    assert.equal(expiry,300);assert.equal(paths.length,1);assert.equal(paths[0],`${id}/attempt/or.jpg`);
    return signFailure ? {data:null,error:{message:'unavailable'}} : {data:paths.map(path=>({path,signedUrl:'https://signed.example.test/or'}))};
   }};}},rpc:async(name,payload)=>{rpcCalls++;assert.equal(name,'review_resident_vehicle');assert.equal(payload.p_id,id);return {error:rpcError};}
 }}:{response:{status:403}}},
 '@/lib/employees':{uuidPattern:/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i},
};
const out={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/api/admin/vehicle-verifications/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,
 {exports:out,require:name=>dependencies[name]});
(async()=>{
 for(const denied of ['Resident','Security','Employee']) {role=denied;assert.equal((await out.GET({})).status,403);assert.equal((await out.PATCH({})).status,403);}
 role='Admin';
 const get=value=>({nextUrl:{searchParams:new URLSearchParams(`resident_user_id=${value}`)}});
 assert.equal((await out.GET(get('bad'))).status,400);
 let response=await out.GET(get(id));assert.equal(response.status,200);assert.equal(response.headers['Cache-Control'],'private, no-store');
 assert.equal(response.body.vehicles[0].or_url,'https://signed.example.test/or');assert.equal(response.body.vehicles[0].cr_url,null);
 assert.equal(response.body.vehicles[0].or_document_path,undefined);assert.ok(filters.some(([key,value])=>key==='resident_user_id'&&value===id));
 signFailure=true;response=await out.GET(get(id));assert.equal(response.body.vehicles[0].or_url,null);
 const body={id,resident_user_id:id,approve:true,updated_at:'2026-10-17T00:00:00Z',note:''};
 const patch=value=>out.PATCH({json:async()=>value});
 for(const invalid of [null,{}, {...body,approve:'true'}, {...body,id:'bad'}, {...body,resident_user_id:'bad'}, {...body,updated_at:'bad'}, {...body,approve:false}, {...body,note:'x'.repeat(2001)}]) assert.equal((await patch(invalid)).status,400);
 assert.equal(rpcCalls,0);
 lookup=false;assert.equal((await patch(body)).status,404);assert.equal(rpcCalls,0);
 lookup=true;assert.equal((await patch(body)).status,200);assert.equal(rpcCalls,1);
 assert.equal((await patch({...body,approve:false,note:'Wrong plate'})).status,200);
 rpcError={code:'40001',message:'Changed'};assert.equal((await patch(body)).status,409);
 rpcError={code:'42501',message:'Denied'};assert.equal((await patch(body)).status,403);
 rpcError={code:'PGRST202',message:'Missing'};assert.equal((await patch(body)).status,503);
 console.log('PASS: Admin-only vehicle review, resident scoping, private signed documents, malformed reviews, rejection reasons, stale decisions and migration errors');
})().catch(error=>{console.error(error);process.exitCode=1;});
