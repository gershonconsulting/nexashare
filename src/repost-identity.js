// Stable identity of a LinkedIn post that exposes no activity id.
// chrome-extension/sync-core.js carries the same function inside each injected page function
// (injected code cannot import); tests/repost-identity.test.mjs fails if a copy differs.
export function repostTextKey(value, limit = 300) {
  // Identity of a post read from LinkedIn's page. It must be the same whether Chrome returned
  // the text with or without line breaks (an unpainted window returns none), and tomorrow as
  // well as today: page header, "2d" age, Follow labels and reaction counts are not part of it.
  let s = String(value || '').toLowerCase().replace(/[\s\u200b-\u200f\ufeff\u00ad•·]+/g, '');
  const parts = s.split(/feedpost|postdufild['’]actualité|feedbeitrag|beitragimfeed|publicacióndelfeed|postdelfeed/);
  if (parts.length > 1) s = parts[0].length > 400 ? parts[0] : parts[1];
  s = s.replace(/^.{0,60}?(?:sortby:|classerpar:|sortierennach:)(?:top|recent|populaire|récent|relevanteste)?/, '');
  const footer = s.search(/(?:like|j['’]aime|gefälltmir|recomendar|consiglia)(?:comment|kommentieren|comentar|repost|teilen)/);
  if (footer > 0) s = s.slice(0, footer);
  return s
    .replace(/\d[\d,.]*(?:reactions?|réactions?|comments?|commentaires?|kommentare?|reposts?|republications?)/g, '')
    .replace(/\d{1,3}(?:minutes?|mois|min|mo|sem|std|tage?|hours?|days?|weeks?|months?|yr|hr|[smhdwyj])/g, '')
    .replace(/follow(?:ing)?|suivre|folgen|edited|modifié|bearbeitet|…more|…voirplus|…plus|…mehranzeigen/g, '')
    .replace(/[\d,.]+$/, '')
    .slice(0, limit);
}

/** True when this person already has a confirmed repost of the same text (any id scheme). */
export async function alreadyConfirmedByText(db, userId, postText) {
  const key = repostTextKey(postText, 1200);
  if (key.length < 40) return false;
  // Compare the body, not the author's name and headline, which every post of a person shares.
  const probe = key.length >= 320 ? key.slice(180, 320) : key;
  const { results = [] } = await db.prepare(
    `SELECT post_text FROM reposts
     WHERE user_id = ? AND status IN ('confirmed','already_reposted') AND COALESCE(post_text,'') != ''
       AND created_at > datetime('now','-90 days') ORDER BY id DESC LIMIT 400`
  ).bind(userId).all();
  return results.some(row => repostTextKey(row.post_text, 1200).includes(probe));
}
