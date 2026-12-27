import assert from 'node:assert/strict';
import { ENDED_CLIENT_USER_IDS, isEndedClient } from '../src/ended-clients.js';
import { buildProgress } from '../src/admin-progress.js';
import worker from '../src/index.js';

assert.deepEqual([...ENDED_CLIENT_USER_IDS], [2, 9, 8]);
assert.equal(isEndedClient('8'), true);
for (const id of [1, 3, 4, 5, 6, 7, 10, 11, null, undefined]) assert.equal(isEndedClient(id), false);

// Admin page: not listed, but past reposts stay in the platform totals.
const progress = buildProgress({
  days: 7, today: new Date('2026-12-27T12:00:00Z'),
  users: [{ id: 1, name: 'Active' }, { id: 8, name: 'Ended' }],
  daily: [{ user_id: 1, day: '2026-12-22', status: 'confirmed', n: 1 }, { user_id: 8, day: '2026-12-22', status: 'confirmed', n: 2 }]
});
assert.deepEqual(progress.users.map(user => user.id), [1]);
assert.equal(progress.platform.users, 1);
assert.equal(progress.platform.period.confirmed, 3);

// Open sessions, extension tokens and new LinkedIn sign-ins.
const writes = [];
const envFor = id => ({ LINKEDIN_CLIENT_SECRET: 'test', DB: { prepare(sql) {
  const statement = {
    bind() { return statement; },
    async first() {
      if (sql.includes('oauth_states')) return { state_hash: 'x', team_name: '' };
      if (sql.includes('COUNT(*)')) return { count: 1 };
      return { id, team_id: id, email: 'user@example.com', name: 'User', role: 'admin' };
    },
    async all() { return { results: [] }; },
    async run() { writes.push(sql); return { meta: { changes: 1, last_row_id: 1 } }; }
  };
  return statement;
} } });
const call = (id, path, headers) => worker.fetch(new Request(`https://nexashare.com${path}`, { headers }), envFor(id), { waitUntil() {} });

const me = { Cookie: 'session=abc' };
assert.equal((await call(8, '/api/companies', me)).status, 401);
assert.equal((await call(3, '/api/companies', me)).status, 200);

const originalFetch = globalThis.fetch;
globalThis.fetch = async url => Response.json(String(url).includes('userinfo')
  ? { sub: 'li', email: 'user@example.com', email_verified: true, name: 'User' }
  : { access_token: 'token' });
const callback = id => call(id, '/api/auth/callback?code=c&state=s', { Cookie: 'oauth_state=s' });
writes.length = 0;
const blocked = await callback(8);
assert.match(decodeURIComponent(blocked.headers.get('Location')), /login\.html\?error=This account is closed/);
assert.equal(blocked.headers.get('Set-Cookie'), null);
assert.equal(writes.some(sql => /INTO sessions|UPDATE users/.test(sql)), false);
const allowed = await callback(3);
assert.match(allowed.headers.get('Location'), /dashboard\.html/);
globalThis.fetch = originalFetch;

console.log('Ended client tests passed');
