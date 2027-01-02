/*
 * «تفاصيل الموسم» (owner 2027-01-02): GET /v1/admin/points/seasons/:id (points.view) — what happened in one season, the
 * one that runs or one that ended. All of it is read from the append-only ledger, so a closed season says the same for ever.
 *
 *   given    points people got (competitions, attendance, games, an admin)
 *   taken    what an admin or a corrected result took back
 *   spent    store orders, less those refunded
 *   left     given - taken - spent: the sum of the balances (a transfer moves points, it makes none)
 *
 * Each person says where theirs came from and whether the account is new, for the window's filters. The running season also
 * lists the active accounts that took no points in it (none); servants take none at all.
 *
 * Attendance and new accounts carry no season: they count between the season before's closing and this one's.
 */

import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { eligibility, rulesFrom } from '../account/model.js';
import { ageSettings, frozenPart } from './wallet.js';
import { seasonView, compTitle, fromOf } from './ledger.js';

const SEASON_ID = /^sea-[a-z0-9-]{3,40}$/;
export const PEOPLE_MAX = 2000;
const HOUR = 3600000;
const dayOf = ms => cairoText(ms).slice(0, 10);
const COMP_KINDS = "l.kind NOT IN ('manual', 'transfer', 'spend', 'refund')";

/* the season, and when it ran: after the season before's closing, until its own */
async function seasonOf(ctx) {
  const db = ctx.env.DB, id = String(ctx.params.id);
  const season = SEASON_ID.test(id) ? await retry(() => db.prepare('SELECT * FROM seasons WHERE id = ?').bind(id).first()) : null;
  if (!season) throw new ApiError('not_found', 'season');
  const planned = season.status === 'planned';
  const end = season.closed_ms || Date.now();
  const before = planned ? null : await retry(() => db.prepare("SELECT MAX(closed_ms) AS ms FROM seasons WHERE status = 'closed' AND id <> ? AND closed_ms < ?").bind(id, end).first('ms'));
  return { season, before, from: planned ? end : before || 0, end };
}

const cardOf = (p, rules, from, end) => {
  const e = p.id ? eligibility(p, rules) : { state: 'gone', source: '' };
  return { id: p.id || '', name: p.name || '', avatar: p.avatar_key ? p.avatar_version : null, servant: !!p.is_servant, state: e.state, source: e.source, joined: p.created_at || 0, isNew: !!p.id && p.created_at > from && p.created_at <= end };
};

/*
 * GET /v1/admin/points/seasons/:id/part/:part (owner 2027-01-02): one card of the page in full, a row for each person in
 * each thing: who came each day, who ordered each prize, who took points from each competition and each game.
 * g is the thing (a day, a prize, a competition, a game's session); things are in the order of their newest row.
 */
const PERSON = 'p.id, p.name, p.birth_date, p.status, p.eligibility_override, p.is_servant, p.avatar_key, p.avatar_version, p.created_at';
const PARTS = {
  attendance: `SELECT a.day AS g, a.scanned_ms AS at, a.via, (SELECT SUM(l.amount) FROM points_ledger l WHERE l.participant_id = a.participant_id AND l.season_id = ? AND l.kind = 'manual' AND l.ref = 'attendance:' || a.day) AS points, ${PERSON}
    FROM attendance a LEFT JOIN participants p ON p.id = a.participant_id WHERE a.scanned_ms > ? AND a.scanned_ms <= ?`,
  prizes: `SELECT r.item_id AS g, r.item_name AS title, r.created_ms AS at, r.status AS state, r.cost AS points, ${PERSON}
    FROM redemptions r LEFT JOIN participants p ON p.id = r.participant_id WHERE r.season_id = ?`,
  comps: `SELECT l.comp_id AS g, MAX(l.created_ms) AS at, SUM(l.amount) AS points, (SELECT v.meta FROM comp_versions v WHERE v.comp_id = l.comp_id ORDER BY v.version DESC LIMIT 1) AS meta, ${PERSON}
    FROM points_ledger l LEFT JOIN participants p ON p.id = l.participant_id WHERE l.season_id = ? AND ${COMP_KINDS} GROUP BY l.comp_id, l.participant_id`,
  games: `SELECT substr(l.ref, 6) AS g, MAX(l.created_ms) AS at, SUM(l.amount) AS points, (SELECT s.title FROM game_sessions s WHERE s.id = substr(l.ref, 6)) AS title, ${PERSON}
    FROM points_ledger l LEFT JOIN participants p ON p.id = l.participant_id WHERE l.season_id = ? AND l.kind = 'manual' AND l.ref LIKE 'game:%' GROUP BY l.ref, l.participant_id`
};
const ROWS_MAX = 5000;

export async function adminSeasonPart(ctx) {
  const part = String(ctx.params.part), db = ctx.env.DB;
  if (!Object.hasOwn(PARTS, part)) throw new ApiError('not_found', 'part');
  const { season, from, end } = await seasonOf(ctx);
  const rules = rulesFrom(await ageSettings(db));
  const q = db.prepare(PARTS[part] + ' ORDER BY at DESC LIMIT ' + ROWS_MAX);
  const { results } = await retry(() => (part === 'attendance' ? q.bind(season.id, from, end) : q.bind(season.id)).all());
  const groups = new Map();
  for (const r of results) if (!groups.has(r.g)) groups.set(r.g, { id: r.g || '', title: part === 'comps' ? compTitle(r.meta) : r.title || '', day: part === 'attendance' ? r.g : dayOf(r.at) });
  return {
    part, groups: [...groups.values()],
    rows: results.map(r => ({ ...cardOf(r, rules, from, end), g: r.g || '', at: r.at, points: r.points || 0, order: r.state || '', via: r.via || '' }))
  };
}

export async function adminSeasonDetails(ctx) {
  const db = ctx.env.DB;
  const { season, before, from, end } = await seasonOf(ctx);
  const id = season.id;

  const [sources, people, comps, games, prizes, hours, admins, attended, joined, idle] = (await retry(() => db.batch([
    db.prepare(`SELECT kind, substr(ref, 1, 11) AS ref, SUM(MAX(amount, 0)) AS up, SUM(MIN(amount, 0)) AS down, COUNT(*) AS moves
      FROM points_ledger WHERE season_id = ? GROUP BY kind, substr(ref, 1, 11)`).bind(id),
    db.prepare(`SELECT l.participant_id AS pid, SUM(l.amount) AS final,
        SUM(CASE WHEN l.kind NOT IN ('spend', 'refund', 'transfer') THEN MAX(l.amount, 0) ELSE 0 END) AS given,
        -SUM(CASE WHEN l.kind IN ('spend', 'refund') THEN l.amount ELSE 0 END) AS spent,
        SUM(CASE WHEN l.kind NOT IN ('manual', 'spend', 'refund', 'transfer') THEN MAX(l.amount, 0) ELSE 0 END) AS comp,
        SUM(CASE WHEN l.kind = 'manual' AND l.ref LIKE 'attendance:%' THEN MAX(l.amount, 0) ELSE 0 END) AS attendance,
        SUM(CASE WHEN l.kind = 'manual' AND l.ref LIKE 'game:%' THEN MAX(l.amount, 0) ELSE 0 END) AS game,
        MAX(l.created_ms) AS last, p.created_at,
        p.id, p.name, p.birth_date, p.status, p.eligibility_override, p.is_servant, p.avatar_key, p.avatar_version
      FROM points_ledger l LEFT JOIN participants p ON p.id = l.participant_id
      WHERE l.season_id = ? GROUP BY l.participant_id ORDER BY final DESC, given DESC, p.name`).bind(id),
    db.prepare(`SELECT l.comp_id AS id, SUM(l.amount) AS points, COUNT(DISTINCT l.participant_id) AS people, MAX(l.created_ms) AS at,
        (SELECT v.meta FROM comp_versions v WHERE v.comp_id = l.comp_id ORDER BY v.version DESC LIMIT 1) AS meta
      FROM points_ledger l WHERE l.season_id = ? AND ${COMP_KINDS} GROUP BY l.comp_id ORDER BY points DESC`).bind(id),
    db.prepare(`SELECT substr(l.ref, 6) AS id, SUM(l.amount) AS points, COUNT(DISTINCT l.participant_id) AS people, MAX(l.created_ms) AS at, (SELECT s.title FROM game_sessions s WHERE s.id = substr(l.ref, 6)) AS title
      FROM points_ledger l WHERE l.season_id = ? AND l.kind = 'manual' AND l.ref LIKE 'game:%' GROUP BY l.ref ORDER BY at DESC`).bind(id),
    db.prepare(`SELECT item_id AS id, MAX(item_name) AS name, SUM(status <> 'cancelled') AS orders, SUM(status = 'fulfilled') AS done,
        SUM(status IN ('pending', 'approved')) AS open, SUM(status = 'cancelled') AS cancelled, SUM(CASE WHEN status <> 'cancelled' THEN cost ELSE 0 END) AS points
      FROM redemptions WHERE season_id = ? GROUP BY item_id ORDER BY orders DESC, points DESC`).bind(id),
    db.prepare(`SELECT created_ms / ${HOUR} AS h, SUM(CASE WHEN kind NOT IN ('spend', 'refund', 'transfer') THEN MAX(amount, 0) ELSE 0 END) AS given,
        -SUM(CASE WHEN kind IN ('spend', 'refund') THEN amount ELSE 0 END) AS spent, COUNT(*) AS moves
      FROM points_ledger WHERE season_id = ? GROUP BY h ORDER BY h`).bind(id),
    db.prepare(`SELECT l.actor AS email, MAX(a.name) AS name, SUM(MAX(l.amount, 0)) AS given, SUM(MIN(l.amount, 0)) AS taken, COUNT(DISTINCT l.participant_id) AS people, COUNT(*) AS moves
      FROM points_ledger l LEFT JOIN admins a ON a.email = l.actor
      WHERE l.season_id = ? AND l.kind = 'manual' AND COALESCE(l.ref, '') NOT LIKE 'attendance:%' AND COALESCE(l.ref, '') NOT LIKE 'game:%' GROUP BY l.actor ORDER BY given DESC`).bind(id),
    db.prepare('SELECT day, COUNT(*) AS n FROM attendance WHERE scanned_ms > ? AND scanned_ms <= ? GROUP BY day ORDER BY day').bind(from, end),
    db.prepare('SELECT COUNT(*) AS n FROM participants WHERE created_at > ? AND created_at <= ?').bind(from, end),
    db.prepare(`SELECT id, name, birth_date, status, eligibility_override, is_servant, avatar_key, avatar_version, created_at FROM participants p
      WHERE ? = 'active' AND status = 'active' AND NOT EXISTS (SELECT 1 FROM points_ledger l WHERE l.participant_id = p.id AND l.season_id = ?) ORDER BY created_at DESC LIMIT ${PEOPLE_MAX}`).bind(season.status, id)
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
  const card = p => cardOf(p, rules, from, end);
  const list = people.map(p => ({
    ...card(p), given: p.given, spent: p.spent, final: p.final, last: p.last,
    got: { comp: p.comp, attendance: p.attendance, game: p.game, admin: p.given - p.comp - p.attendance - p.game },
    frozen: !season.closed_ms && p.id ? frozenPart(p.final, eligibility(p, rules)) : 0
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
    none: idle.map(card),
    comps: comps.map(c => ({ id: c.id || '', title: compTitle(c.meta), points: c.points, people: c.people, at: c.at })),
    games: games.map(g => ({ id: g.id, title: g.title || '', day: dayOf(g.at), points: g.points, people: g.people })),
    prizes,
    days: [...days.values()],
    admins: admins.map(a => ({ name: a.name || String(a.email || '').split('@')[0], given: a.given, taken: -a.taken, people: a.people, moves: a.moves })),
    attendance: { days: attended.length, total: attended.reduce((n, d) => n + d.n, 0), best: attended.reduce((m, d) => (d.n > (m ? m.n : 0) ? d : m), null), list: attended }
  };
}
