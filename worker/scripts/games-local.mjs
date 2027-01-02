// The games on the REAL runtime (workerd, through Miniflare), on this machine only: the Worker's own code bundled, its
// Durable Object with real sockets, D1 with every migration. Nothing leaves the computer and nothing is kept.
//   node worker/scripts/games-local.mjs            serves http://localhost:8791 and prints a host's sign-in
// The pages: node tools/serve.mjs 8080, then http://localhost:8080/games/host/?api=http://localhost:8791
// Used by scripts/games-check.mjs and tests/games.e2e.mjs too (start()).
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { passwordHash, generatePassword, generateToken } from '../src/account/secret.js';
import { sha256 } from '../src/lib/hash.js';

const at = p => fileURLToPath(new URL(p, import.meta.url));
export const TRIAL = { seconds: 20, rounds: [
  { text: 'مين أول شهيد في المسيحية؟', choices: ['القديس استفانوس', 'القديس يعقوب', 'القديس بولس', 'القديس مرقس'], right: 0 },
  { text: 'كام إنجيل في العهد الجديد؟', choices: ['تلاتة', 'أربعة', 'خمسة'], right: 1 },
  { text: 'يونان كان في بطن الحوت كام يوم؟', choices: ['تلات أيام', 'سبع أيام'], right: 0 }
] };

export const QUIZ = { seconds: 20, rounds: [
  { text: 'مين أول شهيد في المسيحية؟', choices: ['القديس استفانوس', 'القديس يعقوب الرسول', 'القديس بولس الرسول', 'القديس مرقس الرسول'], right: 0 },
  { text: 'البابا أثناسيوس الرسولي هو البطريرك رقم كام؟', choices: ['الـ ١٨', 'الـ ٢٠', 'الـ ٢٤', 'الـ ٣٠'], right: 1 },
  { text: 'اجتمع مجمع نيقية المسكوني سنة كام؟', choices: ['٣٢٥', '٣٨١', '٤٣١'], right: 0 }
] };

export async function start({ port = 8791, origins = 'http://localhost:8080', on = true, seconds = 20 } = {}) {
  const out = await build({ entryPoints: [at('../src/index.js')], bundle: true, format: 'esm', target: 'es2022', write: false, external: ['cloudflare:*', 'node:*'], logLevel: 'error' });
  const pepper = crypto.randomUUID();
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port, modules: [{ type: 'ESModule', path: 'index.js', contents: out.outputFiles[0].text }],
    compatibilityDate: '2026-10-01', d1Databases: ['DB'], r2Buckets: ['PROOFS', 'MEDIA', 'FILMS', 'TUTORIALS'],
    durableObjects: { GAMES: { className: 'GameRoom', useSQLite: true } },
    bindings: { ENVIRONMENT: 'staging', ALLOWED_ORIGINS: origins, LOG_SALT: 'local', PW_PEPPER: pepper, PW_KEY: 'local', OTP_PEPPER: 'local', ADMIN_EMAILS: '' }
  }));
  await mf.ready;
  const db = await mf.getD1Database('DB');
  const dir = at('../migrations/');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    // one statement at a time, as wrangler sends them (a trigger's own statements stay together)
    const sql = readFileSync(dir + f, 'utf8').replace(/--[^\n]*/g, '');
    let part = '';
    for (const bit of sql.split(';')) {
      part += bit;
      if (/\bBEGIN\b/i.test(part) && !/\bEND\s*$/i.test(part)) { part += ';'; continue; }
      if (part.trim()) await db.prepare(part).run();
      part = '';
    }
  }
  const now = Date.now(), password = generatePassword(), content = JSON.stringify({ ...TRIAL, seconds }), snap = 'snp-' + await sha256(content);
  // the second question has a picture
  const photo = readFileSync(at('../../assets/img/intro/saint-athanasius.webp')), pic = createHash('sha256').update(photo).digest('hex');
  await (await mf.getR2Bucket('MEDIA')).put('games/' + pic, photo, { httpMetadata: { contentType: 'image/webp' } });
  const quiz = JSON.stringify({ rounds: QUIZ.rounds.map((r, i) => (i === 1 ? { ...r, pic } : r)), seconds }), qsnap = 'snp-' + await sha256(quiz);
  await db.batch([
    db.prepare("INSERT INTO games (id, kind, title, draft, snapshot_id, created_ms, updated_ms) VALUES ('gam-00000002', 'quiz', 'ليلة في إسكندرية', ?, ?, ?, ?)").bind(quiz, qsnap, now, now),
    db.prepare("INSERT INTO game_snapshots (id, game_id, kind, title, content, created_ms) VALUES (?, 'gam-00000002', 'quiz', 'ليلة في إسكندرية', ?, ?)").bind(qsnap, quiz, now),
    db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('GAMES_MODULE', ?, 0)").bind(on ? '1' : '0'),
    db.prepare("INSERT INTO games (id, kind, title, draft, snapshot_id, created_ms, updated_ms) VALUES ('gam-00000001', 'trial', 'تجربة الأساس', ?, ?, ?, ?)").bind(content, snap, now, now),
    db.prepare("INSERT INTO game_snapshots (id, game_id, kind, title, content, created_ms) VALUES (?, 'gam-00000001', 'trial', 'تجربة الأساس', ?, ?)").bind(snap, content, now),
    db.prepare("INSERT INTO game_hosts (id, username, name, pw_hash, created_ms) VALUES ('hst-00000001', 'host', 'الخادم', ?, ?)").bind(await passwordHash({ PW_PEPPER: pepper }, password), now)
  ]);
  // two accounts of the site, signed in: a servant and a member
  const tokens = {};
  for (const [who, name, servant] of [['servant', 'أبانوب سمير', 1], ['member', 'مريم عادل', 0]]) {
    tokens[who] = generateToken();
    await db.batch([
      db.prepare("INSERT INTO participants (id, name, name_norm, email, email_canon, email_source, phone, phone_norm, birth_date, status, pw_hash, pw_enc, pw_version, pw_issued_at, pw_issued_by, created_via, created_at, updated_at, is_servant) VALUES (?, ?, ?, ?, ?, 'registration', '01000000000', hex(randomblob(6)), '2008-01-01', 'active', 'x', 'x', 1, ?, 'x', 'registration', ?, ?, ?)").bind('p-' + who, name, name, who + '@example.com', who + '@example.com', now, now, now, servant),
      db.prepare("INSERT INTO account_sessions (id, participant_id, token_hash, pw_version, kind, created_at, last_seen, expires_at) VALUES (?, ?, ?, 1, 'device', ?, ?, ?)").bind('ses-' + who, 'p-' + who, await sha256(tokens[who]), now, now, now + 86400000)
    ]);
  }
  await db.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('accounts_mode', 'on', 0)").run();
  return { mf, db, tokens, pic, url: 'http://127.0.0.1:' + port, username: 'host', password, gameId: 'gam-00000001', quizId: 'gam-00000002', stop: () => mf.dispose() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start({ port: Number(process.argv[2]) || 8791 });
  console.log(`${s.url}  host: ${s.username}  password: ${s.password}`);
}
