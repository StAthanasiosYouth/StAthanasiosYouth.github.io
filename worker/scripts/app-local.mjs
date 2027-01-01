// The account's server on this machine, for the Android app (docs/APP-PLAN.md): the real Worker code
// (worker/src/index.js handle) over an in-memory SQLite with every migration, accounts on. Nothing leaves the
// process and nothing is kept: no email is sent (ENVIRONMENT 'staging' + @staging.invalid: the reply carries the code).
//
//   node --experimental-sqlite worker/scripts/app-local.mjs 8790
//   flutter build apk --dart-define=API=http://10.0.2.2:8790     (the emulator's name for this computer)
//
// GET  /local/seed?email=…   gives that account bookings, points, results' place and an order to look at
// GET  /local/servant?email=… makes it a servant's account
// GET  /local/meeting?open=0 shuts attendance now (1 opens it)
// GET  /local/code?email=…    that person's attendance code; /local/came says how many times they were recorded
// GET  /local/age?email=…&n=16  makes that account n years old today
// GET  /local/confirm?ref=…  accepts a booking (or, when it is accepted already, the payment waiting in it)
// GET  /local/refuse?ref=…   refuses the same
// GET  /local/comp?slug=…&…  changes a competition: closed=1 ends it, final=1 gives its results out, start=n opens it in n minutes
// GET  /local/orders         makes every waiting order ready
// GET  /local/shop?mode=…    open, preview, closed or auto
// GET  /local/busy?n=…       the next n sent answers find the server under load
// GET  /local/bread?…       «خبزنا اليومي»: on=0 closes it (1 opens it), rest=1 leaves no program running (0 brings it back), talk=0 closes the
//                            comments, occ=id&ago=n makes that occasion fall n days ago (0 = today), lock=key locks a card
// GET  /local/news?…        the news and the rest the admin publishes: n=0 takes every item away (1 brings them back), pin=0 the pinned one,
//                            game=soon|open|ended|none, topic=0 the meeting's topic, late=n moves the meeting n minutes from now, shut=key hides that
//                            section of the home (shut= shows them all), bell=1 rings the bell with an announcement and a feast's greeting,
//                            reels=0 leaves the links of «تابعنا» without pictures
// GET  /local/films?…       on=0 closes the films (1 opens them), church=0 closes «حول كنيستنا»
//                            The films' own files come from the folder FILMS_DIR (default: films in the temp folder), as films/<slug>/<ver>/… in R2.
//                            The app's own versions too, as app/android/… (mobile/tool/release.mjs --out FILMS_DIR).
// GET  /local/end?email=…    ends every sign-in of that account, as the server would
// GET  /local/devices        the phones the server knows for its notifications, and whose they are
// GET  /local/push?what=…&id=…  a notification as Google would hand it to the app, made by the server's own code and sent to nobody:
//                            event, comp (id: its slug), news, meeting, greet, bread, occ (id: the occasion), feast, pay, came
// GET  /local/voice?…       «صوتك يهمنا»: on=0 closes it (1 opens it), full=1 uses up this minute's sends (0 gives them back), check=1 asks for the
//                            «not a robot» check (0 stops), lose=n keeps the next n messages but their answer never arrives; says how many are kept, and the last
// GET  /local/site           the site's own account page against this server (adb reverse tcp:8790 tcp:8790, and
//                            --dart-define=SITE=http://localhost:8790/, for «ادخل بحسابك اللي على الموقع»)
// a second word, check, asks for the «not a robot» check, with Cloudflare's published test keys (needs the internet).
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../src/index.js';
import { migratedDb } from '../test/d1-sqlite.mjs';
import { fakeR2 } from '../test/helpers.mjs';
import { compLiveStmts, compReleaseTick } from '../src/comp/runtime.js';
import { forgetFilmsState } from '../src/films/films.js';
import { forgetVoiceModule } from '../src/voice/public.js';
import { limit } from '../src/lib/ratelimit.js';
import { forgetOrdis, photosNow } from '../src/ordis/public.js';
import { fcmMessage, model } from '../src/push/fcm.js';
import { itemMessage } from '../src/push/screen.js';
import { occMessage, feastMessage, noteModel } from '../src/bread/notes.js';
import { greetModel } from '../src/greet/greet.js';
import { tmpdir } from 'node:os';

const port = Number(process.argv[2]) || 8790;
/** the films' bucket, read from a folder of this machine: get() with a Range, as R2 answers it */
function diskR2(dir) {
  const read = key => (/^(films|app)\/[a-z0-9._/-]+$/.test(key) && !key.includes('..') ? readFile(join(dir, key.replace(/^films\//, ''))).catch(() => null) : null);
  return {
    async head(key) { const b = await read(key); return b && { key, size: b.length }; },
    async get(key, { range } = {}) {
      const b = await read(key);
      if (!b) return null;
      const m = /^bytes=(\d+)-(\d*)$/.exec(range?.get?.('range') || ''), off = m ? Number(m[1]) : 0, end = m && m[2] ? Math.min(Number(m[2]), b.length - 1) : b.length - 1;
      return { body: new Blob([b.subarray(off, end + 1)]).stream(), size: b.length, httpEtag: '"' + b.length + '"', httpMetadata: {}, writeHttpMetadata() {}, ...(m ? { range: { offset: off, length: end - off + 1 } } : {}) };
    }
  };
}
const db = migratedDb();
await db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
for (const k of ['BOOKING_MODULE', 'PAY_REQUESTS', 'PAY_DEST']) await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, '1', 0) ON CONFLICT (key) DO UPDATE SET value = '1'").bind(k).run();
const env = {
  ENVIRONMENT: 'staging', ALLOWED_ORIGINS: 'http://localhost:' + port, LOG_SALT: 'local', ADMIN_EMAILS: '', DB: db,
  JOBS: { send: async () => {} }, PROOFS: fakeR2(), FILMS: diskR2(process.env.FILMS_DIR || join(tmpdir(), 'films')), SYNC_SECRET: 'local',
  // made for this run only
  BOOK_SECRET: crypto.randomUUID() + crypto.randomUUID(),
  PW_PEPPER: crypto.randomUUID(), OTP_PEPPER: crypto.randomUUID(), PW_KEY: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
  // Cloudflare's published always-passes test pair
  // the button shows as on the site; no one can sign in with it here
  GOOGLE_MEMBER_CLIENT_ID: 'local.apps.googleusercontent.com',
  ...(process.argv[3] === 'check' ? { TURNSTILE_SITEKEY: '1x00000000000000000000AA', TURNSTILE_SECRET: '1x0000000000000000000000000000000AA' } : {})
};

/** One notification's words, as every kind of them is really made. */
async function pushed(what, id) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()), tag = day.replaceAll('-', '');
  const item = (type, title, message, target, image) => model(itemMessage({ id: 'local-' + what, type, title, message, target, ...(image ? { image: { src: image } } : {}) }));
  const m = {
    event: () => item('activity', 'الحجز اتفتح: ' + (id || 'رحلة'), 'الأماكن محدودة، احجز مكانك من دلوقتي.', { kind: 'event', slug: id || 'back-to-university' }, 'media/2026/img-0102ece7.webp'),
    comp: () => item('competition', 'المسابقة بدأت', 'ادخل وجاوب قبل ما تقفل.', { kind: 'competition', slug: id || 'quiz-1' }),
    news: () => item('news', 'صور الرحلة نزلت', 'شوف نفسك فيها، وابعتها لصحابك.', { kind: 'none' }),
    meeting: () => item('meeting', 'الاجتماع كمان ساعة', 'مستنيينك الساعة ٨.', { kind: 'meeting' }),
    greet: () => greetModel({ id: 'greet-local', title: 'كل سنة وإنت طيب', body: 'كل أسرتك بتعيّد عليك.' }),
    bread: () => model({ kind: 'public', id: 'bread-' + day, title: 'خبزنا اليومي', body: 'كلمة النهارده مستنياك.', url: '/daily-bread/?from=push', tag: 'bread-' + tag, group: 'bread' }),
    occ: () => noteModel({ id: 'note:occ:' + day, kind: 'occ', day, ...occMessage({ id: id || 'abusefeinmartyrdom', headline: 'النهارده عيد استشهاد شفيع كنيستنا', who: 'الشهيد العظيم أبي سيفين', lead: '' }, 0, day) }),
    feast: () => noteModel({ id: 'note:feast:' + day, kind: 'feast', day, ...feastMessage({ name: 'القديسة دميانة', kind: 'شهيدة', word: '' }) }),
    pay: () => model({ kind: 'public', id: 'bkg-1', title: '⏰ ميعاد الدفع قرّب', body: 'النهارده آخر ميعاد للدفع. افتح حسابك وشوف التفاصيل.', url: '/account/#me/bookings', tag: 'book-bkg-1', group: 'reminders' }),
    came: () => model({ kind: 'public', id: 'att-1', title: 'تم تسجيل حضورك ✓', body: 'تم تسجيل حضورك في الاجتماع اليوم.', url: '/', tag: 'attendance', group: 'reminders' })
  }[what];
  return m ? fcmMessage({ token: 'nobody', platform: 'android' }, m(), 3600) : 'no such one';
}

/* Ordis's mind, on this machine: no message leaves it. A few questions get the real one's kind of answer (its marks and
   cards are read by the server's own code); «تعبت» spends the day's share, «النت» loses the connection. */
for (const [k, v] of [['ORDIS_AI', '1'], ['ORDIS_KEY_GROQ', 'local'], ['ORDIS_AI_ORDER', 'groq']]) await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(k, v).run();
const PICTURE = { src: '/media/2026/img-0102ece7.webp', thumb: '/media/2026/img-0102ece7-480.webp', w: 0, h: 0, title: 'صورة للتجربة', href: '/events/' };
const mind = said => [
  [/آية|الخبز/, '[calm] دي آية النهارده… اقراها على مهلك 💛 ⟦card:bread⟧'], [/نقطة|نقط/, '[starry] شد حيلك، المتجر مستنيك 😎 ⟦card:points⟧'],
  [/اجتماع/, '[excited] متتأخرش، أنا بعدّ الدقايق ⏳ ⟦card:meeting⟧ ⟦img:topic⟧'], [/حجز/, '[happy] أهو حجزك الجاي 🎟️ ⟦card:booking⟧ وكل الرحلات هنا ⟦/events/⟧'],
  [/صورة|photo/, '[happy] اتفضل 📸 ⟦img:' + (photosNow().local = PICTURE, 'local') + '⟧'], [/قديس/, '[calm] النهارده بنفتكر قديس عظيم 🤍 ⟦img:saint⟧'], [/كود|code/, '[confident] كودك جاهز 🔳 ⟦card:pass⟧'], [/التطبيق/, '[laughing] ما إنت فاتحه دلوقتي 😂 ⟦card:app⟧'],
  [/نكتة/, '[laughing] مرة روبوت راح الاجتماع بدري… عشان يلحق الفيشة اللي جنب الشباك 🔌😂'], [/صفحات|pages/, '[wink] عندك «نقاطي» ⟦/points/⟧ و«صوتك يهمنا» ⟦/your-voice-matters/⟧ و⟦/news/⟧ ⟦x⟧']
].find(([r]) => r.test(said))?.[1] || '[happy] سمعتك: «' + said + '» 😄';
const heard = [];
const thinks = async (url, init) => {
  if (!String(url).startsWith('https://api.groq.com/')) throw new Error('this server calls nobody: ' + url);
  const { messages } = JSON.parse(init.body), said = messages.at(-1).content;
  heard.push({ system: messages[0].content, turns: messages.length - 1 });
  if (/تعبت|tired/.test(said)) return new Response('{}', { status: 429 });
  return Response.json({ choices: [{ message: { content: mind(said) } }], usage: { total_tokens: 1 } });
};

const wall = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
async function seed(id) {
  const now = Date.now();
  const run = (sql, ...v) => db.prepare(sql).bind(...v).run();
  const booking = async (n, title, days, status, total, paid) => {
    await run("INSERT INTO event_cfg (id, slug, title, start_at, end_ms, booking, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?)", 'evt-' + n, 'local-' + n, title, wall(days) + 'T06:00', now + days * 86400000, JSON.stringify({ payment: { mode: 'installments', finalDueAt: wall(days - 5) + 'T20:00' } }), now);
    await run("INSERT INTO bookings (id, ref, event_id, participant_id, source, status, name, phone, requested, seats_requested, quoted_total, amount_due, price_rev, request_key, reject_reason, created_at, created_ms, updated_ms) VALUES (?, ?, ?, ?, 'site', ?, 'تجربة', '+201000000000', '{}', 1, ?, ?, '', ?, ?, '', ?, ?)",
      'bkg-' + n, 'B-LOCA' + n, 'evt-' + n, id, status, total, status === 'pending' ? null : total, 'bk-' + n, status === 'rejected' ? 'العدد اكتمل' : null, now - n, now);
    if (paid) await run("INSERT INTO payments (id, booking_id, event_id, kind, amount, received_at, received_ms, recorded_at, recorded_ms, recorded_by, idem_key) VALUES (?, ?, ?, 'payment', ?, '', ?, '', ?, 'local', ?)", 'pay-' + n, 'bkg-' + n, 'evt-' + n, paid, now, now, 'pk-' + n);
  };
  const out = [];
  await run("DELETE FROM seasons WHERE status = 'active'");   // the empty one the migrations open with
  const step = async (name, f) => { try { await f(); out.push(name + ' ok'); } catch (e) { out.push(name + ': ' + e.message); } };
  await step('season', () => run("INSERT INTO seasons (id, name, status, start_at, end_at, created_ms, updated_ms) VALUES ('sea-1', 'موسم الشتا', 'active', ?, ?, 0, 0)", wall(-60) + 'T00:00', wall(30) + 'T00:00'));
  await step('points', () => run("INSERT INTO points_ledger (id, participant_id, season_id, amount, kind, ref, idem_key, actor, created_ms) VALUES ('led-1', ?, 'sea-1', 80, 'manual', 'x:1', 'k1', 'system', ?)", id, now - 86400000));
  await step('order', () => run("INSERT INTO redemptions (id, item_id, item_name, participant_id, season_id, cost, status, request_key, created_ms, updated_ms) VALUES ('r-0000000001', 'itm-1', 'ميدالية البابا أثناسيوس', ?, 'sea-1', 30, 'approved', 'k-1', ?, ?)", id, now, now));
  await step('trip', () => booking(1, 'رحلة دير الأنبا أنطونيوس', 22, 'confirmed', 900, 300));
  await step('conference', () => booking(2, 'مؤتمر الشتا', 40, 'pending', 1200, 0));
  await step('refused', () => booking(3, 'يوم رياضي', 12, 'rejected', 100, 0));
  await step('past', () => booking(4, 'رحلة Back to University', -99, 'confirmed', 300, 300));
  return out;
}

/* the published events, as the admin's publish leaves them: one of every kind of booking */
const SERVANTS = [
  { id: 'srv-local001', name: 'خادم تجريبي', role: 'أمين الرحلة', image: null, wa: 'https://wa.me/201000000000', methods: ['cash', 'wallet', 'instapay'] },
  { id: 'srv-local002', name: 'خادم الخزنة', role: '', image: null, wa: null, methods: ['cash'] }
];
const METHODS = [{ key: 'cash', label: 'كاش' }, { key: 'wallet', label: 'محفظة', needsProof: true, online: true }, { key: 'instapay', label: 'إنستاباي', needsProof: true, online: true }];
const cat = (key, label, price, extra = {}) => ({ key, label, group: 'adult', price, seat: true, min: 0, max: 5, note: '', ...extra });
const event = (n, slug, kind, title, days, booking, extra = {}) => ({
  schema: 1, v: 'local' + n, id: 'evt-pub000' + n, slug, kind, title, shortTitle: '', summary: '', body: 'فعالية تجريبية على الجهاز ده بس.', theme: 'azure', cover: null, gallery: [],
  startAt: wall(days) + 'T07:00', endAt: wall(days) + 'T22:00', location: { name: 'كنيسة تجريبية', url: 'https://maps.google.com/' }, terms: '', partner: null,
  booking: { online: true, opensAt: '', closesAt: wall(days - 1) + 'T22:00', capacity: 40, perBookingMax: 5, collectNames: false, payment: { mode: 'full' }, methods: METHODS, servants: SERVANTS, ...booking }, ...extra
});
const picture = (name, width, h) => ({ src: 'assets/img/guide/' + name + '.webp', thumb: 'assets/img/guide/' + name + '.webp', w: width, h, alt: '' });
const events = [
  event(1, 'local-trip', 'trip', 'رحلة تجريبية بالقسط', 20, { collectNames: true, pricing: { mode: 'group', categories: [cat('applicant', 'الحاجز', 600, { min: 1, max: 1 }), cat('adult', 'فرد إضافي', 600), cat('child', 'طفل', 300, { group: 'child', note: 'من ٤ لـ ١٢ سنة' })] }, payment: { mode: 'installments', minFirst: 200, finalDueAt: wall(15) + 'T22:00' } },
    { cover: picture('conference-poster', 540, 960), gallery: [picture('meet-2026-05-10', 540, 670), picture('meet-2026-04-19', 540, 670)], terms: 'الحجز بيتأكد بعد الدفع.\nالاسترجاع ممكن لحد أسبوع قبل الرحلة.', theme: 'ember' }),
  event(2, 'local-family', 'conference', 'مؤتمر تجريبي بالسن', 35, { requireAccount: false, participants: true, bookerAge: { min: 14, max: 40 }, ageCompanionsFree: true, pricing: { mode: 'group', categories: [cat('adult', 'كبير', 500, { min: 1 }), cat('child', 'طفل', 250, { group: 'child', ageMin: 4, ageMax: 12 }), cat('baby', 'أقل من ٤', 0, { group: 'child', ageMin: 0, ageMax: 3 })] } }),
  event(3, 'local-free', 'funday', 'يوم تجريبي مجاني', 10, { pricing: { mode: 'single', categories: [cat('applicant', 'فرد', 0, { min: 1 })] }, methods: [], servants: [] }, { theme: 'emerald' }),
  event(4, 'local-members', 'trip', 'رحلة لأصحاب الحسابات', 27, { requireAccount: true, pricing: { mode: 'single', categories: [cat('applicant', 'فرد', 100, { min: 1 })] } }, { theme: 'rose' }),
  event(5, 'local-soon', 'funday', 'يوم لسه ما اتفتحش', 50, { opensAt: wall(12) + 'T19:00', pricing: { mode: 'single', categories: [cat('applicant', 'فرد', 150, { min: 1 })] } }, { theme: 'emerald' })
];

/* the competitions: every kind of question and every state. The same wall clock as the site: Cairo. */
const cairo = ms => new Date(Date.now() + ms).toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 16).replace(' ', 'T');
const DAY = 86400000;
const cairoDate = days => cairo(days * DAY).slice(0, 10);
const QUESTIONS = [
  { id: 'q1', type: 'single', text: 'مين اللي قاد الشعب في عبور البحر الأحمر؟', help: 'سفر الخروج، إصحاح ١٤.', media: picture('meet-2026-05-10', 540, 670), required: true, points: 10, choices: [{ id: 'a', text: 'هارون' }, { id: 'b', text: 'موسى' }, { id: 'c', text: 'يشوع' }], correct: 'b', explanation: 'رفع موسى عصاه فانشق البحر.', review: '' },
  { id: 'q2', type: 'truefalse', text: 'البابا أثناسيوس هو البابا العشرون.', help: '', media: null, required: true, points: 10, choices: [], correct: 't', explanation: '', review: '' },
  { id: 'q3', type: 'multi', text: 'مين من دول كتب إنجيل؟', help: 'ممكن أكتر من إجابة.', media: null, required: true, points: 10, choices: [{ id: 'a', text: 'مرقس' }, { id: 'b', text: 'بولس' }, { id: 'c', text: 'لوقا' }], correct: ['a', 'c'], explanation: '', review: '' },
  { id: 'q4', type: 'info', text: 'السؤالين اللي جايين عن تلاميذ المسيح.', help: '', media: null, required: false, points: 0, choices: [], correct: null, explanation: '', review: '' },
  { id: 'q5', type: 'number', text: 'كام تلميذ اختارهم المسيح؟', help: '', media: null, required: true, points: 10, choices: [], correct: 12, explanation: '', review: '' },
  { id: 'q6', type: 'short', text: 'مين التلميذ اللي مشي على الميه؟', help: '', media: null, required: false, points: 10, choices: [], correct: ['بطرس', 'سمعان'], explanation: '', review: '' }
];
const LONG = { id: 'q7', type: 'long', text: 'اكتب آية بتشجعك.', help: '', media: null, required: false, points: 5, choices: [], correct: null, explanation: '', review: 'manual' };
const comp = (n, slug, title, from, to, more = {}, questions = QUESTIONS) => ({ schema: 1, id: 'c-local00' + n, slug, v: 'v1', title, shortTitle: '', description: 'مسابقة تجريبية على الجهاز ده بس.', instructions: 'اقرا السؤال كويس.\nتقدر ترجع لأي سؤال قبل ما تبعت.', ctaLabel: '', banner: null, icon: null, theme: 'azure', startAt: cairo(from), endAt: to === null ? '' : cairo(to), resultsAt: '', participation: 'registered', scoring: true, resultShow: 'both', answersShow: 'immediately', answersAt: '', showPoints: true, wallet: true, attempts: 1, layout: 'paged', shuffleQ: false, shuffleC: false, timeLimit: 0, maxSubmissions: 0, successText: '', questions, ...more });
const comps = [
  comp(1, 'local-week', 'مسابقة الأسبوع التجريبية', -DAY, 2 * DAY, { banner: picture('meet-2026-04-19', 540, 670), timeLimit: 20, theme: 'gold' }),
  comp(2, 'local-page', 'مسابقة في صفحة واحدة', -DAY, 5 * DAY, { layout: 'single', attempts: 2, theme: 'emerald' }, QUESTIONS.slice(0, 3)),
  comp(3, 'local-held', 'مسابقة نتيجتها بعدين', -DAY, 6 * DAY, { resultsAt: cairo(8 * DAY), answersShow: 'afterResults', theme: 'night' }, [QUESTIONS[1], LONG]),
  comp(4, 'local-quick', 'مسابقة سريعة', -DAY, 7 * DAY, { timeLimit: 1, theme: 'ember' }, QUESTIONS.slice(1, 2)),
  comp(5, 'local-open', 'استبيان من غير درجات', -DAY, null, { scoring: false, wallet: false, resultShow: 'none', answersShow: 'never', showPoints: false, instructions: '', theme: 'rose' }, [{ ...LONG, required: true }]),
  comp(6, 'local-soon', 'مسابقة عيد الميلاد التجريبية', 3 * DAY, 13 * DAY, { theme: 'rose' }),
  comp(7, 'local-old', 'مسابقة خلصت', -20 * DAY, -9 * DAY, { theme: 'ember' })
];
const live = new Map(comps.map(c => [c.slug, { slug: c.slug, compId: c.id, version: c.v, def: c, closedAt: '', finalizedAt: '' }]));
const publicComp = ({ questions, shuffleQ, shuffleC, maxSubmissions, ...c }) => ({ ...c, questionCount: questions.filter(q => q.type !== 'info').length, totalPoints: questions.reduce((n, q) => n + q.points, 0) });
const shop = { on: true, mode: 'open', opensAt: '', closesAt: cairo(6 * DAY) };
const setting = (k, v) => db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(k, v).run();
async function store() {
  for (const [k, v] of [['SHOP_MODE', shop.mode], ['SHOP_CLOSES_AT', shop.closesAt], ['SHOP_ALLOW_CANCEL', '1']]) await setting(k, v);
  const items = [['دفتر تأملات', 'دفتر صغير عليه شعار الأسرة', null, 40, 5, null, 'هدايا'], ['مج الأسرة', '', { id: 'img-local001' }, 80, 3, 1, 'هدايا'], ['كتاب الأجبية', '', null, 60, null, null, 'كتب'], ['تيشيرت الأسرة', 'كل المقاسات', null, 150, 0, null, 'لبس']];
  // a prize's picture is one of the admin's library that was published
  await db.prepare("INSERT INTO draft_rows (kind, id, pos, kver, data, hash, updated_ms) VALUES ('media', 'img-local001', 0, 1, ?, 'h', 0)").bind(JSON.stringify({ id: 'img-local001', path: 'assets/img/guide/meet-2026-05-10.webp', width: 540, height: 670, publishedAt: '2026-12-01 10:00' })).run();
  for (const [i, [name, text, image, cost, stock, per, kind]] of items.entries()) await db.prepare('INSERT INTO store_items (id, name, description, image, cost, stock, per_person, category, ord, active, created_ms, updated_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1)').bind('i-0000000' + i, name, text, image && JSON.stringify(image), cost, stock, per, kind, i).run();
}

const strip = ({ schema, body, gallery, location, terms, ...rest }) => ({ ...rest, location: { name: location.name }, booking: rest.booking && { online: rest.booking.online, opensAt: rest.booking.opensAt, closesAt: rest.booking.closesAt } });

/* what the admin publishes beside them: the site's own file, with news, a topic and a game of its own to look at */
const published = JSON.parse(await readFile(new URL('../../content.json', import.meta.url), 'utf8'));
const said = { news: true, pin: true, game: 'open', topic: true, late: null, shut: '', bell: false, reels: true };
const HOUR = 3600000, sunday = (new Date(cairo(0).slice(0, 10) + 'T12:00Z').getUTCDay() || 0), next = (7 - sunday) % 7 || (cairo(0).slice(11) > '21:59' ? 7 : 0);
const news = () => [
  { id: 'n-pin', title: 'الاجتماع الجاي في القاعة الكبيرة', summary: 'الدخول من الباب الجانبي.', body: 'القاعة اللي فوق فيها شغل الأسبوع ده.', image: null, icon: 'map', link: null, badge: '', featured: false, pinned: said.pin, tone: 'alert', publishAt: cairo(-2 * HOUR), expireAt: '' },
  { id: 'n-lead', title: 'صور يوم تجريبي نزلت', summary: 'شوف نفسك فيها وابعتها لصحابك.', body: 'كل صور اليوم.\n\nالفقرات والألعاب والقعدة على البحر.', image: { ...picture('meet-2026-05-10', 540, 670), alt: 'صورة تجريبية' }, icon: '', link: { url: 'https://example.com/', label: 'شوف الصور' }, badge: 'جديد', featured: true, pinned: false, tone: 'info', publishAt: cairo(-40 * 60000), expireAt: '' },
  { id: 'n-trip', title: 'الحجز فتح للرحلة التجريبية', summary: 'الأماكن محدودة.', body: '', image: picture('conference-poster', 540, 960), icon: '', link: { url: 'https://stathanasiosyouthsafaga.social/events/local-trip/', label: 'احجز مكانك' }, badge: '', featured: false, pinned: false, tone: 'info', publishAt: cairo(-DAY), expireAt: '' },
  { id: 'n-old', title: 'خبر من أسبوعين', summary: '', body: 'كلام الخبر.', image: null, icon: 'music', link: { url: 'https://stathanasiosyouthsafaga.social/competitions/', label: 'ادخل المسابقات' }, badge: '', featured: false, pinned: false, tone: 'info', publishAt: cairo(-15 * DAY), expireAt: '' },
  { id: 'n-later', title: 'خبر لسه وقته ما جاش', summary: '', body: '', image: null, icon: 'star', link: null, badge: '', featured: false, pinned: false, tone: 'info', publishAt: cairo(DAY), expireAt: '' },
  { id: 'n-gone', title: 'خبر خلص وقته', summary: '', body: '', image: null, icon: 'star', link: null, badge: '', featured: false, pinned: false, tone: 'info', publishAt: cairo(-9 * DAY), expireAt: cairo(-DAY) }
];
const bell = () => [
  { id: 'b-new', type: 'important', title: 'إعلان تجريبي', message: 'كلام الإعلان.', image: picture('meet-2026-04-19', 540, 670), target: { kind: 'news', id: 'n-lead' }, publishAt: cairo(-HOUR), expireAt: '' },
  { id: 'b-game', type: 'game', title: 'تحدي تجريبي', message: '', image: null, target: { kind: 'game', id: 'g-local' }, publishAt: cairo(-DAY), expireAt: '' },
  { id: 'b-old', type: 'meeting', title: 'اجتماع قديم', message: '', image: null, target: { kind: 'meeting' }, publishAt: cairo(-9 * DAY), expireAt: '' },
  { id: 'b-gone', type: 'news', title: 'خلص وقته', message: '', image: null, target: null, publishAt: cairo(-2 * DAY), expireAt: cairo(-DAY) },
  { id: 'b-later', type: 'news', title: 'لسه وقته ما جاش', message: '', image: null, target: null, publishAt: cairo(DAY), expireAt: '' }
];
const extra = () => {
  const [from, to] = { soon: [2 * HOUR, 5 * HOUR], open: [-HOUR, 3 * HOUR], ended: [-5 * HOUR, -HOUR] }[said.game] || [];
  const start = said.late === null ? '20:00' : cairo(said.late * 60000).slice(11), at = Number(start.slice(0, 2)) * 60 + Number(start.slice(3)), clock = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const day = said.late === null ? cairoDate(next) : cairo(said.late * 60000).slice(0, 10), part = (title, a, b) => ({ title, start: day + 'T' + clock(at + a), end: day + 'T' + clock(at + b) });
  return {
    sections: (published.sections || []).map(s => (said.reels ? s : { ...s, links: s.links.map(({ gallery, ...l }) => l) })),
    notifications: said.bell ? bell() : [],
    ...Object.fromEntries(['activities', 'location', 'contacts', 'partners', 'social', 'support'].filter(k => published[k]).map(k => [k, published[k]])),
    layout: (published.layout || []).map(s => (s.key === said.shut ? { ...s, visibleUntil: cairo(-DAY) } : s)),
    meeting: { ...published.meeting, day: new Date(day + 'T12:00Z').getUTCDay(), time: start },
    news: said.news ? news() : [],
    sessions: [
      ...(said.topic ? [{ date: day, topic: 'إزاي أختار صح؟', speaker: 'خادم تجريبي', description: 'كلام عن القرارات الكبيرة والصغيرة.', image: picture('meet-2026-04-19', 540, 670), note: '', status: 'on', visibleFrom: '', program: [part('ترانيم', 0, 20), part('الكلمة', 20, 70), part('ألعاب', 70, 110)] }] : []),
      { date: cairoDate(next + 7), topic: 'الصداقة', speaker: '', description: '', image: null, note: '', status: 'on', visibleFrom: '' },
      { date: cairoDate(next + 14), topic: '', speaker: '', description: '', image: null, note: '', status: 'cancelled', visibleFrom: '' }
    ],
    games: from === undefined ? [] : [{ id: 'g-local', title: 'لعبة تجريبية', description: 'أسئلة سريعة على الجهاز ده بس.', url: 'https://example.com/game', image: picture('meet-2026-04-19', 540, 670), buttonLabel: '', visibleFrom: '', startAt: cairo(from), endAt: cairo(to), afterEnd: 'show', endedUntil: cairo(to + 2 * DAY) }]
  };
};
const site = () => ({ schema: 1, revision: 'local', ...extra(), slides: said.slides, appSlides: said.appSlides, appLayout: said.appLayout, cards: said.cards, events: events.map(strip), competitions: comps.map(c => ({ id: c.id, slug: c.slug, title: c.title, shortTitle: c.shortTitle, startAt: c.startAt, endAt: c.endAt, v: c.v })), points: { url: 'points/', shop } });
async function publish() {
  const now = Date.now();
  await db.prepare("INSERT INTO publish_jobs (id, mode, revision, hash, state, files, changed, result, by, at, created_at, updated_at) VALUES ('pub-local', 'worker', 'local', 'local', 'live', 1, 1, '{}', 'local', ?, ?, ?)").bind(now, now, now).run();
  const put = (kind, key, json) => db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_by, published_at) VALUES (?, ?, ?, 1, 'local', ?, 1, 'pub-local', 'local', ?)").bind('rev-' + kind + key, kind, key, JSON.stringify(json), now).run();
  await put('content', 'site', site());
  for (const c of comps) await put('comp', c.slug, publicComp(c));
  await db.batch(compLiveStmts(db, [...live.values()], [], now));
  await store();
  for (const e of events) await put('event', e.slug, e);
  for (const s of ['black-theatre', 'silenttheatre']) await put('page', s, JSON.parse(await readFile(new URL('../../' + s + '/page.json', import.meta.url), 'utf8')));
  for (const m of ['wallet', 'instapay']) await db.prepare("INSERT INTO pay_dest (servant_id, method, number, name, source, approved_ms, approved_by, synced_ms) VALUES ('srv-local001', ?, '01000000000', 'اسم تجريبي', 'own', ?, 'local', ?)").bind(m, now, now).run();
}
await publish();

/* «خبزنا اليومي»: the site's own published files, with one full month moved so that today is its 23rd day. The month is read as it was on 2026-12-03
   from the repository: the site empties a program once it is taken down */
const breadFile = async key => JSON.parse(await readFile(new URL('../../daily-bread/data/' + key + '.json', import.meta.url), 'utf8'));
const month = 'brd-a647ed1f74', monthDays = execFileSync('git', ['cat-file', '--batch'], { cwd: fileURLToPath(new URL('../..', import.meta.url)), maxBuffer: 1 << 26, input: Array.from({ length: 29 }, (_, i) => `8b6c9de250:daily-bread/data/${month}/${i + 1}.json\n`).join('') }).toString().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
let breadRev = 0;
async function breadPut(key, json) {
  await db.prepare("DELETE FROM published_revisions WHERE kind = 'bread' AND key = ?").bind(key).run();
  await db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_by, published_at) VALUES (?, 'bread', ?, 1, ?, ?, 1, 'pub-local', 'local', ?)").bind('rev-bread' + ++breadRev, key, 'local' + breadRev, JSON.stringify(json), Date.now()).run();
}
const breadOcc = await breadFile('occasions'), program = { id: month, name: 'خبزنا اليومي · ديسمبر ٢٠٢٦', days: 29, startsOn: cairoDate(-22), endsOn: cairoDate(6) };
async function bread() {
  for (const k of ['BREAD_MODULE', 'BREAD_OCCASIONS', 'BREAD_TALK']) await setting(k, '1');
  await breadPut('index', { schema: 1, programs: [program] });
  await breadPut('occasions', breadOcc);
  await breadPut('praises', await breadFile('praises'));
  for (const m of new Set([cairoDate(0), cairoDate(31)].map(d => d.slice(0, 7)))) await breadFile('feasts/' + m).then(f => breadPut('feasts/' + m, f), () => {});
  for (let n = 1; n <= program.days; n++) await breadPut(program.id + '/' + n, monthDays[n - 1]);
  await db.prepare("INSERT INTO bread_programs (id, name, days, status, starts_on, ends_on, created_by, created_ms) VALUES (?, ?, ?, 'scheduled', ?, ?, 'local', 0)").bind(program.id, program.name, program.days, program.startsOn, program.endsOn).run();
}
await bread();
async function breadPlay(q) {
  if (q.has('on')) await setting('BREAD_MODULE', q.get('on'));
  if (q.has('talk')) await setting('BREAD_TALK', q.get('talk'));
  if (q.has('rest')) await breadPut('index', { schema: 1, programs: q.get('rest') === '1' ? [] : [program] });
  if (q.has('occ')) {
    const o = breadOcc.occasions.find(x => x.id === q.get('occ'));
    if (!o) return 'no such occasion';
    delete o.coptic;
    o.gregorian = cairoDate(-Number(q.get('ago') || 0)).slice(5);
    await breadPut('occasions', breadOcc);
  }
  if (q.has('lock')) await db.prepare('UPDATE bread_talk_posts SET locked_ms = ? WHERE key = ?').bind(Date.now(), q.get('lock')).run();
  return 'done';
}

/** a servant's yes or no, without the admin */
async function decide(ref, yes) {
  const b = await db.prepare('SELECT * FROM bookings WHERE ref = ?').bind(ref).first();
  if (!b) return 'no such booking';
  const now = Date.now();
  const pay = (id, amount) => db.prepare("INSERT INTO payments (id, booking_id, event_id, kind, amount, received_at, received_ms, recorded_at, recorded_ms, recorded_by, idem_key) VALUES (?, ?, ?, 'payment', ?, '', ?, '', ?, 'local', ?)").bind('pay-' + id, b.id, b.event_id, amount, now, now, 'key-' + id).run();
  if (b.status === 'pending') {
    await db.prepare('UPDATE bookings SET status = ?, amount_due = ?, reject_reason = ?, updated_ms = ?, version = version + 1 WHERE id = ?').bind(yes ? 'confirmed' : 'rejected', yes ? b.quoted_total : 0, yes ? null : 'صورة التحويل مش واضحة', now, b.id).run();
    if (yes && b.quoted_total) await pay(b.id, b.pay_claim || b.quoted_total);
    return yes ? 'confirmed' : 'rejected';
  }
  const c = await db.prepare("SELECT * FROM payment_claims WHERE booking_id = ? AND status = 'pending'").bind(b.id).first();
  if (!c) return 'nothing waits';
  await db.prepare('UPDATE payment_claims SET status = ?, reason = ? WHERE id = ?').bind(yes ? 'accepted' : 'rejected', yes ? null : 'المبلغ ما وصلش', c.id).run();
  if (yes) await pay(c.id, c.amount);
  return yes ? 'payment accepted' : 'payment rejected';
}

let busy = 0;
async function films(q) {
  if (q.has('on')) await setting('FILMS', q.get('on'));
  if (q.has('church')) await setting('OUR_CHURCH', q.get('church'));
  await db.prepare("UPDATE films SET status = 'published' WHERE slug = 'hekayet-ab'").run();
  forgetFilmsState();
  return 'done';
}
await films(new URLSearchParams('on=1&church=1'));
let lose = 0;
async function voice(q) {
  if (q.has('on')) { await setting('VOICE_MODULE', q.get('on')); forgetVoiceModule(); }
  if (q.has('full')) await db.prepare("DELETE FROM rate_limits WHERE key LIKE 'voice.%'").run();
  if (q.get('full') === '1') for (let i = 0; i < 6; i++) await limit({ env }, 'voice.submit', '', 6, 60);
  if (q.has('google')) env.GOOGLE_MEMBER_CLIENT_ID = q.get('google') === '1' ? 'local.apps.googleusercontent.com' : '';
  if (q.has('check')) Object.assign(env, q.get('check') === '1' ? { TURNSTILE_SITEKEY: '1x00000000000000000000AA', TURNSTILE_SECRET: '1x0000000000000000000000000000000AA' } : { TURNSTILE_SITEKEY: '', TURNSTILE_SECRET: '' });
  if (q.has('lose')) lose = Number(q.get('lose'));
  const { results } = await db.prepare('SELECT * FROM voice_messages ORDER BY rowid').all();
  return { count: results.length, last: results.at(-1) || null };
}
await voice(new URLSearchParams('on=1'));
async function play(what, q) {
  if (what === '/local/voice') return voice(q);
  if (what === '/local/films') return films(q);
  if (what === '/local/news') {
    if (q.has('n')) said.news = q.get('n') !== '0';
    if (q.has('pin')) said.pin = q.get('pin') !== '0';
    if (q.has('topic')) said.topic = q.get('topic') !== '0';
    if (q.has('game')) said.game = q.get('game');
    if (q.has('late')) said.late = q.get('late') === '' ? null : Number(q.get('late'));
    if (q.has('shut')) said.shut = q.get('shut');
    // the admin's own lists: slides=church:1,bread:0 (also app, order); '' puts them back
    for (const [k, list] of [['slides', 'slides'], ['app', 'appSlides'], ['order', 'appLayout']]) if (q.has(k)) said[list] = q.get(k) ? q.get(k).split(',').map(x => ({ key: x.split(':')[0], on: x.split(':')[1] !== '0' })) : undefined;
    if (q.has('card')) said.cards = q.get('card') ? { [q.get('card')]: { title: 'عنوان من الأدمن', text: 'سطر من الأدمن', image: { type: 'image', src: 'assets/img/og-image.png', thumb: 'assets/img/og-image.png', w: 1200, h: 630, alt: '' } } } : undefined;
    if (q.has('reels')) said.reels = q.get('reels') !== '0';
    if (q.has('bell')) {
      said.bell = q.get('bell') !== '0';
      await db.prepare('DELETE FROM greet_notes').run();
      if (said.bell) await db.prepare("INSERT INTO greet_notes (id, kind, feast, day, title, body, status, claimed_ms, sent_ms) VALUES (?, 'feast', 'local', ?, 'عيد تجريبي سعيد', 'كل سنة وإنت طيب.', 'sent', ?, ?)").bind('greet:local:' + cairoDate(0), cairoDate(0), Date.now() - 2 * HOUR, Date.now() - 2 * HOUR).run();
    }
    await db.prepare("UPDATE published_revisions SET body = ?, hash = ? WHERE kind = 'content' AND key = 'site'").bind(JSON.stringify(site()), 'local' + Date.now()).run();
    return 'done';
  }
  if (what === '/local/bread') return breadPlay(q);
  if (what === '/local/busy') { busy = Number(q.get('n')); return busy; }
  if (what === '/local/shop') { shop.mode = q.get('mode'); await setting('SHOP_MODE', shop.mode); return shop.mode; }
  if (what === '/local/orders') { await db.prepare("UPDATE redemptions SET status = 'approved' WHERE status = 'pending'").run(); return 'ready'; }
  const c = live.get(q.get('slug'));
  if (!c) return 'no such competition';
  if (q.get('start')) {
    // published again as a new version, as the admin's edit would be
    c.def.startAt = cairo(q.get('start') * 60000);
    c.def.v = c.version = 'v' + Date.now();
    const body = (kind, key, json) => db.prepare('UPDATE published_revisions SET body = ? WHERE kind = ? AND key = ?').bind(JSON.stringify(json), kind, key).run();
    await body('comp', c.slug, publicComp(c.def));
    await body('content', 'site', site());
  }
  if (q.get('closed')) c.closedAt = cairo(-60000);
  if (q.get('final')) c.finalizedAt = c.closedAt = cairo(-60000);
  await db.batch(compLiveStmts(db, [c], [], Date.now()));
  await compReleaseTick(env);
  return 'done';
}

const root = normalize(fileURLToPath(new URL('../../', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.jpg': 'image/jpeg' };
async function page(path, res) {
  const file = normalize(join(root, decodeURIComponent(path), path.endsWith('/') ? 'index.html' : ''));
  const type = TYPES[extname(file)];
  // the site's own public files only
  if (!type || !file.startsWith(root) || file.slice(root.length).split(sep).some(p => p.startsWith('.') || p === 'node_modules')) return false;
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) return false;
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(bytes);
  return true;
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, 'http://localhost:' + port);
  if (url.pathname === '/local/site') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end("<script>localStorage.setItem('athanasios.book.api', location.origin); location.replace('/account/');</script>");
    return;
  }
  if (req.method === 'GET' && !url.pathname.startsWith('/v1/') && !url.pathname.startsWith('/local/') && await page(url.pathname, res)) return;
  if (url.pathname.startsWith('/local/')) {
    const who = await db.prepare('SELECT id FROM participants WHERE email = ?').bind(url.searchParams.get('email')).first();
    let said = 'no such account';
    if (['/local/busy', '/local/shop', '/local/orders', '/local/comp', '/local/bread', '/local/news', '/local/films', '/local/voice'].includes(url.pathname)) said = await play(url.pathname, url.searchParams);
    if (['/local/confirm', '/local/refuse'].includes(url.pathname)) said = await decide(url.searchParams.get('ref'), url.pathname === '/local/confirm');
    // a private message to this person, as the servants' panel writes one; ?seen=1 says which of theirs were seen
    if (who && url.pathname === '/local/message') {
      if (url.searchParams.has('seen')) said = (await db.prepare('SELECT COUNT(*) AS n FROM member_messages WHERE participant_id = ? AND seen_ms IS NOT NULL').bind(who.id).first()).n;
      else { const id = 'msg-' + Math.random().toString(36).slice(2, 12).padEnd(10, '0'); await db.prepare("INSERT INTO member_messages (id, participant_id, title, body, site, email, by, at_ms, idem_key) VALUES (?, ?, 'رسالة ليك من خدام الأسرة', 'وحشتنا.\nمستنيينك الأحد الجاي.', 1, 0, 'local', ?, ?)").bind(id, who.id, Date.now() - 60000, id).run(); said = id; }
    }
    if (who && url.pathname === '/local/seed') said = await seed(who.id);
    if (who && url.pathname === '/local/end') { await db.prepare('UPDATE account_sessions SET revoked_at = ? WHERE participant_id = ?').bind(Date.now(), who.id).run(); said = 'ended'; }
    if (who && url.pathname === '/local/age') { const n = Number(url.searchParams.get('n')); await db.prepare('UPDATE participants SET birth_date = ? WHERE id = ?').bind(new Date().getUTCFullYear() - n + wall(0).slice(4), who.id).run(); said = n; }
    // attendance is open now, or shut, as the admin's own switch does it
    if (url.pathname === '/local/meeting') { const open = url.searchParams.get('open') !== '0'; await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('attendance_switch', ?, 0) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify([{ at: Date.now() - 60000, open }])).run(); said = open; }
    if (who && url.pathname === '/local/code') said = (await db.prepare('SELECT att_code FROM participants WHERE id = ?').bind(who.id).first()).att_code;
    if (who && url.pathname === '/local/came') said = (await db.prepare('SELECT COUNT(*) AS n FROM attendance WHERE participant_id = ?').bind(who.id).first()).n;
    if (who && url.pathname === '/local/servant') { await db.prepare('UPDATE participants SET is_servant = 1 WHERE id = ?').bind(who.id).run(); said = 'servant'; }
    if (url.pathname === '/local/ordis') { if (url.searchParams.has('on')) { await setting('ORDIS_AI', url.searchParams.get('on')); forgetOrdis(); } if (url.searchParams.has('again')) await db.prepare("DELETE FROM rate_limits WHERE key LIKE 'ordis.%'").run(); if (url.searchParams.has('fresh')) await db.prepare('DELETE FROM ordis_usage').run(); said = { heard: heard.at(-1) || null, kept: (await db.prepare('SELECT * FROM ordis_talk ORDER BY id DESC LIMIT 1').all()).results[0] || null }; }
    if (url.pathname === '/local/devices') said = (await db.prepare('SELECT d.token, d.platform, d.os, d.app_version, p.email FROM push_devices d LEFT JOIN participants p ON p.id = d.account_id').all()).results;
    if (url.pathname === '/local/push') said = await pushed(url.searchParams.get('what'), url.searchParams.get('id'));
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(said));
    return;
  }
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  if (url.pathname === '/v1/comp/submit' && busy > 0) { busy--; res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"ok":false,"code":"busy"}'); return; }
  const out = await handle(request, env, { waitUntil: () => {} }, { fetch: thinks });
  if (url.pathname === '/v1/voice/submit' && lose > 0) { lose--; res.destroy(); return; }
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
  // the path alone: no address, no code, no password in the log
  console.log(req.method, url.pathname, out.status);
}).listen(port, '127.0.0.1', () => console.log('app local API on http://localhost:' + port));
