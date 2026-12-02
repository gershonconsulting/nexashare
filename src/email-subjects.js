// NexaShare e-mail subjects per the Gershon.AI standard (approved by Olivier 2026-12-01):
//   TOOL by Gershon.AI - CLIENT - What the email is about - Major elements
// CLIENT is a company, never a person (the person goes in Major elements); "All clients" for
// multi-client mail; "Gershon Consulting" for Gershon's own operations. Problems start the
// Major elements with "⚠ ". No [prefixes] in the subject. Spec: gershonconsulting/radar
// EMAIL_SUBJECT_STANDARD.md. src/ga-subject.js is a verbatim copy of radar's helper.
import { gaSubject, clientOf, personOf } from './ga-subject.js';

export { gaSubject };
export const TOOL = 'NexaShare';

const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr',
  'live.com', 'live.fr', 'msn.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com',
  'gmx.com', 'gmx.de', 'gmx.net', 'web.de', 'orange.fr', 'free.fr', 'laposte.net', 'sfr.fr', 'mail.com', 'yandex.com'
]);
// Accounts not in the shared client list that belong to a known company.
const EXTRA = { 'olivier@attia.com': 'Gershon Consulting', 'attia.com': 'Gershon Consulting' };

/** Company for a NexaShare user ({ email, name, company? }). Known Gershon clients first, then the
 *  user's company field, then the e-mail domain (not for free-mail). Never returns a person. */
export function companyFor(user = {}, fallback = 'Unknown company') {
  const email = String(user.email || '').trim().toLowerCase();
  const name = String(user.name || '').trim();
  const domain = email.includes('@') ? email.split('@')[1] : '';
  if (EXTRA[email] || EXTRA[domain]) return EXTRA[email] || EXTRA[domain];
  for (const key of [email, name]) {
    if (!key) continue;
    const company = clientOf(key);
    if (company && company.toLowerCase() !== key.toLowerCase()) return company;
  }
  const own = String(user.company || '').trim();
  if (own) return own;
  if (domain && !FREE_MAIL.has(domain)) {
    const label = domain.replace(/^(www|mail|email|mx)\./, '').split('.')[0];
    if (label) return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return fallback;
}

/** Person label for Major elements. */
export function personLabel(user = {}) {
  return personOf(user.name) || String(user.email || '').trim() || 'Unknown user';
}

/** Tool name from a watched extension name, e.g. "Radar (Sales Nav Collector)" -> "Radar". */
export function toolFromExtensionName(name) {
  return String(name || '').replace(/\s*\([^)]*\)\s*$/, '').trim() || TOOL;
}
