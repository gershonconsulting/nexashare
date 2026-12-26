import assert from 'node:assert/strict';
import { ENDED_CLIENT_USER_IDS, buildWeeklyAdminEmail, buildWeeklyUserEmail, isSunday, isWeeklyReportTime, sendSundayReports, weeklyHealth, weekKey } from '../src/weekly-report.js';

const current = '1.2.18';
assert.equal(isSunday(new Date('2026-09-13T06:00:00Z')), true);
assert.equal(isSunday(new Date('2026-09-14T06:00:00Z')), false);
assert.equal(isWeeklyReportTime(new Date('2026-01-11T13:00:00Z')), true, '08:00 EST');
assert.equal(isWeeklyReportTime(new Date('2026-07-12T12:00:00Z')), true, '08:00 EDT');
assert.equal(isWeeklyReportTime(new Date('2026-07-12T11:00:00Z')), false);
assert.equal(weekKey(new Date('2026-09-13T06:00:00Z')), '2026-09-06_2026-09-13');

assert.equal(weeklyHealth({ extensionVersion: current, runDays: 7, confirmed: 3, failed: 0 }, current).code, 'green');
// 100% success stays green even with fewer run days or an older extension (caveat is in the reason line)
const partialWeek = weeklyHealth({ extensionVersion: current, runDays: 5, confirmed: 3, failed: 0 }, current);
assert.equal(partialWeek.code, 'green');
assert.equal(partialWeek.icon, '✅');
assert.equal(weeklyHealth({ extensionVersion: '1.2.16', runDays: 7, confirmed: 3, failed: 0 }, current).code, 'green');
// some failures alongside confirmations, or nothing confirmed, is still orange
assert.equal(weeklyHealth({ extensionVersion: current, runDays: 7, confirmed: 2, failed: 1 }, current).code, 'orange');
assert.equal(weeklyHealth({ extensionVersion: current, runDays: 7, confirmed: 0, failed: 0 }, current).code, 'orange');
assert.equal(weeklyHealth({ extensionVersion: current, runDays: 2, confirmed: 0, failed: 2 }, current).code, 'red');
assert.equal(weeklyHealth({ extensionVersion: null, runDays: 0, confirmed: 0, failed: 0 }, current).code, 'red');

const user = { id: 1, name: 'Olivier Attia', email: 'olivier@example.com' };
const activity = { extensionVersion: current, lastSeenAt: '2026-09-13 05:00:00', runDays: 7, confirmed: 2, failed: 0, skipped: 1, outcomes: [{ company_name: 'Example', status: 'confirmed', repost_url: 'https://linkedin.com/repost/1' }] };
const userEmail = buildWeeklyUserEmail(user, activity, current, new Date('2026-09-13T06:00:00Z'));
assert.match(userEmail.subject, /^NexaShare by Gershon\.AI - Gershon Consulting - Weekly report .+ - Olivier Attia · \d+ reposts · \d+ AI comment drafts/);
assert.doesNotMatch(userEmail.subject, /^[^N]|✅|⚠/, 'green week: no icon prefix, no warning');
assert.match(userEmail.text, /Extension run days: 7\/7/);
assert.match(userEmail.html, /v1\.2\.18/);

const pilotUser = { id: 99, name: 'Olivier Attia', email: 'olivier@attia.com' };
const pilotActivity = { ...activity, aiCommentDrafts: [
  { company_name: 'MAbSilico', original_post_url: 'https://www.linkedin.com/feed/update/urn:li:activity:123', comment_text: 'Congratulations on this achievement!', status: 'copied' },
  { company_name: 'Another Source', original_post_url: 'https://www.linkedin.com/feed/update/urn:li:activity:456', comment_text: 'Great initiative!', status: 'generated' }
] };
const pilotEmail = buildWeeklyUserEmail(pilotUser, pilotActivity, current, new Date('2026-09-13T06:00:00Z'));
assert.match(pilotEmail.subject, /Olivier Attia.*2 AI comment drafts/);
assert.match(pilotEmail.text, /Congratulations on this achievement!/);
assert.match(pilotEmail.text, /Generated, not copied/);
assert.match(pilotEmail.text, /publication unverified/);
assert.match(pilotEmail.html, /MAbSilico/);
assert.match(pilotEmail.html, /Great initiative!/);
assert.doesNotMatch(pilotEmail.text, /2 published comments/);

const adminEmail = buildWeeklyAdminEmail([
  { ...user, ...activity },
  { id: 2, name: 'No Run', email: 'norun@example.com', extensionVersion: current, lastSeenAt: null, runDays: 0, confirmed: 0, failed: 0, skipped: 0 }
], current, new Date('2026-09-13T06:00:00Z'));
assert.match(adminEmail.subject, /1 green, 0 orange, 1 red/);
assert.match(adminEmail.text, /Every user/);
assert.match(adminEmail.html, /No Run/);
assert.match(adminEmail.html, /Last seen/);

const sent = [];
const originalFetch = globalThis.fetch;
globalThis.fetch = async (_url, options) => {
  sent.push({ headers: options.headers, body: JSON.parse(options.body) });
  return new Response(JSON.stringify({ id: `email-${sent.length}` }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const db = {
  prepare(sql) {
    return {
      bind() { return this; },
      async all() {
        if (sql.includes('FROM users')) return { results: [user] };
        if (sql.includes('GROUP BY day')) return { results: [] };
        if (sql.includes('SELECT company_name')) return { results: activity.outcomes };
        throw new Error(`Unexpected all query: ${sql}`);
      },
      async first() {
        if (sql.includes('FROM admin_weekly_reports')) return null;
        if (sql.includes('SUM(CASE')) return activity;
        if (sql.includes('COUNT(DISTINCT')) return { days: 7 };
        if (sql.includes('FROM extension_tokens')) return { extension_version: current, last_seen_at: activity.lastSeenAt };
        throw new Error(`Unexpected first query: ${sql}`);
      },
      async run() {
        if (sql.includes('admin_weekly_reports')) return { success: true };
        throw new Error(`Unexpected run query: ${sql}`);
      }
    };
  }
};
const sundayResult = await sendSundayReports({ DB: db, RESEND_API_KEY: 'test' }, current, { date: new Date('2026-09-13T12:00:00Z') });
assert.deepEqual(sundayResult, { userReportsSent: 1, adminReportSent: 1, failed: 0, eligibleUsers: 1 });
assert.equal(sent.length, 2);
assert.equal(sent[0].body.to[0], user.email);
assert.equal(sent[1].body.to[0], 'report@gershonconsulting.com');
assert.match(sent[0].headers['Idempotency-Key'], /nexashare-weekly-user-1/);

// Ended clients (Enzymicals 2, PhiTech 9) get no weekly e-mail; everyone else still does,
// and the administrator report still lists all of them.
assert.deepEqual([...ENDED_CLIENT_USER_IDS], [2, 9, 8]);
sent.length = 0;
const roster = [1, 2, 3, 9, 10].map(id => ({ id, name: `User ${id}`, email: `user${id}@example.com` }));
const rosterDb = { prepare(sql) {
  const statement = db.prepare(sql);
  return sql.includes('FROM users') ? { ...statement, async all() { return { results: roster }; } } : statement;
} };
const endedResult = await sendSundayReports({ DB: rosterDb, RESEND_API_KEY: 'test' }, current, { date: new Date('2026-12-27T13:00:00Z') });
assert.deepEqual(endedResult, { userReportsSent: 3, adminReportSent: 1, failed: 0, eligibleUsers: 5 });
assert.deepEqual(sent.map(item => item.body.to[0]), ['user1@example.com', 'user3@example.com', 'user10@example.com', 'report@gershonconsulting.com']);
assert.match(sent.at(-1).body.text, /user2@example\.com/);
assert.match(sent.at(-1).body.text, /user9@example\.com/);
globalThis.fetch = originalFetch;

console.log('Weekly report tests passed');

