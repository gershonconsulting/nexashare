// /api/weekly for the weekly board: who may read it, and the figures, on a real SQLite table.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import entry from '../src/entry.js';
import { dayStart } from '../src/dash-weekly.js';
import { pass, refused, KEYS_URL, keysResponse } from './dash-pass.mjs';
globalThis.fetch = async u => { assert.equal(String(u), KEYS_URL); return keysResponse(); };
const sql = new DatabaseSync(':memory:');
sql.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE reposts (user_id INTEGER, status TEXT, attempted_at TEXT, created_at TEXT);
  INSERT INTO users VALUES (1,'Ana'),(3,'Ben'),(4,''),(8,'Ended');`);
const add = (...v) => sql.prepare('INSERT INTO reposts VALUES (?,?,?,NULL)').run(...v);
add(1, 'confirmed', '2026-12-21T05:00:00Z'); add(1, 'confirmed', '2026-12-28T04:59:00Z');   // first and last minute, New York
add(1, 'confirmed', '2026-12-28T05:00:00Z'); add(1, 'confirmed', '2026-12-21T04:59:00Z');   // next week, week before
add(1, 'failed', '2026-12-23T12:00:00Z'); add(1, 'skipped', '2026-12-23T12:00:00Z'); add(3, 'failed', '2026-12-23 12:00:00'); add(8, 'confirmed', '2026-12-23T12:00:00Z');
const DB = { prepare(q) { const s = sql.prepare(q); return { bind: (...a) => ({ all: async () => ({ results: s.all(...a) }) }) }; } };
const get = (auth, q = 'start=2026-12-21&end=2026-12-27') => entry.fetch(new Request('https://nexashare.com/api/weekly?' + q, { headers: auth ? { Authorization: auth } : {} }), { DB }, {});
for (const a of await refused('nexashare')) assert.equal((await get(a)).status, 401, a);
assert.equal((await get(await pass('nexashare'), 'start=2026-12-21&end=2026-12-28')).status, 400);
const r = await get(await pass('nexashare')); assert.equal(r.status, 200);
const d = await r.json();
assert.deepEqual(d.metrics.map(m => m.value), [2, 2, '50%', '1 of 3']);
assert.equal(d.metrics[0].hint, '1 the week before');
assert.deepEqual(d.table.rows, [['Ana', 2, 1, 1, { v: '67%', tone: 'amber' }], ['Ben', 0, 0, 1, { v: '0%', tone: 'red' }]]);
assert.equal(dayStart('2026-07-01'), '2026-07-01T04:00:00.000Z'); assert.equal(dayStart('2026-12-01'), '2026-12-01T05:00:00.000Z');
console.log('dash-weekly: ok');
