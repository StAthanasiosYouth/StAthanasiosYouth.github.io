/*
 * «تفاصيل الموسم» (owner 2027-01-02): GET /v1/admin/points/seasons/:id (points.view) — what happened in one season, the
 * one that runs or one that ended. All of it is read from the append-only ledger, so a closed season says the same for ever.
 *
 *   given    points people got (competitions, attendance, games, an admin)
 *   taken    what an admin or a corrected result took back
 *   spent    store orders, less those refunded
 *   left     given - taken - spent: the sum of the balances (a transfer moves points, it makes none)
 *
 * Attendance and new accounts carry no season: they count between the season before's closing and this one's.
 */

import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { eligibility, rulesFrom } from '../account/model.js';
import { ageSettings, frozenPart } from './wallet.js';
import { seasonView, compTitle, fromOf } from './ledger.js';

const SEASON_ID = /^sea-[a-z0-9-]{3,40}$/;
export const PEOPLE_MAX = 500;
const HOUR = 3600000;
const dayOf = ms => cairoText(ms).slice(0, 10);

export async function adminSeasonDetails(ctx) {
  const db = ctx.env.DB;
  const id = String(ctx.params.id);
  const season = SEASON_ID.test(id) ? await retry(() => db.prepare('SELECT * FROM seasons WHERE id = ?').bind(id).first()) : null;
  if (!season) throw new ApiError('not_found', 'season');
  const planned = season.status === 'planned';
  const end = season.closed_ms || Date.now();
  const before = planned ? null : await retry(() => db.prepare("SELECT MAX(closed_ms) AS ms FROM seasons WHERE status = 'closed' AND id <> ? AND closed_ms < ?").bind(id, end).first('ms'));
  const from = before || 0;

  const [sources, people, comps, prizes, hours, admins, attended, joined] = (await retry(() => db.batch([
    db.prepare(`SELECT kind, substr(ref, 1, 11) AS ref, SUM(MAX(amount, 0)) AS up, SUM(MIN(amount, 0)) AS down, COUNT(*) AS moves
      FROM points_ledger WHERE season_id = ? GROUP BY kind, substr(ref, 1, 11)`).bind(id),
    db.prepare(`SELECT l.participant_id AS pid, SUM(l.amount) AS final,
        SUM(CASE WHEN l.kind NOT IN ('spend', 'refund', 'transfer') THEN MAX(l.amount, 0) ELSE 0 END) AS given,
        -SUM(CASE WHEN l.kind IN ('spend', 'refund') THEN l.amount ELSE 0 END) AS spent,
        p.id, p.name, p.birth_date, p.status, p.eligibility_override, p.is_servant, p.avatar_key, p.avatar_version
      FROM points_ledger l LEFT JOIN participants p ON p.id = l.participant_id
      WHERE l.season_id = ? GROUP BY l.participant_id ORDER BY final DESC, given DESC, p.name`).bind(id),
    db.prepare(`SELECT l.comp_id AS id, SUM(l.amount) AS points, COUNT(DISTINCT l.participant_id) AS people, MAX(l.created_ms) AS at,
        (SELECT v.meta FROM comp_versions v WHERE v.comp_id = l.comp_id ORDER BY v.version DESC LIMIT 1) AS meta
      FROM points_ledger l WHERE l.season_id = ? AND l.kind NOT IN ('manual', 'transfer', 'spend', 'refund') GROUP BY l.comp_id ORDER BY points DESC`).bind(id),
    db.prepare(`SELECT item_id AS id, MAX(item_name) AS name, SUM(status <> 'cancelled') AS orders, SUM(status = 'fulfilled') AS done,
        SUM(status IN ('pending', 'approved')) AS open, SUM(status = 'cancelled') AS cancelled, SUM(CASE WHEN status <> 'cancelled' THEN cost ELSE 0 END) AS points
      FROM redemptions WHERE season_id = ? GROUP BY item_id ORDER BY orders DESC, points DESC`).bind(id),
    db.prepare(`SELECT created_ms / ${HOUR} AS h, SUM(CASE WHEN kind NOT IN ('spend', 'refund', 'transfer') THEN MAX(amount, 0) ELSE 0 END) AS given,
        -SUM(CASE WHEN kind IN ('spend', 'refund') THEN amount ELSE 0 END) AS spent, COUNT(*) AS moves
      FROM points_ledger WHERE season_id = ? GROUP BY h ORDER BY h`).bind(id),
    db.prepare(`SELECT l.actor AS email, MAX(a.name) AS name, SUM(MAX(l.amount, 0)) AS given, SUM(MIN(l.amount, 0)) AS taken, COUNT(DISTINCT l.participant_id) AS people, COUNT(*) AS moves
      FROM points_ledger l LEFT JOIN admins a ON a.email = l.actor
      WHERE l.season_id = ? AND l.kind = 'manual' AND COALESCE(l.ref, '') NOT LIKE 'attendance:%' AND COALESCE(l.ref, '') NOT LIKE 'game:%' GROUP BY l.actor ORDER BY given DESC`).bind(id),
    db.prepare('SELECT day, COUNT(*) AS n FROM attendance WHERE scanned_ms > ? AND scanned_ms <= ? GROUP BY day ORDER BY day').bind(planned ? end : from, end),
    db.prepare('SELECT COUNT(*) AS n FROM participants WHERE created_at > ? AND created_at <= ?').bind(planned ? end : from, end)
  ]))).map(r => r.results);

  const sums = { comp: 0, attendance: 0, game: 0, admin: 0 };
  let taken = 0, spent = 0, moves = 0;
  for (const s of sources) {
    const kind = fromOf(s);
    moves += s.moves;
    if (kind === 'store') spent -= s.up + s.down;
    else if (kind !== 'transfer') { sums[kind] += s.up; taken -= s.down; }
  }
  const rules = rulesFrom(await ageSettings(db));
  const list = people.map(p => ({
    id: p.id || '', name: p.name || '', avatar: p.avatar_key ? p.avatar_version : null, servant: !!p.is_servant,
    given: p.given, spent: p.spent, final: p.final, frozen: !season.closed_ms && p.id ? frozenPart(p.final, eligibility(p, rules)) : 0
  }));
  const days = new Map();
  for (const h of hours) {
    const day = dayOf(h.h * HOUR), d = days.get(day) || { day, given: 0, spent: 0, moves: 0 };
    d.given += h.given; d.spent += h.spent; d.moves += h.moves;
    days.set(day, d);
  }
  const given = sums.comp + sums.attendance + sums.game + sums.admin;
  const holders = list.filter(p => p.final > 0);
  const left = list.reduce((n, p) => n + p.final, 0);
  return {
    season: seasonView(season),
    // when it really ran; '' = it was the first, so nothing says when it began
    ran: { from: before ? dayOf(before) : days.size ? [...days.keys()][0] : '', to: season.closed_ms ? dayOf(season.closed_ms) : '' },
    totals: {
      given, taken, spent, left, moves, people: list.length, holders: holders.length, top: list.length ? list[0].final : 0,
      average: holders.length ? Math.round(holders.reduce((n, p) => n + p.final, 0) / holders.length) : 0,
      frozen: list.reduce((n, p) => n + p.frozen, 0), frozenPeople: list.filter(p => p.frozen).length, joined: joined[0].n
    },
    sources: sums,
    people: list.slice(0, PEOPLE_MAX),
    comps: comps.map(c => ({ id: c.id || '', title: compTitle(c.meta), points: c.points, people: c.people, at: c.at })),
    prizes,
    days: [...days.values()],
    admins: admins.map(a => ({ name: a.name || String(a.email || '').split('@')[0], given: a.given, taken: -a.taken, people: a.people, moves: a.moves })),
    attendance: { days: attended.length, total: attended.reduce((n, d) => n + d.n, 0), best: attended.reduce((m, d) => (d.n > (m ? m.n : 0) ? d : m), null), list: attended }
  };
}
