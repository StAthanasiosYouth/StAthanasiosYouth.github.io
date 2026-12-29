/*
 * What a member's points are worth to them now (owner 2026-12-29). Two separate questions, model.js answers both:
 *   the points: open or frozen (eligibility): by the service's age, or as a Primary Admin set it for the account.
 *     Frozen covers every point, whoever gave it; with it there is no attendance code either.
 *   the store: may they order (storeAccess)? Never while frozen; open points alone don't allow it outside the age.
 */

import { retry } from '../lib/db.js';
import { eligibility, ageLock, storeAccess, rulesFrom } from '../account/model.js';

/* COMPETITIONS §20.2: a row a member may count: not a credit still held back. Alias the ledger as l. */
export const HELD_SQL = "NOT EXISTS (SELECT 1 FROM submissions s WHERE 'sub:' || s.id = l.ref AND s.released_ms IS NULL)";

export const visibleSum = async (db, participantId, seasonId) => (seasonId
  ? await retry(() => db.prepare(`SELECT COALESCE(SUM(l.amount), 0) AS n FROM points_ledger l WHERE l.participant_id = ? AND l.season_id = ? AND ${HELD_SQL}`).bind(participantId, seasonId).first('n')) : 0);

/*
 * One account's wallet in a season: balance (always the whole of it), frozen, allowed (may order now),
 * refusal (why not, in the member's words), lock (the points' own lock: attendance and store)
 */
export async function walletOf(db, account, settings, seasonId, now = Date.now()) {
  const rules = rulesFrom(settings);
  const balance = await visibleSum(db, account.id, seasonId);
  const store = storeAccess(account, rules, now);
  return {
    balance, frozen: eligibility(account, rules, now).state !== 'eligible' && balance > 0,
    allowed: store.allowed, refusal: store.text, lock: ageLock(account, rules, now)
  };
}

/* how many of a person's points are frozen (the admin's lists); e: their eligibility */
export const frozenPart = (balance, e) => (e.state === 'guest' && balance > 0 ? balance : 0);

export const ageSettings = async db => Object.fromEntries((await retry(() => db.prepare("SELECT key, value FROM settings WHERE key IN ('age_min', 'age_max', 'age_warn_days')").all())).results.map(r => [r.key, r.value]));
