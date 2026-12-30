// Gershon.AI subject standard (2026-12-01): TOOL by Gershon.AI - CLIENT - What - el1 · el2
//   node tests/email-subjects.test.mjs
import assert from 'node:assert/strict';
import { gaSubject, companyFor, personLabel, toolFromExtensionName } from '../src/email-subjects.js';
import { buildHeldReportsAlert } from '../src/client-report-gate.js';
import { buildWatchedReleaseEmail } from '../src/extension-release-notice.js';

assert.equal(gaSubject('NexaShare', 'WALLIX', 'Daily report 2026-12-01', ['⚠ Red', 'Jane Doe', '0% success']),
  'NexaShare by Gershon.AI - WALLIX - Daily report 2026-12-01 - ⚠ Red · Jane Doe · 0% success');
assert.equal(gaSubject('NexaShare', '', 'X', ['', null, 'a']), 'NexaShare by Gershon.AI - Gershon Consulting - X - a');

// CLIENT is a company, never a person.
assert.equal(companyFor({ email: 'olivier@attia.com', name: 'Olivier Attia' }), 'Gershon Consulting');
assert.equal(companyFor({ email: 'markus.bernasconi@amphasys.com', name: 'Markus Bernasconi' }), 'Amphasys');
assert.equal(companyFor({ email: 'tcakir@gmail.com', name: 'Tunahan Cakir' }), 'PhiTech');
assert.equal(companyFor({ email: 'jane@acme.io', name: 'Jane' }), 'Acme');
assert.equal(companyFor({ email: 'jane@gmail.com', name: 'Jane Doe' }), 'Unknown company');
assert.equal(companyFor({ email: 'jane@gmail.com', name: 'Jane Doe' }, 'Personal account'), 'Personal account');
assert.equal(companyFor({ email: 'jane@gmail.com', name: 'Jane Doe', company: 'Acme Corp' }), 'Acme Corp');
assert.equal(personLabel({ name: 'Jane Doe (Acme)', email: 'j@acme.io' }), 'Jane Doe');
assert.equal(personLabel({ email: 'j@acme.io' }), 'j@acme.io');
assert.equal(toolFromExtensionName('Radar (Sales Nav Collector)'), 'Radar');

// One held client -> that client's company; no [prefix] in the subject.
const one = buildHeldReportsAlert([{ user: { id: 7, name: 'Markus Bernasconi', email: 'markus.bernasconi@amphasys.com' }, causes: [], today: {} }], { reportDate: '2026-12-01', from: 'a', to: 'b' });
assert.equal(one.subject, 'NexaShare by Gershon.AI - Amphasys - Client report held 2026-12-01 ET - ⚠ 1 held, not sent to client · operator-side failures to fix');

const watched = buildWatchedReleaseEmail({ name: 'Linalysis (LinkedIn Analytics)', setup: 'https://linalysis.net' }, { version: '0.4.0', notes: [] }, '0.3.9');
assert.equal(watched.subject, 'Linalysis by Gershon.AI - All clients - New Chrome extension 0.4.0 - update all clients');

for (const s of [one.subject, watched.subject]) assert.doesNotMatch(s, /^\[|\bTEST\b|\[\d+\]/);
console.log('email subjects: all checks passed');

// src/index.js: internal registration notice (always report@) uses the standard; user-facing mails untouched.
import { readFileSync } from 'node:fs';
const indexSrc = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
assert.ok(indexSrc.includes("const REGISTRATION_NOTIFICATION_TO = 'report@gershonconsulting.com';"));
assert.match(indexSrc, /REGISTRATION_NOTIFICATION_FROM = '[^']+@gershon\.ai>'/); // only verified Resend domain
assert.ok(indexSrc.includes("subject: gaSubject(TOOL, companyFor(user, 'Unknown company'), 'New registration', [name]),"));
assert.ok(!indexSrc.includes('subject: `New NexaShare registration'));
assert.equal(gaSubject('NexaShare', companyFor({ email: 'jane@acme.io', name: 'Jane Doe' }, 'Unknown company'), 'New registration', ['Jane Doe']),
  'NexaShare by Gershon.AI - Acme - New registration - Jane Doe');
console.log('email-subjects.test.mjs: ok');
