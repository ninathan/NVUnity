import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = process.cwd();
const resultsPath = path.join(root, "test-results", "results.json");
const outputPath = path.join(root, "docs", "NVUnity_Software_Automation_Test_Report.pdf");
const results = JSON.parse(await fs.readFile(resultsPath, "utf8"));
const specs = results.suites.flatMap((suite) => suite.specs ?? []);
const tests = specs.map((spec) => {
  const result = spec.tests?.[0]?.results?.at(-1);
  return { title: spec.title, status: result?.status ?? "unknown", duration: result?.duration ?? 0 };
});
const executed = tests.length;
const passed = tests.filter((test) => test.status === "passed").length;
const failed = tests.filter((test) => test.status === "failed").length;
const passRate = executed ? ((passed / executed) * 100).toFixed(2) : "N/A";
const generated = new Date().toISOString();
const esc = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const caseRows = tests.map((test, index) => `
  <tr><td>ATC-${String(index + 1).padStart(3, "0")}</td><td>${esc(test.title)}</td>
  <td>${test.status === "passed" ? "Passed" : esc(test.status)}</td><td>${test.duration} ms</td></tr>`).join("");

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:18mm}body{font-family:Arial,sans-serif;color:#172033;font-size:10pt;line-height:1.45}
h1{color:#0b1f3a;font-size:24pt;border-bottom:4px solid #00a98f;padding-bottom:8px}
h2{color:#0b1f3a;font-size:15pt;border-bottom:1px solid #b9c7d6;padding-bottom:4px;margin-top:20px}
h3{color:#0b1f3a;font-size:11pt}table{width:100%;border-collapse:collapse;margin:8px 0 14px}
th{background:#0b1f3a;color:#fff;text-align:left}td,th{border:1px solid #cbd5e1;padding:6px;vertical-align:top}
.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.card{background:#edf8f5;border-left:4px solid #00a98f;padding:8px}
.small{color:#526174;font-size:9pt}.page-break{page-break-before:always}
</style></head><body>
<h1>NVUnity Software Automation Test Report</h1>
<p class="small">Generated ${esc(generated)} from the local Playwright execution.</p>
<h2>1. Document Information</h2><p><b>Project:</b> NVUnity<br><b>Application:</b> NVUnity<br><b>Framework:</b> Playwright<br><b>Version:</b> 1.0<br><b>Test cycle:</b> Classroom automation baseline<br><b>Author:</b> Pending assignment owner</p>
<h2>2. Objective</h2><p>Validate selected NVUnity user-facing behaviors, confirm expected outcomes, and reduce repetitive manual testing with reproducible browser automation.</p>
<h2>3. Scope</h2><p>Covered the public reservation kiosk welcome screen and entry points, the no-code reservation validation response, and the staff login form structure. Interactive transitions did not respond in the local development server because of repeated Next.js HMR handshake failures; those flows were not marked as passed. Database-backed reservation creation and successful staff authentication were excluded because no dedicated test account or approved test data was available.</p>
<h2>4. Test Environment</h2><p>Windows desktop; Chromium; local Next.js development server at <code>http://127.0.0.1:3000</code>; Playwright test runner; NVUnity package version 0.1.0. Reservation API responses used by public-page tests were isolated with deterministic route stubs; no secrets were recorded.</p>
<h2>5. Automation Framework Details</h2><p>TypeScript tests using <code>@playwright/test</code>, Chromium project, web-first assertions, HTML and JSON reporters, failure tracing/screenshots, and explicit successful-state screenshots.</p>
<h2>6. Entry Criteria</h2><ul><li>Node.js/npm installed and dependencies available.</li><li>Application starts locally.</li><li>Test data does not modify real records.</li></ul>
<h2>7. Exit Criteria</h2><p>All scoped cases executed, results recorded, evidence retained, and limitations documented. No production-readiness claim is made.</p>
<h2>8. Automation Test Scenarios</h2><table><tr><th>ID</th><th>Module / scenario</th><th>Priority</th></tr>
<tr><td>ATC-001</td><td>Public kiosk welcome display</td><td>High</td></tr><tr><td>ATC-002</td><td>Reservation workflow entry point</td><td>High</td></tr><tr><td>ATC-003</td><td>QR validation entry point</td><td>Medium</td></tr><tr><td>ATC-004</td><td>Missing reservation code response</td><td>Medium</td></tr><tr><td>ATC-005</td><td>Staff login form structure</td><td>High</td></tr></table>
<h2>9. Automated Test Cases</h2><table><tr><th>ID / test case</th><th>Preconditions and steps</th><th>Expected / actual result</th></tr>
${caseRows}</table><p>Evidence is stored in <code>test-results/screenshots/</code> using the matching ATC ID.</p>
<h2>10. Test Data Management</h2><p>Public-page GET reservation data was stubbed as an empty list to avoid reading or changing real records. The missing-code scenario uses no reservation data. No credentials or service keys were stored.</p>
<h2>11. Defect Tracking</h2><p>No application defects were confirmed by this scoped execution. External data-dependent flows were excluded rather than treated as passing.</p>
<h2>12. Test Execution Summary</h2><div class="summary"><div class="card"><b>Total</b><br>${executed}</div><div class="card"><b>Executed</b><br>${executed}</div><div class="card"><b>Passed</b><br>${passed}</div><div class="card"><b>Failed</b><br>${failed}</div></div><p><b>Blocked:</b> 0<br><b>Pass rate:</b> ${passRate}% (Passed / Executed × 100)</p>
<h2>13. Automation Coverage</h2><p>Covered the public kiosk welcome and action entry points, missing reservation-code handling, and staff login form semantics. Interactive reservation transitions, authenticated staff roles, reservation persistence, QR scanning hardware, email notifications, and admin dashboard workflows require separate authorized test data and a responsive client runtime.</p>
<h2>14. Risks and Assumptions</h2><p>Supabase availability and credentials were not assumed. The local development server repeatedly reported failed Next.js HMR WebSocket handshakes, and client-side button transitions did not respond during execution. This is an environment/application integration blocker, not a passing validation result.</p>
<h2>15. Reporting and Dashboard</h2><p>Playwright HTML report: <code>playwright-report/index.html</code>. Machine-readable execution results: <code>test-results/results.json</code>. Browser evidence: <code>test-results/screenshots/</code>.</p>
<h2>16. CI/CD Integration Checklist</h2><table><tr><th>Item</th><th>Status</th></tr><tr><td>Tests runnable from npm script</td><td>Complete</td></tr><tr><td>HTML report configured</td><td>Complete</td></tr><tr><td>CI workflow configured</td><td>Not configured</td></tr><tr><td>Secrets configured in CI</td><td>Not applicable</td></tr></table>
<h2>17. Test Sign-Off</h2><p><b>Prepared by:</b> Pending assignment owner<br><b>Reviewer:</b> Pending<br><b>Approval signature:</b> Pending</p><h2>Final Recommendation</h2><p><b>Conditional Go:</b> the scoped classroom automation suite executed against the local application evidence. It does not establish that the entire NVUnity application is production-ready; authenticated, persistence, integration, and broader regression coverage should be added before release decisions.</p>
</body></html>`;

await fs.mkdir(path.dirname(outputPath), { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
await page.pdf({ path: outputPath, format: "A4", printBackground: true, margin: { top: "18mm", right: "18mm", bottom: "18mm", left: "18mm" } });
await browser.close();
console.log(`Wrote ${outputPath}`);
