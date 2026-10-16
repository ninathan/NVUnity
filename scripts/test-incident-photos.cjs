/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { File } = require('node:buffer');
function load(file, dependencies = {}) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText;
    vm.runInNewContext(code, { exports, File, Uint8Array, crypto: { randomUUID: () => 'generated' }, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; } });
    return exports;
}
async function main() {
    const id = '00000000-0000-4000-8000-000000000001';
    const employees = load('src/lib/employees.ts');
    const evidence = load('src/lib/workEvidence.ts');
    const validation = load('src/lib/employeeStatusUpdates.ts', { '@/lib/employees': employees });
    const next = { NextResponse: { json: (body, options) => ({ body, status: options?.status || 200 }) } };
    let denied = true, uploaded = null, bucket = null, tasks = [{ assignment_id: id, status: 'Received', closed_at: null }], rpcPayload;
    const client = {
        rpc: async (name, args) => { rpcPayload = args; return { data: name === 'get_employee_incidents' ? tasks : id }; },
        storage: { from: name => { bucket = name; return {
            upload: async (path, bytes, options) => { uploaded = { path, bytes, options }; return {}; },
            createSignedUrls: async (paths, expiry) => { assert.equal(expiry, 300); return { data: paths.map(path => ({ signedUrl: `signed:${path}` })) }; },
        }; } },
    };
    const dependencies = { 'next/server': next, '@/lib/employees': employees, '@/lib/workEvidence': evidence,
        '@/lib/employeeStatusUpdates': validation, '@/lib/statusUpdateResponse': load('src/lib/statusUpdateResponse.ts', { 'next/server': next }),
        '@/lib/auth/employee': { requireEmployee: async section => { assert.equal(section, 'incidents'); return denied ? { response: { status: 403 } } : { userId: id, profile: { id }, supabase: client }; } } };
    const upload = load('src/app/api/employee/incident-work-evidence/route.ts', dependencies);
    const updates = load('src/app/api/employee/incident-updates/route.ts', dependencies);
    assert.equal((await upload.POST({})).status, 403);
    assert.equal((await updates.POST({})).status, 403); denied = false;
    const photo = new File([new Uint8Array([255, 216, 255, 0])], 'photo.jpg', { type: 'image/jpeg' });
    const request = (file, source = 'incident') => ({ headers: new Headers(), formData: async () => ({ get: key => ({ file, source, request_id: id })[key] }) });
    assert.equal((await upload.POST(request(photo, 'public'))).status, 400);
    assert.equal((await upload.POST(request(new File(['not an image'], 'fake.jpg', { type: 'image/jpeg' })))).status, 400);
    assert.equal((await upload.POST(request(new File([new Uint8Array(5242881)], 'large.jpg')))).status, 400);
    assert.equal((await upload.POST(request(photo))).status, 201);
    assert.equal(bucket, 'incident-work-evidence'); assert.equal(uploaded.path, `${id}/${id}/generated.jpg`); assert.equal(uploaded.options.contentType, 'image/jpeg');
    tasks = []; assert.equal((await upload.POST(request(photo))).status, 403);
    const payload = { request_id: id, source: 'incident', status: 'Progress update', note: 'Repair evidence', evidence_paths: [uploaded.path] };
    assert.equal((await updates.POST({ json: async () => payload })).status, 201);
    assert.equal(rpcPayload.p_evidence[0], uploaded.path); assert.equal(rpcPayload.p_incident_id, id);
    assert.equal((await updates.POST({ json: async () => ({ ...payload, evidence_paths: ['a','b','c','d'] }) })).status, 400);
    const signed = await evidence.withEvidence(client, [{ request_source: 'incident', evidence_paths: [uploaded.path] }]);
    assert.equal(bucket, 'incident-work-evidence'); assert.equal(signed[0].evidence_urls[0], `signed:${uploaded.path}`);
    await evidence.withEvidence(client, [{ request_source: 'public', evidence_paths: ['service.jpg'] }]);
    assert.equal(bucket, 'employee-work-evidence');
    console.log('PASS: incident photo authorization, type/size limits, ownership lookup, evidence payload and bucket-specific signed URLs');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
