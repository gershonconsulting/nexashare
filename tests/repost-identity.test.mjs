// 1.2.37 regression: the identity of a post that has no activity id.
// Until 1.2.36 the id was a hash of the page header + the post's age, so the same post got a new id
// every day (reposted again) and was never found again when Chrome returned the text without spaces.
// Run: node tests/repost-identity.test.mjs
import assert from 'node:assert/strict';
import { repostTextKey, alreadyConfirmedByText } from '../src/repost-identity.js';
import { loadPage, extractFunction, Element } from './linkedin-postcard.test.mjs';

// 1. The three injected copies are the server's function.
const flat = text => text.replace(/^export /, '').replace(/\s+/g, ' ').trim();
for (const host of ['extractCompanyPageFromDOM', 'clickAndConfirmRepostInPlace', 'openThoughtsComposer']) {
  const code = extractFunction(host);
  const start = code.indexOf('function repostTextKey(');
  assert.ok(start > 0, `${host} carries repostTextKey`);
  assert.ok(flat(code.slice(start)).startsWith(flat(repostTextKey.toString())), `${host}: the copy of repostTextKey differs from src/repost-identity.js`);
}

// 2. Same post, other day, other rendering: same key. (Synthetic text in the shapes seen in production.)
const body = 'Every rural workshop has a story, and in 2026 the first cohort of our program brought theirs to the annual summit. Here is what the organisers had to say about it.';
const spaced = age => `All Images Videos Articles Documents Sort by: Top Feed post Example Agency ${age} ${body} 12 3 comments Like Comment Repost Send`;
const glued = age => `AllImagesVideosArticlesDocumentsSort by: TopFeed postExample Agency${age}${body}12 3 commentsLikeCommentRepostSend`;
const key = repostTextKey(spaced('20h'));
assert.ok(key.startsWith('exampleagencyeveryrural'), key);
for (const text of [spaced('1d'), spaced('2d'), spaced('1w'), spaced('3mo'), glued('41m'), glued('2d'), glued('4d'), `Feed post Example Agency • 2d • ${body} 40 7 comments Like Comment Repost`]) assert.equal(repostTextKey(text), key, text.slice(0, 90));
assert.equal(repostTextKey(`Tout Images Vidéos Classer par : Populaire Post du fil d’actualité Example Agency 3 mois ${body}`), key);
assert.equal(repostTextKey(key), key, 'the key of a key is itself');
assert.notEqual(repostTextKey(spaced('1d').replace('rural workshop', 'coastal harbour')), key);

// 3. Page level: three posts under one feed wrapper, each its own card; old posts carry their age.
const other = 'We are opening a second laboratory in Boston next spring and we are looking for three engineers to join the team there.';
const old = 'A look back at the very first prototype that left our workshop, with thanks to everybody who believed in the project.';
const card = (n, age, text) => `<div class="c"><h2>Feed post</h2><span>Example Agency</span><span>${age}</span><p>${text}</p><div><button id="like${n}">Like</button><button id="count${n}">5 reposts</button><button id="repost${n}">Repost</button></div><div id="menu${n}" hidden><div role="button" id="instant${n}">Repost instantly</div></div></div>`;
const html = (a, b) => `<html><body><nav id="global-nav"><a href="/in/me/">Me</a></nav><main><div class="feed"><div>All Images Videos Sort by: Top</div>${card(1, a, body)}${card(2, b, other)}${card(3, '3mo', old)}</div></main></body></html>`;
const day1 = loadPage(html('20h', '2d')).extractCompanyPageFromDOM().posts;
const day2 = loadPage(html('1d', '3d')).extractCompanyPageFromDOM().posts;
assert.equal(day1.length, 3, 'one entry per post, not one for the whole feed');
assert.deepEqual(day1.map(post => post.id), day2.map(post => post.id), 'ids do not change overnight');
assert.deepEqual(day1.map(post => post.ageDays), [0, 2, 90]);

// 4. Discovery ran in an unpainted window (no line breaks), reposting in a painted one, and the reverse.
const inner = Object.getOwnPropertyDescriptor(Element.prototype, 'innerText');
const unpainted = work => { Object.defineProperty(Element.prototype, 'innerText', { configurable: true, get() { return this.hasAttribute('hidden') ? '' : this.childNodes.map(node => typeof node === 'string' ? node : node.innerText).join(''); } }); try { return work(); } finally { Object.defineProperty(Element.prototype, 'innerText', inner); } };
const gluedPosts = unpainted(() => loadPage(html('20h', '2d')).extractCompanyPageFromDOM().posts);
assert.deepEqual(gluedPosts.map(post => post.id), day1.map(post => post.id));
for (const target of [gluedPosts[1], day1[1]]) {
  const page = loadPage(html('1d', '3d'));
  page.document.byId('repost2').onClick = () => page.document.byId('menu2').removeAttribute('hidden');
  page.document.byId('instant2').onClick = () => page.document.byId('repost2').setAttribute('aria-pressed', 'true');
  const outcome = await page.clickAndConfirmRepostInPlace(target.matchText);
  assert.equal(outcome.confirmed, true, outcome.detail);
  assert.ok(!page.document.byId('repost1').clicked && !page.document.byId('repost3').clicked, 'only the matching post is touched');
}

// 5. Server guard: a post confirmed under an old id is not reposted; a new post by the same person is.
const db = rows => ({ prepare: () => ({ bind: () => ({ all: async () => ({ results: rows.map(post_text => ({ post_text })) }) }) }) });
const headline = 'Jane Example 3d · CEO | Biostatistics, Data Management and Clinical Research Expert | Here to enhance the quality of your next study and to bring it to the finish line on time, on budget and with fewer surprises for everybody ';
const long = `${body} ${other} ${old}`;
assert.equal(await alreadyConfirmedByText(db([`All Images Sort by: Top Feed post Example Agency 20h ${long}`]), 1, `Example Agency 4d ${long}`), true);
assert.equal(await alreadyConfirmedByText(db([headline + long]), 1, headline.replace('3d', '1h') + `${other} ${old} ${other}`), false, 'same author and headline, other post');
assert.equal(await alreadyConfirmedByText(db([]), 1, long), false);
assert.equal(await alreadyConfirmedByText(db(['']), 1, ''), false);
console.log('repost identity checks passed');
