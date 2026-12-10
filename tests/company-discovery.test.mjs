// Regression test for 1.2.28 data-first company discovery.
// Run: node tests/company-discovery.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../chrome-extension/sync-core.js', import.meta.url), 'utf8');

function extractFunction(name) {
  const start = source.search(new RegExp(`(?:async )?function ${name}\\(`));
  assert.ok(start !== -1, `${name} must exist in sync-core.js`);
  let depth = 0;
  let opened = false;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') { depth++; opened = true; }
    if (source[i] === '}') depth--;
    if (opened && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Could not extract ${name}`);
}

const helpers = new Function(
  `${extractFunction('activityTimeMs')}\n${extractFunction('sortPostsNewestFirst')}\n` +
  `${extractFunction('discoverCompanyPostsViaData')}\n` +
  'return { activityTimeMs, sortPostsNewestFirst, discoverCompanyPostsViaData };'
)();

// Snowflake ids decode to publish time (verified live against MAbSilico on 2026-10-17).
assert.equal(new Date(helpers.activityTimeMs('7515313026304987136')).toISOString().slice(0, 16), '2026-10-12T07:30');
assert.equal(helpers.activityTimeMs('t1abc'), 0);

// LinkedIn's company feed is not chronological; NexaShare must act on the newest post first.
const feedOrder = ['7515313026304987136', '7511326459089698816', '7512791310504792065', '7472954520310906880'].map(id => ({ id }));
assert.deepEqual(helpers.sortPostsNewestFirst(feedOrder).map(post => post.id), [
  '7515313026304987136', '7512791310504792065', '7511326459089698816', '7472954520310906880'
]);
// Text-hash ids (DOM fallback) keep their original order.
const hashed = [{ id: 'tb' }, { id: 'ta' }];
assert.deepEqual(helpers.sortPostsNewestFirst(hashed), hashed);

// discoverCompanyPostsViaData against a mocked LinkedIn session.
const html = '<code>{&quot;entityUrn&quot;:&quot;urn:li:fsd_company:18152652&quot;,&quot;universalName&quot;:&quot;mabsilico&quot;}' +
  ' voyagerFeedDashOrganizationalPageUpdates.22f65769d754b16c73f7c9d9a8d2fd46 urn:li:fsd_company:999</code>';
const api = JSON.stringify({ included: [
  { entityUrn: 'urn:li:activity:7511326459089698816' },
  { entityUrn: 'urn:li:activity:7515313026304987136', commentary: { text: { text: 'New assay platform #Biotech' } } },
  { entityUrn: 'urn:li:activity:7515313026304987136' }
] });
const calls = [];
globalThis.document = { cookie: 'lang=v=2; JSESSIONID="ajax:123"; li_at=x' };
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url, options });
  const body = url.startsWith('/company/') ? html : api;
  return { ok: true, status: 200, url: 'https://www.linkedin.com' + url.split('?')[0], text: async () => body };
};

const found = await helpers.discoverCompanyPostsViaData('mabsilico');
assert.equal(found.ok, true, found.reason);
assert.deepEqual(found.posts.map(post => post.id), ['7515313026304987136', '7511326459089698816']);
assert.equal(found.posts[0].url, 'https://www.linkedin.com/feed/update/urn:li:activity:7515313026304987136/');
assert.equal(found.posts[0].text, 'New assay platform #Biotech');
assert.equal(found.posts[0].textStatus, 'available');
assert.equal(found.posts[1].textStatus, 'unavailable');
assert.equal(found.posts[1].textReason, 'company_data_commentary_missing');
assert.match(calls[1].url, /organizationalPage%3A18152652\)/, 'uses the page id nearest the vanity, not other companies on the page');
assert.match(calls[1].url, /queryId=voyagerFeedDashOrganizationalPageUpdates\.22f65769/);
assert.equal(calls[1].options.headers['csrf-token'], 'ajax:123');

// Signed-out sessions must fall back cleanly, never throw.
globalThis.document = { cookie: '' };
const signedOut = await helpers.discoverCompanyPostsViaData('mabsilico');
assert.equal(signedOut.ok, false);
assert.equal(signedOut.reason, 'no_csrf');

// The sync loop must try data discovery before the DOM parser for company sources.
assert.match(source, /func: discoverCompanyPostsViaData/);
assert.ok(source.indexOf('func: discoverCompanyPostsViaData') < source.indexOf('const readiness = await waitForLinkedInPosts(tabId);'));

console.log('company-discovery tests passed');

// 1.2.36: a source saved under an old vanity that LinkedIn redirects to its current one
// (phitech-bioinformatics -> phitech-bio) must still resolve the page id from the
// redirected page, instead of failing with no_page_id and falling back to the DOM.
{
  const redirectedHtml = '<code>{"entityUrn":"urn:li:fsd_company:4242","universalName":"phitech-bio"}' +
    ' voyagerFeedDashOrganizationalPageUpdates.22f65769d754b16c73f7c9d9a8d2fd46</code>';
  const redirectedCalls = [];
  globalThis.document = { cookie: 'JSESSIONID="ajax:123"' };
  globalThis.fetch = async (url, options = {}) => {
    redirectedCalls.push({ url, options });
    if (url.startsWith('/company/')) {
      return { ok: true, status: 200, url: 'https://www.linkedin.com/company/phitech-bio/posts/?feedView=all&viewAsMember=true', text: async () => redirectedHtml };
    }
    return { ok: true, status: 200, url: 'https://www.linkedin.com' + url, text: async () => JSON.stringify({ included: [{ entityUrn: 'urn:li:activity:7515313026304987136' }] }) };
  };
  const redirected = await helpers.discoverCompanyPostsViaData('phitech-bioinformatics');
  assert.equal(redirected.ok, true, 'redirected vanity must resolve: ' + redirected.reason);
  assert.match(redirectedCalls[1].url, /organizationalPage%3A4242\)/);
  assert.equal(redirected.canonicalVanity, 'phitech-bio', 'reports the vanity LinkedIn redirected to');
}

// 1.2.36: discovery_failed diagnostics must say why the data route fell back and carry a
// text-free skeleton of the page structure, so an unrecognized layout can be patched.
{
  const failedBlocks = source.split("crypto.randomUUID(), 'discovery_failed'").slice(1).map(block => block.slice(0, 700));
  assert.equal(failedBlocks.length, 2);
  for (const block of failedBlocks) assert.match(block, /discoveryFallbackReason/, 'discovery_failed records the data-route fallback reason');
  assert.match(source, /stage === 'discovery_failed'[\s\S]{0,200}func: layoutSkeleton/, 'skeleton only captured for discovery failures');

  const skeletonHelpers = new Function(`${extractFunction('layoutSkeleton')}\nreturn { layoutSkeleton };`)();
  const node = (tag, attrs = {}, cls = '', children = [], text = 'PRIVATE TEXT') => ({
    tagName: tag, className: cls, children, textContent: text, innerText: text,
    getAttributeNames: () => Object.keys(attrs), getAttribute: name => attrs[name] ?? null
  });
  const card = node('DIV', { 'data-urn': 'urn:li:activity:7515313026304987136', 'data-view-name': 'feed-full-update', 'aria-label': 'Jane Doe post' }, 'feed-shared-update-v2 abc123 x y z', [
    node('A', { href: 'https://www.linkedin.com/feed/update/urn:li:activity:7515313026304987136/?trk=secret' }),
    node('SPAN', {}, 'break-words')
  ]);
  const main = node('MAIN', { role: 'main' }, 'scaffold', [card]);
  globalThis.document = { querySelector: selector => (selector === 'main' ? main : null), body: main };
  const skeleton = skeletonHelpers.layoutSkeleton();
  const flat = JSON.stringify(skeleton);
  assert.ok(Array.isArray(skeleton) && skeleton.length === 4, 'one entry per element');
  assert.equal(skeleton[1].tag, 'div');
  assert.equal(skeleton[1].depth, 1);
  assert.deepEqual(skeleton[1].cls, ['feed-shared-update-v2', 'abc123', 'x']);
  assert.equal(skeleton[1].attrs['data-view-name'], 'feed-full-update');
  assert.equal(skeleton[1].attrs['data-urn'], 'urn:li:activity', 'urn kept as a type only, never the id');
  assert.equal(skeleton[2].attrs.href, '/feed/update/', 'links kept as a path shape only');
  assert.ok(!/PRIVATE TEXT|Jane Doe|7515313026304987136|secret/.test(flat), 'no page text, names, ids or query strings');
  globalThis.document = { querySelector: () => null, body: null };
  assert.deepEqual(skeletonHelpers.layoutSkeleton(), []);
}
console.log('company-discovery 1.2.36 checks passed');
