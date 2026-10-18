/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
function load(file, deps={}) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,
        {exports,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://example.test',NEXT_PUBLIC_SUPABASE_ANON_KEY:'test'}},require:name=>{assert.ok(name in deps,name);return deps[name];}});
    return exports;
}
(async()=>{
    const roles=load('src/lib/auth/roles.ts');
    let role='Super Admin',status='Active',signedIn=true,validSession=true;
    const staff=load('src/lib/auth/staff.ts',{
        '@/lib/auth/roles':roles,
        '@/lib/auth/sessionTimeout':{checkStaffSession:async()=>({status:validSession?200:401})},
        '@supabase/ssr':{createServerClient:()=>({auth:{getUser:async()=>({data:{user:signedIn?{id:'verified-user',user_metadata:{role:'Super Admin'}}:null}})}})},
        'next/headers':{cookies:async()=>({getAll:()=>[]})},
        'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status})}},
        '@/lib/supabase/admin':{createSupabaseAdminClient:actor=>({actor,from:()=>({select:()=>({eq:()=>({single:async()=>({data:{full_name:'Staff',role,status}})})})})})},
    });
    assert.equal((await staff.requireStaff()).actor.role,'Super Admin');
    assert.equal((await staff.requireStaff(['Admin','Security'])).actor.role,'Super Admin');
    assert.equal((await staff.requireStaff(['Security'])).response.status,403);
    status='Inactive';assert.equal((await staff.requireStaff()).response.status,403);
    status='Active';validSession=false;assert.equal((await staff.requireStaff()).response.status,401);
    validSession=true;role='Resident';assert.equal((await staff.requireStaff()).response.status,403);
    role='Admin';assert.equal((await staff.requireStaff()).actor.role,'Admin');
    role='Security';assert.equal((await staff.requireStaff()).response.status,403);
    assert.equal((await staff.requireStaff(['Admin','Security'])).actor.role,'Security');
    signedIn=false;assert.equal((await staff.requireStaff()).response.status,401);
    console.log('PASS: actual staff guard inherits Admin permissions, preserves Security boundaries, rejects inactive/expired/signed-out accounts and ignores forged metadata');
})().catch(error=>{console.error(error);process.exitCode=1;});
