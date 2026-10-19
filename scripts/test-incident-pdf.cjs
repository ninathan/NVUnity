/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS test runner. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { PDFDocument } = require('pdf-lib');

function load(file, dependencies) {
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const exports = {};
    const execute = vm.runInThisContext(`(function(exports, require, console) { ${code}\n })`);
    execute(exports, name => {
        if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
        return dependencies[name];
    }, { error() {} });
    return exports;
}

async function main() {
    const reporters = load('src/lib/incidentReporter.ts', {});
    const resolution = load('src/lib/incidentResolution.ts', {});
    const generator = load('src/lib/incidentResolutionPdf.ts', { 'server-only': {}, 'pdf-lib': require('pdf-lib'), '@/lib/incidentResolution': resolution });
    const archiveAccess = load('src/lib/incidentArchiveAccess.ts', {
        'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
    });
    const id = '12345678-1234-4234-8234-123456789abc';
    const form = { ...resolution.createEmptyResolution('Noise', 'Reported noise', false),
        incidentTypes: [resolution.INCIDENT_TYPE_OPTIONS[0]], recommendations: [resolution.RECOMMENDATION_OPTIONS[0]],
        receivedBy: 'Guard', initialActions: 'Inspected the location', reviewedBy: 'Admin', reviewedAt: '2026-10-02',
        reporterContact: 'private contact', reporterAddress: 'private address' };
    const incident = { id, incident_code: 'IR-test', incident_type: 'Noise', occurred_at: '2026-10-01T10:00:00Z', location: 'Clubhouse', created_at: '2026-10-01T11:00:00Z', created_by: 'reporter', is_anonymous: true };
    let denied = false, report = null, calls = 0, generated, userLookups = 0, role = 'Admin';
    const route = load('src/app/api/incident-reports/[id]/resolution/pdf/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
        '@/lib/incidentResolution': resolution,
        '@/lib/incidentArchiveAccess': archiveAccess,
        '@/lib/incidentReporter': reporters,
        '@/lib/incidentResolutionPdf': { createIncidentResolutionPdf: async input => { generated = input; return generator.createIncidentResolutionPdf(input); } },
        '@/lib/auth/staff': { requireStaff: async roles => {
            assert.deepEqual(Array.from(roles), ['Admin', 'Security']);
            return denied ? { response: Response.json({ error: 'Sign in' }, { status: 401 }) } : { actor: { role }, supabase: {
                from(table) {
                    calls++;
                    const chain = { select() { return chain; }, eq() { return chain; }, contains() { return chain; }, order() { return chain; }, limit() { return chain; },
                        async single() { return { data: table === 'notification_logs' ? report : incident, error: null }; },
                        async maybeSingle() { return { data: table === 'notification_logs' ? report : incident, error: null }; } };
                    return chain;
                },
                auth: { admin: { getUserById() { userLookups++; throw new Error('Anonymous identity must not be fetched'); } } },
            } };
        } },
    });
    const get = (suffix = '', selectedId = id) => route.GET(new Request(`http://localhost/api/report${suffix}`), { params: Promise.resolve({ id: selectedId }) });
    denied = true; assert.equal((await get()).status, 401); assert.equal(calls, 0); denied = false;
    assert.equal((await get('', 'invalid')).status, 400);
    assert.equal((await get()).status, 404);
    report = { metadata: { form, control_number: 'INTR-test', prepared_at: '2026-10-02T10:00:00Z' }, created_at: '2026-10-02T10:00:00Z' };
    const legacy = await get(); assert.equal(legacy.status, 200);
    assert.equal(generated.reporterName, 'Anonymous resident'); assert.equal(generated.form.reporterContact, ''); assert.equal(generated.form.reporterAddress, ''); assert.equal(userLookups, 0);
    const bytes = Buffer.from(await legacy.arrayBuffer());
    const pdf = await PDFDocument.load(bytes); assert(pdf.getPageCount() >= 1);
    report.metadata.pdf_base64 = bytes.toString('base64'); generated = null;
    const anonymousSaved = await get();
    assert.equal(anonymousSaved.status, 200);
    assert.equal(generated.reporterName, 'Anonymous resident');
    assert.equal(generated.form.reporterContact, '');
    incident.is_anonymous = false; generated = null;
    const saved = await get('?download=1');
    assert.equal(saved.headers.get('Content-Type'), 'application/pdf');
    assert.equal(saved.headers.get('Content-Disposition'), 'attachment; filename="INTR-test.pdf"');
    assert.equal(saved.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await saved.arrayBuffer()), bytes); assert.equal(generated, null);
    assert((await get()).headers.get('Content-Disposition').startsWith('inline;'));
    incident.archived_at = '2026-10-04T00:00:00Z';
    role = 'Security';
    assert.equal((await get()).status, 403);
    role = 'Admin';
    assert.equal((await get()).status, 200);
    role = 'Super Admin';
    assert.equal((await get()).status, 200);
    console.log('PASS: staff access, missing report, valid legacy PDF, anonymous redaction, exact saved copy, inline/download headers, archived PDF restricted to admins');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
