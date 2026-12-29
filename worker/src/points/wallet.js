/*
 * What a member's points are worth to them now (owner 2026-12-28, 2026-12-29).
 * In the service's age: the whole balance. Outside it every point is frozen, except those a Primary Admin gave by
 * hand (points_ledger.always_open): these stay usable, and the store takes orders up to them. Any Primary Admin counts.
 * A servant's points are frozen whoever gave them.
 */

import { retry } from '../lib/db.js';
import { eligibility, ageLock, rulesFrom } from '../account/model.js';

/* COMPETITIONS §20.2: a row a member may count: not a credit still held back. Alias the ledger as l. */
export const HELD_SQL = "NOT EXISTS (SELECT 1 FROM submissions s WHERE 'sub:' || s.id = l.ref AND s.released_ms IS NULL)";

/*
 * The ledger replayed, oldest first → { total, open }. A deduction by a Primary Admin, or an order made outside the
 * age (both always_open), comes out of the open points first; anything else out of the ordinary ones first.
 */
export function openOf(rows) {
  let ordinary = 0;
  let open = 0;
  for (const { amount, always_open: flag } of rows) {
    if (amount >= 0) {
      if (flag) open += amount;
      else ordinary += amount;
      continue;
    }
    let left = -amount;
    if (!flag) {
      const own = Math.min(Math.max(0, ordinary), left);
      ordinary -= own;
      left -= own;
    }
    const taken = Math.min(open, left);
    open -= taken;
    ordinary -= left - taken;
  }
  const total = ordinary + open;
  return { total, open: Math.max(0, Math.min(open, total)) };
}

/*
 * One account's wallet in a season:
 *   total       every point   ·   usable: what can be spent now
 *   balance     the number the member is shown: the usable part when there is one, else everything (frozen)
 *   frozen      everything is frozen   ·   frozenPoints: how much is
 *   allowed     may order now   ·   lock: the age lock on points and store, null once there is something to spend
 */
export async function walletOf(db, account, settings, seasonId, now = Date.now()) {
  const rules = rulesFrom(settings);
  const state = eligibility(account, rules, now).state;
  const lock = ageLock(account, rules, now);
  const rows = seasonId ? (await retry(() => db.prepare(`SELECT l.amount, l.always_open FROM points_ledger l WHERE l.participant_id = ? AND l.season_id = ? AND ${HELD_SQL} ORDER BY l.created_ms, l.id`).bind(account.id, seasonId).all())).results : [];
  const { total, open } = openOf(rows);
  const usable = state === 'eligible' ? total : lock ? open : 0;
  const opened = !!lock && usable > 0;
  return {
    state, total, usable, balance: opened ? usable : total, frozen: state !== 'eligible' && !opened && total > 0,
    frozenPoints: state === 'eligible' ? 0 : Math.max(0, total - usable), allowed: state === 'eligible' || opened, opened, lock: opened ? null : lock
  };
}

/* the same for many people at once: { participant id: open points }, only those who have any */
export async function openPoints(db, seasonId) {
  const { results } = await retry(() => db.prepare(`SELECT participant_id, amount, always_open FROM points_ledger WHERE season_id = ?
    AND participant_id IN (SELECT participant_id FROM points_ledger WHERE season_id = ? AND always_open = 1) ORDER BY created_ms, id`).bind(seasonId, seasonId).all());
  const by = new Map();
  for (const r of results) by.set(r.participant_id, [...(by.get(r.participant_id) || []), r]);
  return new Map([...by].map(([id, rows]) => [id, openOf(rows).open]).filter(([, open]) => open > 0));
}

/* how many of a person's points are frozen (the admin's lists); p: { id, balance }, e: their eligibility */
export const frozenPart = (p, e, open) => (e.state !== 'guest' || !(p.balance > 0) ? 0 : Math.max(0, p.balance - (e.source === 'servant' ? 0 : open.get(p.id) || 0)));

export const ageSettings = async db => Object.fromEntries((await retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('age_min', 'age_max', 'age_warn_days')").all())).results.map(r => [r.key, r.value]));
