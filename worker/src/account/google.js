/*
 * «كمّل بحساب Google» (owner, 2027-01-01): the sign-up code sometimes lands in Spam, so Google says whose address it is
 * and no message is needed. The code path stays as it was, for everyone else. Every account still has the password the
 * site makes (owner, same day: the Primary Admin sees it, changes it and hands it out), never the person's own Google
 * password, which nobody here sees.
 *
 *   POST /v1/account/google { credential, shared?, device? }              → has an account: signed in, { exists, session, account }
 *                                                                           has none: { exists: false, email, name }
 *   POST /v1/account/google { credential, check: true }                   → { exists, email } only (before a reset)
 *   POST /v1/account/google { credential, phone, name, birthDate, hp }    → a new account: { email, password, … } once
 *   POST /v1/account/google { credential, reset: true }                   → «نسيت الباسورد»: a new password, as after a code
 *
 * The credential is a Google access token (the page has a button of its own look, and Google's ID-token button can't be
 * restyled). It counts only if Google says it was made for OUR client: a token some other site got for this person is
 * refused. It can read a name and an address, nothing more, and is never kept or logged.
 *
 * Only an address Google itself runs counts (@gmail.com, or a Workspace domain: `hd`). For any other address Google
 * only says it was checked once, so it may have changed hands since: that one goes through the code.
 */

import { ApiError } from '../lib/http.js';
import { retry } from '../lib/db.js';
import { randomId, base32Id, pseudonym } from '../lib/hash.js';
import { activityStmt } from '../lib/activity.js';
import { limit, clientIp } from '../lib/ratelimit.js';
import { memberEmailStmt } from '../notify/member.js';
import { cleanEmail, validEmail, canonEmail, phoneParts, checkName, normName, checkBirthDate } from './model.js';
import { generatePassword, passwordHash, passwordEncrypt } from './secret.js';
import { newSession, deviceKeyOf } from './session.js';
import { gate, accountViewOf, newDeviceStmts, findByCanon, invalid, uniqueField, issuePassword } from './routes.js';

export const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
export const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

const again = () => invalid('google', 'دخول جوجل خلص وقته. دوس على الزرار تاني.');
const yes = v => v === true || v === 'true';

async function ask(ctx, url, init) {
  const res = await ctx.fetch(url, init);
  if (res.status >= 500 || res.status === 429) throw new ApiError('error', 'google ' + res.status);
  if (!res.ok) throw again();   // an hour-old form, or a made-up token
  return res.json();
}

/* → { email, name, hd } of the person Google says pressed the button here */
async function personOf(ctx, credential) {
  const clientId = ctx.env.GOOGLE_MEMBER_CLIENT_ID;
  if (!clientId) throw new ApiError('error', 'GOOGLE_MEMBER_CLIENT_ID not set');
  if (typeof credential !== 'string' || !/^[\x21-\x7e]{20,2048}$/.test(credential)) throw again();
  const info = await ask(ctx, TOKENINFO_URL + '?access_token=' + encodeURIComponent(credential));
  if (info.aud !== clientId || !(Number(info.expires_in) > 0) || !info.sub) throw again();
  const person = await ask(ctx, USERINFO_URL, { headers: { authorization: 'Bearer ' + credential } });
  if (person.sub !== info.sub || !person.email || !yes(person.email_verified)) throw again();
  return person;
}

export async function accountGoogle(ctx) {
  const settings = await gate(ctx);
  const body = ctx.body || {};
  const ip = clientIp(ctx.request);
  if (body.hp) throw new ApiError('bad', 'hp');
  await limit(ctx, 'acct.google', ip, 60, 3600);

  const person = await personOf(ctx, body.credential);
  const email = cleanEmail(person.email);
  if (!validEmail(email) || !(person.hd || /@(gmail|googlemail)\.com$/i.test(email))) {
    throw invalid('google', 'الإيميل ده مش من جوجل، فمحتاج كود. اكتبه وكمّل بالطريقة العادية.');
  }

  const db = ctx.env.DB;
  const now = Date.now();
  const canon = canonEmail(email);
  const account = await findByCanon(db, canon);

  if (body.reset === true) {
    if (!account) return { exists: false, email };
    if (account.status !== 'active') throw new ApiError('blocked');
    await limit(ctx, 'acct.google.reset', account.id, 5, 86400);
    return issuePassword(ctx, account, 'google', now);
  }
  const filled = body.phone != null || body.birthDate != null;
  if (account) {
    if (filled) throw new ApiError('dup_email');
    if (body.check === true) return { exists: true, email: account.email };
    if (account.status === 'blocked') throw new ApiError('blocked');
    const session = await newSession(ctx, account, body.shared === true ? 'shared' : 'device', settings, now, await deviceKeyOf(body.device));
    // an address an admin typed: its first proof is told to the Primary Admin, as with a first recovery (§6.5)
    const proof = account.email_verified_via === 'admin' ? [
      db.prepare("UPDATE participants SET email_verified_via = 'google' WHERE id = ?").bind(account.id),
      activityStmt(db, { at: now, actor: 'account', action: 'account.recovery.first', entityType: 'participant', entityId: account.id, severity: 'critical', summary: 'أول دخول بحساب جوجل على إيميل دخّله أدمن' })
    ] : [];
    await retry(async () => db.batch([session.stmt, ...await newDeviceStmts(db, account, session, now), ...proof]));
    return { exists: true, session: { token: session.token, kind: session.kind, expiresAt: session.expiresAt }, account: accountViewOf(account, settings, now) };
  }
  if (!filled || body.check === true) return { exists: false, email, name: String(person.name || '').slice(0, 80) };

  await limit(ctx, 'acct.register', ip, 30, 3600);
  await limit(ctx, 'acct.register.day', ip, 100, 86400);
  const phone = phoneParts(body.phone);
  if (!phone) throw invalid('phone', 'اكتب رقم موبايل مصري صح.');
  const name = checkName(body.name);
  if (!name.name) throw invalid('name', name.message);
  const birth = checkBirthDate(body.birthDate);
  if (!birth.birthDate) throw invalid('birthDate', birth.message);

  const id = base32Id('p-', 8);
  const password = generatePassword();
  const ipHash = await pseudonym(ctx.env, ip);
  try {
    await retry(async () => db.batch([
      db.prepare(`INSERT INTO participants (id, name, name_norm, email, email_canon, email_verified_at, email_source, email_verified_via, phone, phone_norm, birth_date, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, reg_ip_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'self', 'google', ?, ?, ?, ?, ?, 1, ?, 'self', 'self', ?, ?, ?)`)
        .bind(id, name.name, normName(name.name), email, canon, now, phone.phone, phone.phoneNorm, birth.birthDate, await passwordHash(ctx.env, password), await passwordEncrypt(ctx.env, id, 1, password), now, ipHash, now, now),
      db.prepare('INSERT INTO participant_audit (id, participant_id, at, actor, action) VALUES (?, ?, ?, ?, ?)').bind(randomId('pa-', 8), id, now, 'self', 'register'),
      activityStmt(db, { at: now, actor: 'account', action: 'account.register', entityType: 'participant', entityId: id, summary: 'حساب جديد' }),
      // a code asked for before the button was pressed is worth nothing now
      db.prepare('DELETE FROM pending_registrations WHERE email_canon = ?').bind(canon),
      memberEmailStmt(db, { kind: 'acct.welcome', participantId: id, dedupeKey: 'acct:welcome:' + id, now })
    ]));
  } catch (err) {
    const field = uniqueField(err);
    if (!field) throw err;
    throw new ApiError(field === 'email' ? 'dup_email' : 'dup_phone');
  }
  const view = accountViewOf({ id, name: name.name, status: 'active', birth_date: birth.birthDate, eligibility_override: null, email, phone: phone.phone }, settings, now);
  return { created: true, email, password, firstName: view.firstName, eligible: view.eligible, lock: view.eligibility.lock };
}
