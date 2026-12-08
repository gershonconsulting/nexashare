import assert from 'node:assert/strict';
import entry from '../src/entry.js';
import { CURRENT_EXTENSION_VERSION, dailyReportJobs } from '../src/worker.js';

// Tue 2026-12-01 06:00 UTC reports on Monday 11-30 (ET).
const WEEKDAY = new Date('2026-12-01T06:00:00Z');
let completeUserSend;
const userSend = new Promise(resolve => { completeUserSend = resolve; });
let storedUserReports = 0;
let adminObserved = null;
const jobs = dailyReportJobs({}, async () => {
  await userSend;
  storedUserReports = 2;
  return { sent: 2 };
}, async () => { adminObserved = storedUserReports; return { sent: 1 }; }, WEEKDAY);
await Promise.resolve();
assert.equal(adminObserved, null, 'admin must wait while user email/audit writes are pending');
completeUserSend();
assert.deepEqual(await Promise.all(jobs), [{ sent: 2 }, { sent: 1 }]);
assert.equal(adminObserved, 2);
let failureAdminCalled = false;
const failureJobs = dailyReportJobs({}, async () => { throw new Error('D1 unavailable'); }, async () => {
  failureAdminCalled = true;
  return { sent: 1 };
}, WEEKDAY);
const failed = await Promise.all(failureJobs);
assert.equal(failed[0].error, 'user_report_batch_failed');
assert.equal(failureAdminCalled, true, 'user batch failure must not silence the administrator report');

// No report for a weekend day: Sunday's and Monday's 06:00 UTC fires send nothing.
for (const iso of ['2026-12-06T06:00:00Z', '2026-12-07T06:00:00Z']) {
  let called = false;
  const weekendJobs = dailyReportJobs({}, async () => { called = true; }, async () => { called = true; }, new Date(iso));
  const [result] = await Promise.all(weekendJobs);
  assert.equal(result.skipped, 'weekend', iso);
  assert.equal(called, false, 'no user or admin report on a weekend reporting day: ' + iso);
}

for (const method of ['GET', 'HEAD']) {
  for (const path of ['/nexashare-extension.zip', `/nexashare-extension-${CURRENT_EXTENSION_VERSION}.zip`]) {
    const response = await entry.fetch(new Request('https://nexashare.com' + path, { method }), {});
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), `https://github.com/gershonconsulting/nexashare/releases/download/extension-v${CURRENT_EXTENSION_VERSION}/nexashare-extension-${CURRENT_EXTENSION_VERSION}.zip`);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
}
console.log('Daily report ordering and extension download routing checks passed.');
