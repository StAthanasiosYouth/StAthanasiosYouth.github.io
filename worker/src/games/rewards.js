/*
 * A finished session's people and their points (docs/PHASE10-PLAN.md; the owner, 2027-01-02: the same way as attendance).
 * The score in the game is never points: an admin sees who played, sets how many, and presses. Nobody else can.
 *
 * Who played: a phone signed in to an account brings it; a team's members may put their own accounts under it
 * (public.js gamesWith); the admin adds the rest, usually from that day's attendance. One person is in one seat.
 *
 *   GET  /v1/admin/games/sessions/:id                               games.view    the seats in order, and their people
 *   POST /v1/admin/games/sessions/:id/people { seat, personIds }    points.edit   seat null = out of this session
 *   POST /v1/admin/games/sessions/:id/points { items: [{ personId, amount }] }   points.edit   once per person per session
 */

import { ApiError } from '../lib/http.js';
import { limit } from '../lib/ratelimit.js';
import { retry, cairoText } from '../lib/db.js';
import { activityStmt } from '../lib/activity.js';
import { heldScope } from '../lib/perms.js';
import { activeSeason, ledgerStmt } from '../points/ledger.js';
import { ageSettings } from '../points/wallet.js';
import { ageLock, rulesFrom, normName } from '../account/model.js';
import { requireGamesAdmin } from './access.js';

const PID = /^p-[a-z2-7]{8}$/;
const MAX_POINTS = 1000;
const MAX_PEOPLE = 500;
const NIGHT_MS = 5 * 3600000;       // after midnight is still the same meeting (account/attendance.js)
const bad = (field, message) => new ApiError('invalid', field, { field, message });
const keyOf = (session, person) => 'game:' + session + ':' + person;

const PEOPLE = `SELECT g.seat, g.via, p.id, p.name, p.phone, p.email, p.birth_date, p.status, p.eligibility_override, p.is_servant, p.avatar_key, p.avatar_version, l.amount AS points
  FROM game_people g JOIN participants p ON p.id = g.participant_id LEFT JOIN points_ledger l ON l.idem_key = 'game:' || g.session_id || ':' || g.participant_id
  WHERE g.session_id = ? ORDER BY g.at_ms, p.name`;

async function ended(ctx) {
  await requireGamesAdmin(ctx);
  await limit(ctx, 'games.admin', ctx.actor.email, 120, 60);
  const s = await retry(() => ctx.env.DB.prepare(`SELECT s.*, COALESCE(p.name, h.name) AS host_name FROM game_sessions s LEFT JOIN game_hosts h ON h.id = s.host_id LEFT JOIN participants p ON p.id = h.participant_id WHERE s.id = ?`).bind(ctx.params.id).first());
  if (!s) throw new ApiError('not_found', 'session', { message: 'الجلسة دي مش موجودة.' });
  const result = s.result ? JSON.parse(s.result) : null;
  if (s.status !== 'ended' || !result || !result.places) throw new ApiError('not_allowed', 'session', { message: 'النتيجة بتظهر بعد ما اللعبة تخلص.' });
  return { s, seats: result.places, rounds: result.rounds || 0, day: cairoText(s.created_ms - NIGHT_MS).slice(0, 10) };
}

/* a typed name and the accounts it may be: every word of it opens the account's own words, in order */
function alike(typed, all) {
  const words = normName(typed).split(' ').filter(Boolean);
  if (!words.length || words.join('').length < 2) return [];
  return all.filter(p => words.every((w, i) => (p.words[i] || '').startsWith(w)));
}

export async function adminSession(ctx) {
  const { s, seats, rounds, day } = await ended(ctx);
  const db = ctx.env.DB;
  const sees = (await heldScope(ctx, 'participants.view')) === 'all', points = sees && (await heldScope(ctx, 'points.edit')) === 'all';
  const rules = rulesFrom(await ageSettings(db));
  const [people, everyone] = sees ? await retry(() => db.batch([
    db.prepare(PEOPLE).bind(s.id),
    db.prepare("SELECT p.id, p.name, a.id AS came FROM participants p LEFT JOIN attendance a ON a.participant_id = p.id AND a.day = ? WHERE p.status = 'active' AND p.is_servant = 0").bind(day)
  ])) : [{ results: [] }, { results: [] }];
  const used = new Set(people.results.map(p => p.id));
  const free = points ? everyone.results.filter(p => !used.has(p.id)).map(p => ({ id: p.id, name: p.name, came: !!p.came, words: normName(p.name).split(' ') })) : [];
  return {
    session: { id: s.id, title: s.title, kind: s.kind, mode: JSON.parse(s.settings).mode, host: s.host_name, createdMs: s.created_ms, endedMs: s.ended_ms, day, rounds },
    seats: seats.map((x, i) => {
      const mine = people.results.filter(p => p.seat === x.id);
      const known = mine.map(p => normName(p.name).split(' '));
      // the names they typed that are nobody's yet, and whose they may be: those who came that day first
      const typed = (x.members && x.members.length ? x.members : JSON.parse(s.settings).mode === 'team' ? [] : [x.name])
        .filter(n => { const w = normName(n).split(' '); return !known.some(k => w.every((v, j) => (k[j] || '').startsWith(v))); });
      return {
        id: x.id, name: x.name, place: x.place || i + 1, score: x.score ?? null, rights: x.rights ?? x.wins ?? null, members: x.members || [],
        people: mine.map(p => ({ id: p.id, name: p.name, phone: p.phone, email: p.email, birthDate: p.birth_date, avatar: p.avatar_key ? p.avatar_version : null, servant: !!p.is_servant, locked: (ageLock(p, rules, s.created_ms) || { why: null }).why, via: p.via, points: p.points ?? null })),
        maybe: !free.length || (JSON.parse(s.settings).mode !== 'team' && mine.length) ? [] : typed.map(n => ({ typed: n, people: alike(n, free).sort((a, b) => b.came - a.came).slice(0, 4).map(p => ({ id: p.id, name: p.name, came: p.came })) })).filter(m => m.people.length)
      };
    }),
    can: { people: sees, points }
  };
}

export async function adminSessionPeople(ctx) {
  const { s, seats } = await ended(ctx);
  const db = ctx.env.DB, seat = ctx.body.seat === null ? null : String(ctx.body.seat || ''), ids = [...new Set(Array.isArray(ctx.body.personIds) ? ctx.body.personIds.map(String) : [])];
  if (!ids.length || ids.length > 100 || ids.some(x => !PID.test(x)) || (seat !== null && !seats.some(x => x.id === seat))) throw new ApiError('bad', 'people');
  if (seat !== null && JSON.parse(s.settings).mode !== 'team' && ids.length > 1) throw bad('people', 'اللاعب ده شخص واحد بس.');
  const now = Date.now(), paid = 'NOT EXISTS (SELECT 1 FROM points_ledger WHERE idem_key = ?)';
  const clear = seat !== null && JSON.parse(s.settings).mode !== 'team'      // one person to a player: the one before goes, unless they were given points
    ? [db.prepare("DELETE FROM game_people WHERE session_id = ? AND seat = ? AND participant_id <> ? AND NOT EXISTS (SELECT 1 FROM points_ledger WHERE idem_key = 'game:' || session_id || ':' || participant_id)").bind(s.id, seat, ids[0])] : [];
  const done = await retry(() => db.batch([...clear, ...ids.map(id => (seat === null
    ? db.prepare(`DELETE FROM game_people WHERE session_id = ? AND participant_id = ? AND ${paid}`).bind(s.id, id, keyOf(s.id, id))
    : db.prepare(`INSERT INTO game_people (session_id, participant_id, seat, via, at_ms, by_admin) SELECT ?, p.id, ?, 'admin', ?, ? FROM participants p WHERE p.id = ? AND p.status = 'active' AND ${paid}
        ON CONFLICT (session_id, participant_id) DO UPDATE SET seat = excluded.seat, via = 'admin', at_ms = excluded.at_ms, by_admin = excluded.by_admin`).bind(s.id, seat, now, ctx.actor.email, id, keyOf(s.id, id))))]));
  const changed = done.slice(clear.length).reduce((n, r) => n + r.meta.changes, 0);
  if (!changed) throw new ApiError('not_allowed', 'people', { message: 'اللي أخد نقط الجلسة دي مينفعش يتنقل أو يتشال.' });
  return adminSession(ctx);
}

export async function adminSessionPoints(ctx) {
  const { s, day } = await ended(ctx);
  const db = ctx.env.DB, items = Array.isArray(ctx.body.items) ? ctx.body.items : [];
  if (!items.length || items.length > MAX_PEOPLE) throw bad('items', 'مفيش حد تضيفله نقط.');
  if (items.some(x => !x || !PID.test(String(x.personId)) || !Number.isInteger(x.amount) || x.amount < 1 || x.amount > MAX_POINTS)) throw bad('items', 'النقط لازم تبقى رقم من ١ لـ ١٠٠٠.');
  if (new Set(items.map(x => x.personId)).size !== items.length) throw new ApiError('bad', 'twice');
  const season = await activeSeason(db);
  if (!season) throw new ApiError('final', 'no active season', { message: 'مفيش موسم نقط شغال دلوقتي.', hint: 'افتح موسم من «المواسم» وجرّب تاني.' });
  const rules = rulesFrom(await ageSettings(db));
  const people = (await retry(() => db.prepare(PEOPLE).bind(s.id).all())).results;
  const may = new Set(people.filter(p => !p.is_servant && !ageLock(p, rules, s.created_ms)).map(p => p.id));
  const giving = items.filter(x => may.has(x.personId));
  if (!giving.length) throw new ApiError('not_allowed', 'people', { message: 'النقط للي لعبوا وفي سن الخدمة بس.' });
  const now = Date.now(), guard = 'EXISTS (SELECT 1 FROM game_people g JOIN participants p ON p.id = g.participant_id WHERE g.session_id = ? AND g.participant_id = ? AND p.is_servant = 0)';
  let given = 0;
  for (let i = 0; i < giving.length; i += 40) {
    const done = await retry(() => db.batch(giving.slice(i, i + 40).map(x => ledgerStmt(db, {
      participantId: x.personId, seasonId: season.id, amount: x.amount, kind: 'manual', note: 'لعبة «' + s.title + '» ' + day, notePublic: true, ref: 'game:' + s.id,
      idemKey: keyOf(s.id, x.personId), actor: ctx.actor.email, now, guard, guardBinds: [s.id, x.personId]
    }))));
    given += done.reduce((n, r) => n + r.meta.changes, 0);
  }
  if (given) await retry(() => activityStmt(db, { at: now, actor: ctx.actor.email, actorName: ctx.actor.name, action: 'points.adjust', entityType: 'livegame', entityId: s.id, entityTitle: s.title, summary: 'ضاف نقط لعبة «' + s.title + '»', changes: { day, people: given } }).run());
  return { given, skipped: items.length - given };
}
