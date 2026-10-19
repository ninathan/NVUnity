/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
let role = null, active = true, checks = 0, lastRpc;
const out = {};
const registry = ['Pending','Approved','Rejected'].map((status,i)=>({plate_number:`ABC${i}234`,verification_status:status,full_name:`Owner ${i}`}));
const logs = registry.map((row,i)=>({id:String(i),plate_number:row.plate_number.replace('ABC','abc-')}));
logs.push({id:'unknown',plate_number:'UNKNOWN'});
const query = table => ({ approvedOnly:false, eq(key,value) { if(key === "verification_status") this.approvedOnly=value === "Approved"; return this; }, select() { return this; }, order() { return this; }, is() { return this; }, not() { return this; },
 limit() { return this; }, then(resolve) { return Promise.resolve({ data: table === "plate_logs" ? logs : this.approvedOnly ? registry.filter(row=>row.verification_status === "Approved") : registry }).then(resolve); } });
const dependencies = {
 'next/server': { NextResponse: { json: (body,options) => ({ body,status:options?.status || 200 }) } },
 '@/lib/workEvidence': {evidenceExtension:()=> 'jpg'},
 '@/lib/employees': {uuidPattern: /^[0-9a-f-]{36}$/},
 '@/lib/auth/staff': { requireStaff: async (roles=['Admin']) => active && roles.includes(role) ? { actor: {role}, supabase: {rpc:async(name,args)=>{lastRpc={name,args};return {data:"saved-id",error:null};}} } : {response: {status:403}} },
 '@/lib/supabase/admin': { createSupabaseAdminClient: () => { assert.ok(active && ['Admin','Security'].includes(role)); return {from:table=>query(table)}; } },
};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/api/vehicle-monitoring/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,
 {exports:out,crypto:{randomUUID:()=>"test-folder"},require:name=>dependencies[name]});
(async()=>{
 for (const denied of [null,'Resident','Employee']) {
  role=denied; assert.equal((await out.GET({})).status,403); assert.equal((await out.POST({})).status,403); checks+=2;
 }
 role='Security';active=false;assert.equal((await out.GET({})).status,403);checks++;
 active=true;
 for (const allowed of ['Admin','Security']) {
  role=allowed;assert.equal((await out.GET({nextUrl:{searchParams:new URLSearchParams()}})).status,200);checks++;
  assert.equal((await out.POST({json:async()=>({})})).status,400);checks++;
 }
 role='Security';assert.equal((await out.GET({nextUrl:{searchParams:new URLSearchParams('archived=true')}})).status,403);checks++;
 role='Admin';
 const matched = (await out.GET({nextUrl:{searchParams:new URLSearchParams()}})).body;
 assert.equal(matched.logs[0].matched_owner,null);checks++;
 assert.equal(matched.logs[1].matched_owner.full_name,'Owner 1');checks++;
 assert.equal(matched.logs[2].matched_owner,null);checks++;
 assert.equal(matched.registry.length,1);checks++;
 assert.equal(matched.logs[0].verification_status,'Pending');checks++;
 assert.equal(matched.logs[1].verification_status,'Approved');checks++;
 assert.equal(matched.logs[2].verification_status,'Rejected');checks++;
 assert.equal(matched.logs[3].verification_status,null);checks++;
 assert.equal(matched.logs[3].matched_owner,null);checks++;
 registry[0].verification_status='Approved';
 const refreshed=(await out.GET({nextUrl:{searchParams:new URLSearchParams()}})).body;
 assert.equal(refreshed.logs[0].matched_owner.full_name,'Owner 0');checks++;
 assert.equal(refreshed.logs[0].verification_status,'Approved');checks++;

 role='Security';assert.equal((await out.DELETE({})).status,403);checks++;
 role='Admin';assert.equal((await out.DELETE({json:async()=>({})})).status,400);checks++;
 assert.equal((await out.DELETE({json:async()=>({id:'00000000-0000-4000-8000-000000000001',updated_at:'2026-10-18T00:00:00Z'})})).status,200);checks++;
 for(const staffRole of ['Admin','Security']) {
  role=staffRole;
  const visitor={resident_type:'Visitor',full_name:'Walk In',plate_number:'vis-1234',unit_number:'Block 1',notes:''};
  const result=await out.POST({json:async()=>visitor});
  assert.equal(result.status,201);checks++;
  assert.equal(result.body.verification_status,'Approved');checks++;
  assert.equal(lastRpc.name,'register_staff_vehicle');checks++;
  assert.equal(lastRpc.args.p_plate,'VIS1234');checks++;
  assert.equal(lastRpc.args.p_resident_id,null);checks++;
  assert.equal(lastRpc.args.p_or_path,null);checks++;
  assert.equal((await out.POST({json:async()=>({...visitor,resident_type:'Resident'})})).status,400);checks++;
  assert.equal((await out.POST({json:async()=>({...visitor,resident_type:'Admin'})})).status,400);checks++;
 }
 console.log(`PASS: ${checks} vehicle API access checks`);
})().catch(error=>{console.error(error);process.exitCode=1;});
