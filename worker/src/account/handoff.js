/*
 * «ادخل التطبيق بحسابي اللي على الموقع» (docs/APP-PLAN.md): the Android app opens the site's account page, the person
 * says yes there, and the app gets a sign-in of its own. No email, no password, and no session ever leaves the browser.
 *
 *   the app     keeps a random secret, opens /account/#app/<challenge>        (challenge = SHA-256 of the secret)
 *   the site    POST /v1/account/app/code   { challenge }                     signed in → a code: 2 minutes, one use
 *   the app     POST /v1/account/app/redeem { code, verifier, device }        → a device session, like a sign-in
 *
 * A code is worth nothing without the secret (RFC 7636), so a link someone else sends, or another app that catches the
 * code, gets no account.
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { sha256 } from '../lib/hash.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { gate, accountViewOf, newDeviceStmts } from './routes.js';
import { newSession, requireAccount, deviceKeyOf } from './session.js';
import { sameHex } from './secret.js';

const TTL_MS = 2 * 60000;
const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;   // 32 bytes, base64url

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const challengeOf = async verifier => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

export async function appCode(ctx) {
  const settings = await gate(ctx);
  const { session, account } = await requireAccount(ctx, settings);
  const challenge = String((ctx.body || {}).challenge || '');
  if (!SECRET_RE.test(challenge)) throw new ApiError('bad', 'challenge');
  // a shared computer's short sign-in never turns into a phone's long one
  if (session.kind !== 'device') throw new ApiError('not_allowed', 'shared', { message: 'إنت داخل هنا على إنه جهاز مشترك. ادخل التطبيق بالإيميل والباسورد.' });
  await limit(ctx, 'acct.app.code', account.id, 10, 3600);
  const now = Date.now();
  const code = base64url(crypto.getRandomValues(new Uint8Array(32)));
  await retry(async () => ctx.env.DB.batch([
    ctx.env.DB.prepare('DELETE FROM app_handoffs WHERE expires_ms < ? OR participant_id = ?').bind(now, account.id),
    ctx.env.DB.prepare('INSERT INTO app_handoffs (code_hash, challenge, participant_id, session_id, pw_version, created_ms, expires_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256('app-handoff|' + code), challenge, account.id, session.id, account.pw_version, now, now + TTL_MS)
  ]));
  return { code };
}

export async function appRedeem(ctx) {
  const settings = await gate(ctx);
  const body = ctx.body || {};
  const code = String(body.code || '');
  const verifier = String(body.verifier || '');
  await limit(ctx, 'acct.app.redeem', clientIp(ctx.request), 30, 3600);
  if (!SECRET_RE.test(code) || !SECRET_RE.test(verifier)) throw new ApiError('expired', 'shape');
  const db = ctx.env.DB;
  const now = Date.now();
  // taken out as it is read: a second try, right or wrong, finds nothing
  const row = await db.prepare('DELETE FROM app_handoffs WHERE code_hash = ? RETURNING *').bind(await sha256('app-handoff|' + code)).first();
  if (!row || row.expires_ms <= now || !sameHex(await challengeOf(verifier), row.challenge)) throw new ApiError('expired', 'handoff');
  const account = await retry(() => db.prepare(`SELECT p.* FROM participants p JOIN account_sessions s ON s.participant_id = p.id
    WHERE p.id = ? AND s.id = ? AND s.revoked_at IS NULL AND s.expires_at > ?`).bind(row.participant_id, row.session_id, now).first());
  if (!account || account.pw_version !== row.pw_version) throw new ApiError('expired', 'session ended');
  if (account.status === 'blocked') throw new ApiError('blocked');
  if (account.status !== 'active') throw new ApiError('expired', 'account');
  const session = await newSession(ctx, account, 'device', settings, now, await deviceKeyOf(body.device));
  await retry(async () => db.batch([session.stmt, ...await newDeviceStmts(db, account, session, now)]));
  return { session: { token: session.token, kind: session.kind, expiresAt: session.expiresAt }, account: accountViewOf(account, settings, now) };
}
