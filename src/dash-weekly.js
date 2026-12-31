// GET /api/weekly: one week's reposts for the weekly board. Read-only; only the board's signature
// opens it (dash-auth.js). Same source and rate as our own reports: the reposts table, confirmed /
// (confirmed + failed), New York days. Ended clients are left out.
import { dashAuthorized, weekFrom } from './dash-auth.js';
import { isEndedClient } from './ended-clients.js';
import { REPORT_TIME_ZONE, rate } from './reporting.js';

export const DASH_WEEKLY_PATH = '/api/weekly';
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** The instant a calendar day starts in New York. */
export function dayStart(day) {
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: REPORT_TIME_ZONE, hour: 'numeric', hourCycle: 'h23' });
  const t = [4, 5].map(h => new Date(`${day}T0${h}:00:00Z`)).find(d => Number(hour.format(d)) === 0);
  return t.toISOString();
}

export async function weekFigures(db, w) {
  const { results = [] } = await db.prepare(`SELECT u.id, COALESCE(NULLIF(u.name, ''), 'User ' || u.id) AS name,
      SUM(CASE WHEN r.status = 'confirmed' AND r.t >= datetime(?) THEN 1 ELSE 0 END) AS confirmed,
      SUM(CASE WHEN r.status = 'failed' AND r.t >= datetime(?) THEN 1 ELSE 0 END) AS failed,
      SUM(CASE WHEN r.status = 'confirmed' AND r.t < datetime(?) THEN 1 ELSE 0 END) AS prev
    FROM users u LEFT JOIN (SELECT user_id, status, datetime(COALESCE(attempted_at, created_at)) AS t FROM reposts) r
      ON r.user_id = u.id AND r.t >= datetime(?) AND r.t < datetime(?)
    GROUP BY u.id`).bind(dayStart(w.start), dayStart(w.start), dayStart(w.start), dayStart(w.prevStart), dayStart(w.after)).all();
  const n = v => Number(v || 0);
  return results.filter(u => !isEndedClient(u.id)).map(u => ({ name: u.name, confirmed: n(u.confirmed), failed: n(u.failed), prev: n(u.prev) }));
}

export function boardWeek(users) {
  const sum = k => users.reduce((n, u) => n + u[k], 0), confirmed = sum('confirmed'), failed = sum('failed'), prev = sum('prev');
  const pct = (c, f) => { const r = rate(c, f); return r == null ? null : `${Math.round((c / (c + f)) * 100)}%`; };
  // No failure = green, some = orange, only failures = red: the same rule as the weekly e-mail.
  const tone = (c, f) => (!c && !f ? 'grey' : !f ? 'green' : c ? 'amber' : 'red');
  const active = users.filter(u => u.confirmed || u.failed || u.prev);
  return {
    metrics: [
      { label: 'Confirmed reposts', value: confirmed, tone: confirmed >= prev ? 'green' : 'amber', hint: `${prev} the week before` },
      { label: 'Failed attempts', value: failed, tone: tone(confirmed, failed) === 'grey' ? 'grey' : failed ? 'amber' : 'green' },
      { label: 'Success rate', value: pct(confirmed, failed), tone: tone(confirmed, failed) },
      { label: 'Users with a repost', value: `${users.filter(u => u.confirmed).length} of ${users.length}`, tone: 'grey' },
    ],
    table: { columns: ['User', 'Confirmed', 'Week before', 'Failed', 'Success'], rows: active.sort((a, b) => b.confirmed - a.confirmed || a.name.localeCompare(b.name)).map(u => [u.name, u.confirmed, u.prev, u.failed, { v: pct(u.confirmed, u.failed), tone: tone(u.confirmed, u.failed) }]) },
    sourceNote: 'reposts confirmed by LinkedIn, New York days',
  };
}

export async function handleDashWeekly(request, env) {
  if (request.method !== 'GET') return reply({ error: 'Method not allowed' }, 405);
  if (!(await dashAuthorized(request.headers.get('authorization'), 'nexashare'))) return reply({ error: 'Unauthorized' }, 401);
  const w = weekFrom(request.url);
  if (!w) return reply({ error: 'start and end must be a Monday-to-Sunday week' }, 400);
  try { return reply(boardWeek(await weekFigures(env.DB, w))); }
  catch (error) { console.error('dash weekly failed', { message: error?.message }); return reply({ error: 'failed' }, 500); }
}
