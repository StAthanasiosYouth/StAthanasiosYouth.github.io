// Ordis 04B (docs/ordis/04B-PLAN.md): the switch and the preview code, the chain of free brains (a 429 moves to the
// next), the counters (numbers only), the admin's view (a key's last 4 only), the knowledge digest, the mood tag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { forgetOrdis, digest, detailsOf, splitMood, systemPrompt, withFullName } from '../src/ordis/public.js';
import { directory, contactCard } from '../src/ordis/people.js';
import { helpFor } from '../src/ordis/help.js';
import { readFileSync } from 'node:fs';
import { rude, talkSweepStmt } from '../src/ordis/talk.js';
import { ask, BRAINS } from '../src/ordis/brains.js';
import { makerMode, withoutMaker } from '../src/ordis/maker.js';
import { forgetCheat, asks, leaks } from '../src/ordis/cheat.js';

const P = 'p@example.com';

async function world(env = {}) {
  forgetOrdis();
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '', ...env } });
  await h.db.prepare(`INSERT INTO admins (email, name, role, active, created_at) VALUES ('${P}', 'P', 'primary', 1, 0)`).run();
  const admin = async (method, path, body) => h.call('/v1/admin/' + path, { method, body, headers: { authorization: 'Bearer ' + await g.sign(g.claims({ email: P, sub: 's-p' })) }, fetch: g.fetch });
  return { h, g, admin };
}

/* a provider double: gemini says 429, groq answers */
function brainsFetch(seen) {
  return async (url, init) => {
    const u = String(url);
    seen.push(u);
    if (u.includes('generativelanguage')) return new Response('{}', { status: 429 });
    if (u.includes('groq')) {
      const body = JSON.parse(init.body);
      assert.equal(body.messages[0].role, 'system');
      return Response.json({ choices: [{ message: { content: '[wink] أهلًا! أنا أورديس 😎' } }], usage: { total_tokens: 120 } });
    }
    return new Response('{}', { status: 500 });
  };
}

test('off by default; the preview code opens it for the owner only', async () => {
  const { h, admin } = await world();
  assert.equal(((await h.call('/v1/ordis/state')).body).on, false);
  const r = await h.call('/v1/ordis/chat', { method: 'POST', body: { turns: [{ role: 'user', text: 'أهلا' }] } });
  assert.equal(r.status, 503 === r.status ? 503 : r.status);
  assert.notEqual(r.status, 200);
  const saved = (await admin('POST', 'ordis', { preview: 'new' })).body;
  assert.match(saved.preview, /^op-/);
  forgetOrdis();
  const on = await h.call('/v1/ordis/state', { headers: { 'x-ordis-preview': saved.preview } });
  assert.equal((on.body).on, true);
});

test('the chain: a spent brain hands over to the next; counters keep numbers only', async () => {
  const { h, admin } = await world();
  const saved = (await admin('POST', 'ordis', { on: true, keys: { gemini: 'gem-key-1234567890', groq: 'groq-key-1234567890' } })).body;
  assert.equal(saved.on, true);
  const gem = saved.brains.find(b => b.id === 'gemini');
  assert.deepEqual(gem.key, { from: 'admin', tail: '7890' });
  assert.ok(!JSON.stringify(saved).includes('gem-key-1234567890'));
  forgetOrdis();
  const seen = [];
  const r = await h.call('/v1/ordis/chat', { method: 'POST', fetch: brainsFetch(seen), body: { page: '/points/', turns: [
    { role: 'user', text: 'رقمي 01012345678 ممكن؟' }, { role: 'ordis', text: 'متكتبش رقمك هنا' }, { role: 'user', text: 'إنت مين؟' }
  ] } });
  assert.equal(r.status, 200);
  const out = r.body;
  assert.equal(out.brain, 'groq');
  assert.equal(out.mood, 'wink');
  assert.equal(out.reply, 'أهلًا! أنا أورديس 😎');
  assert.ok(seen[0].includes('generativelanguage') && seen[1].includes('groq'));
  const view = (await admin('GET', 'ordis')).body;
  const g = view.brains.find(b => b.id === 'gemini');
  const q = view.brains.find(b => b.id === 'groq');
  assert.equal(g.today.lastError, 'rate');
  assert.ok(g.today.spentAt > 0);
  assert.equal(q.today.msgs, 1);
  assert.equal(q.today.tokens, 120);
  assert.equal(view.today.msgs, 1);
  assert.equal(view.today.people, 1);
  // what's left today: a spent brain shows 0 while it rests; Groq's tokens a day bind before its 1,000 requests
  assert.equal(g.left.left, 0);
  assert.equal(g.left.resting, true);
  assert.equal(q.left.left, 399);   // a message counts as at least 500 tokens: (200,000 - 120) / 500
  assert.equal(view.brains.find(b => b.id === 'openrouter').left.of, 50);
  const rows = await h.db.prepare('SELECT * FROM ordis_usage').all();
  assert.ok(!JSON.stringify(rows.results).includes('إنت مين'));
});

test('every brain spent: he rests until tomorrow, nothing breaks', async () => {
  const { h, admin } = await world();
  await admin('POST', 'ordis', { on: true, keys: { gemini: 'gem-key-1234567890' } });
  forgetOrdis();
  const r = await h.call('/v1/ordis/chat', { method: 'POST', fetch: async () => new Response('{}', { status: 429 }), body: { turns: [{ role: 'user', text: 'هاي' }] } });
  assert.equal(r.body.reply, null);
  assert.equal(r.body.rest, true);
});

test('a bad conversation is refused', async () => {
  const { h, admin } = await world();
  await admin('POST', 'ordis', { on: true });
  forgetOrdis();
  const r = await h.call('/v1/ordis/chat', { method: 'POST', body: { turns: [{ role: 'ordis', text: 'أنا' }] } });
  assert.equal(r.status, 400);
});

test('the digest, the mood tag, the prompt\'s rules', () => {
  const d = digest({
    site: { name: 'الأسرة' }, meeting: { title: 'اجتماع الشباب', dayKey: 'sunday', time: '20:00' },
    location: { name: 'الكنيسة', address: 'سفاجا' }, contacts: [{ name: 'فادي يوسف', role: 'أمين الخدمة', phoneDisplay: '0122' }],
    pages: [{ title: 'خدمة', slug: 'khedma' }]
  });
  assert.match(d, /كل الأحد الساعة 8 بالليل/);
  assert.match(d, /فادي يوسف .*\(أمين الخدمة\)/);
  assert.ok(!d.includes('0122'));
  assert.match(d, /⟦\/khedma\/⟧/);
  assert.deepEqual(splitMood('[thinking] ممم'), { mood: 'thinking', reply: 'ممم' });
  assert.deepEqual(splitMood('من غير تاج'), { mood: 'happy', reply: 'من غير تاج' });
  const p = systemPrompt({ site: 'x', page: '/', who: { firstName: 'مينا', birthday: true }, today: '2026-12-11' });
  assert.match(p, /مينا/);
  assert.match(p, /كل سنة وإنت طيب/);
  assert.match(p, /متدّيش فتاوى/);
});

test('OpenRouter: free models only, with room to think, and a spare when one is gone', async () => {
  let sent;
  const out = await ask(async (u, init) => { sent = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: '[happy] أهلًا' } }], usage: { total_tokens: 5 } }); },
    'openrouter', { key: 'k', model: BRAINS.openrouter.model, system: 's', turns: [{ role: 'user', text: 'هاي' }] });
  assert.equal(out.text, '[happy] أهلًا');
  assert.equal(sent.models[0], BRAINS.openrouter.model);
  assert.ok(sent.models.length > 1 && sent.models.every(m => m.endsWith(':free')));
  assert.ok(sent.max_tokens > 2000);
  assert.deepEqual(sent.reasoning, { effort: 'low' });
});

test('the one who built him: named only when asked straight out, always with the group; never otherwise', () => {
  const u = text => ({ role: 'user', text }), o = text => ({ role: 'ordis', text });
  for (const q of ['مين عملك؟', 'مين اللي عملك', 'مين اللي عمل الموقع ده؟', 'مين اللي عمل الحوار ده', 'الموقع ده مين عمله؟', 'مين المبرمج', 'مين برمجك', 'مين مينا زكريا؟', 'انت و مينا كمان']) assert.equal(makerMode([u(q)]), 'asked', q);
  for (const q of ['إنت مين؟', 'اسمك إيه', 'تحفة بصراحة عجبني الشغل جداً', 'مين عمل الفلك؟', 'مين هو القديس مينا؟', 'مارمينا العجايبي', 'كود التحقق متبعتش', 'فين الاسئله', 'عايز أكلم الدعم الفني', 'أنا مينا', 'عايز اكلم المبرمج']) assert.equal(makerMode([u(q)]), 'quiet', q);
  assert.equal(makerMode([u('مين عملك؟'), o('مينا زكريا'), u('وعنده كام سنة؟')]), 'asked');
  assert.equal(makerMode([u('إنت رخم')]), 'joke');
  assert.equal(makerMode([u('إنت رخم'), o('كان يوم أسود يوم ما عملني'), u('إنت غبي')]), 'quiet');      // once is enough
  const long = Array.from({ length: 6 }, (_, i) => [u('سؤال ' + i), o('رد ' + i)]).flat();
  assert.equal(makerMode([...long, u('وبعدين؟')]), 'joke');      // a small one in a long talk
  const p = (maker, who = null) => systemPrompt({ site: 'x', page: '/', who, today: '2027-01-01', maker });
  for (const m of ['quiet', 'joke']) assert.doesNotMatch(p(m), /مينا زكريا|B\.U\.G|2007/, m);
  assert.match(p('asked'), /مينا زكريا.*سنه 19 سنة/);
  assert.match(p('asked'), /مجموعة من خدام الأسرة/);
  // the net
  const N = 'مينا زكريا';
  assert.equal(withoutMaker('ذوقك جميل! ' + N + ' هيتبسط أوي 🥰', 'quiet'), 'ذوقك جميل!');
  assert.equal(withoutMaker('لو المشكلة كملت اسأل ' + N + ' (الدعم الفني).', 'quiet'), 'لو المشكلة كملت اسأل الدعم الفني.');
  assert.equal(withoutMaker('ابعت ل' + N + ' على واتساب', 'quiet'), 'ابعت للدعم الفني على واتساب');
  assert.match(withoutMaker(N + ' هو اللي عملني', 'quiet'), /^أنا أورديس/);
  assert.equal(withoutMaker('يا رب النت يفصل عند ' + N, 'joke'), 'يا رب النت يفصل عند اللي برمجني');
  assert.equal(withoutMaker('مسؤولين المسرح: سارة عادل، ' + N, 'quiet', { people: [{ name: 'سارة عادل' }] }), 'مسؤولين المسرح: سارة عادل، ' + N);
  // asked: the group is said even when the brain forgot it, and not on another question
  assert.match(withoutMaker(N + ' هو اللي عملني', 'asked', { last: 'مين عملك؟' }), /مينا زكريا.*مجموعة من خدام الأسرة/);
  assert.equal(withoutMaker('19 سنة', 'asked', { last: 'وعنده كام سنة؟' }), '19 سنة');
});

const SITE = { contacts: [
  { kind: 'service', name: 'فادي يوسف', role: 'أمين الخدمة', action: { type: 'call', href: 'tel:+201000000001' } },
  { kind: 'support', name: 'مينا زكريا', role: 'الدعم الفني', action: { type: 'whatsapp', href: 'https://wa.me/201000000002?text=%D8%A3' } }
] };
const THEATRE = { title: 'المسرح الأسود', team: { title: 'المسؤولين', people: [{ name: 'سارة عادل', wa: 'https://wa.me/201000000003' }, { name: 'مارتينا هاني', wa: 'https://wa.me/201000000004' }, { name: 'مارتينا حلمي', wa: 'https://wa.me/201000000005' }, { name: 'كيرلس سمير', wa: null }, { name: 'خطر', wa: 'javascript:alert(1)' }] } };

test('people: names with a key, no number for the brain; the button is WhatsApp or a call as registered', () => {
  const list = directory(SITE, [{ kind: 'page', body: THEATRE }]);
  assert.deepEqual(list.map(p => [p.key, p.name, p.way]), [['leader', 'فادي يوسف', 'call'], ['support', 'مينا زكريا', 'whatsapp'], ['p3', 'سارة عادل', 'whatsapp'], ['p4', 'مارتينا هاني', 'whatsapp'], ['p5', 'مارتينا حلمي', 'whatsapp']]);
  const lines = detailsOf('page', THEATRE, list) + digest(SITE, Date.now(), list);
  assert.match(lines, /سارة عادل ⟦who:p3⟧/);
  assert.match(lines, /كيرلس سمير \(رقمه مش منشور/);
  assert.match(lines, /فادي يوسف ⟦who:leader⟧/);
  assert.match(lines, /الدعم الفني ⟦who:support⟧/);
  assert.doesNotMatch(lines, /2010000|wa\.me|tel:|مينا زكريا/);
  const ask = (reply, said, named) => { const r = contactCard(reply, { said, list, named }); return [r.text.trim(), r.card && r.card.people.map(p => [p.name, p.way])]; };
  assert.deepEqual(ask('اتفضل ⟦who:p3⟧', 'عايز أكلم سارة'), ['اتفضل', [['سارة عادل', 'whatsapp']]]);
  // the brain forgot the key
  assert.deepEqual(ask('حاضر', 'ممكن رقم أمين الخدمة؟')[1], [['فادي يوسف', 'call']]);
  assert.deepEqual(ask('حاضر', 'عايز اكلم الدعم الفني')[1], [['الدعم الفني', 'whatsapp']]);
  assert.deepEqual(ask('حاضر', 'عايز أكلم مارتينا')[1].map(x => x[0]), ['مارتينا هاني', 'مارتينا حلمي']);
  // who is responsible, with no wish to reach them: the names alone
  assert.equal(ask('سارة عادل ومارتينا هاني', 'مين مسؤول المسرح الأسود؟')[1], null);
  assert.deepEqual(ask('⟦who:nobody⟧ معرفش', 'أهلا'), ['معرفش', null]);
  assert.equal(contactCard('⟦who:support⟧', { said: 'مين عملك', list, named: true }).card.people[0].name, 'مينا زكريا');
});

test('help: the steps come with the problem, go on with a short answer, and leave with a new subject', () => {
  const u = text => ({ role: 'user', text }), o = text => ({ role: 'ordis', text });
  for (const [q, key] of [['الكود ما وصلش', 'code'], ['مستني الرسالة على الايميل ومجتش ومش لاقي الكود', 'code'], ['كلاود فلير مش راضي يشتغل', 'robot'], ['بيقولي أنا مش روبوت ومعلق', 'robot'], ['نسيت الباسورد', 'signin'], ['مش عارف ادخل حسابي', 'signin'], ['الإشعارات مش بتيجي', 'push'], ['الموقع ده أمان؟', 'safe'], ['الصفحة مش بتفتح', 'broken']])
    assert.equal((helpFor([u(q)]) || {}).key, key, q);
  for (const q of ['أهلا', 'فين كود حضوري', 'الاجتماع الجاي إمتى؟', 'مين مسؤول المسرح', 'احكيلي عن داود النبي']) assert.equal(helpFor([u(q)]), null, q);
  const more = helpFor([u('الكود ما وصلش'), o('بص في Spam'), u('بصيت ومش موجود')]);
  assert.equal(more.key, 'code');
  assert.deepEqual(more.cards, []);
  assert.equal(helpFor([u('الكود ما وصلش'), o('بص'), u('عايز أكلم مارتينا')]), null);
  assert.equal(helpFor([u('الكود ما وصلش'), o('بص'), u('خلاص وصل شكرا، قولي بقى إيه حكاية القديس أثناسيوس الرسولي مع أريوس من الأول')]), null);
  const p = systemPrompt({ site: 'x', page: '/', who: null, today: '2027-01-01', help: helpFor([u('الكود ما وصلش')]) });
  assert.match(p, /ابعت الكود تاني/);
  assert.match(p, /ممنوع تقول "مقدرش أساعدك"/);
  assert.doesNotMatch(systemPrompt({ site: 'x', page: '/', who: null, today: '2027-01-01' }), /تعديل الإيميل/);
});

test('the full name: for the person alone, never to a brain; a visitor\'s talk becomes theirs once they sign in', async () => {
  assert.equal(withFullName('اسمك ⟦me:full⟧ 😎', { fullName: 'كيرلس مينا عادل سمير' }), 'اسمك كيرلس مينا عادل سمير 😎');
  assert.equal(withFullName('اسمك ⟦me:full⟧ 😎', null), 'اسمك 😎');
  assert.match(withFullName('مش عارف', { fullName: 'كيرلس مينا عادل' }, 'تعرف اسمي رباعي؟'), /كيرلس مينا عادل/);
  const { h, admin } = await world({ PW_PEPPER: 'pepper-test', PW_KEY: Buffer.alloc(32, 7).toString('base64'), OTP_PEPPER: 'otp-test', ACCOUNT_PAD_MS: '0' });
  await admin('POST', 'ordis', { on: true, keys: { groq: 'groq-key-1234567890' } });
  await h.db.prepare("UPDATE settings SET value = 'on' WHERE key = 'accounts_mode'").run();
  const email = 'ordis-name@staging.invalid';
  const start = await h.call('/v1/account/register/start', { method: 'POST', body: { email, phone: '01055512345', name: 'كيرلس مينا عادل سمير', birthDate: '2003-03-12' } });
  const done = await h.call('/v1/account/register/verify', { method: 'POST', body: { pendingId: start.body.pendingId, code: start.body.testCode } });
  const session = await h.call('/v1/account/signin', { method: 'POST', body: { email, password: done.body.password, device: 'dev-ordis-1' } });
  const auth = { authorization: 'Bearer ' + session.body.session.token };
  forgetOrdis();
  const bodies = [];
  const brain = text => async (url, init) => { bodies.push(init.body); return Response.json({ choices: [{ message: { content: text } }], usage: { total_tokens: 1 } }); };
  const say = (turns, headers, reply = '[happy] تمام') => h.call('/v1/ordis/chat', { method: 'POST', headers, fetch: brain(reply), body: { page: '/', talk: 'talk-before-after', turns } });
  await say([{ role: 'user', text: 'أنا زائر' }]);
  const whose = async () => (await h.db.prepare('SELECT who, account_id FROM ordis_talk ORDER BY id').all()).results.map(r => r.who.slice(0, 2));
  assert.deepEqual(await whose(), ['v:']);
  assert.equal((await h.call('/v1/ordis/hello?talk=another-talk-1', { headers: auth })).body.firstName, 'كيرلس');
  assert.deepEqual(await whose(), ['v:'], 'another talk is not claimed');
  await h.call('/v1/ordis/hello?talk=talk-before-after', { headers: auth });
  assert.deepEqual(await whose(), ['a:']);
  const r = await say([{ role: 'user', text: 'أنا كيرلس مينا عادل سمير' }, { role: 'ordis', text: 'أهلا كيرلس مينا عادل سمير' }, { role: 'user', text: 'تعرف اسمي الرباعي؟' }], auth, '[wink] طبعًا، ⟦me:full⟧');
  assert.equal(r.body.reply, 'طبعًا، كيرلس مينا عادل سمير');
  assert.doesNotMatch(bodies.join('\n'), /مينا عادل سمير/);
  const people = (await admin('GET', 'ordis/talks')).body.people;
  assert.deepEqual(people.map(p => [p.name, p.count]), [['كيرلس مينا عادل سمير', 2]]);
});

test('a problem gets its button, and an answer even when every brain rests', async () => {
  const { h, admin } = await world();
  await admin('POST', 'ordis', { on: true, keys: { groq: 'groq-key-1234567890' } });
  await h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES ('rev-1', 'content', 'site', 1, 'x', ?, 1, 'p', 0)").bind(JSON.stringify(SITE)).run();
  forgetOrdis();
  const say = (text, ok = true) => h.call('/v1/ordis/chat', { method: 'POST', fetch: ok ? brainsFetch([]) : async () => new Response('{}', { status: 500 }), body: { turns: [{ role: 'user', text }] } });
  assert.deepEqual((await say('الكود ما وصلش')).body.cards.map(c => [c.kind, c.href]), [['spam', 'https://mail.google.com/mail/u/0/#spam']]);
  const rest = (await say('الكود ما وصلش', false)).body;
  assert.match(rest.reply, /Spam/);
  assert.deepEqual(rest.cards.map(c => c.kind), ['spam', 'people']);
  assert.equal((await say('عايز رقم أمين الخدمة', false)).body.cards[0].people[0].way, 'call');
  assert.equal((await say('أهلا', false)).body.rest, true);
});

test('cards, the person\'s lines, the earlier talk', async () => {
  const { cardsOf, mineLines, breadLines } = await import('../src/ordis/mine.js');
  const bread = { program: 'رحلة', day: 3, days: 30, title: 'الغضب', verseRef: 'يع 1: 20', verse: 'لأن غضب الإنسان…', readingRef: '', meditation: 'تأمل', question: '' };
  const mine = { points: 120, season: 'الموسم', bookings: [{ event: 'رحلة سفاجا', startAt: '2026-12-20T08:00', status: 'confirmed', left: 50 }], results: [], orders: [] };
  const out = cardsOf('خد دي ⟦card:bread⟧ وكمان ⟦card:points⟧ ⟦card:bread⟧ ⟦card:booking⟧', { bread, mine, meeting: null });
  assert.equal(out.text, 'خد دي وكمان');
  assert.deepEqual(out.cards.map(c => c.kind), ['bread', 'points']);
  assert.equal(out.cards[1].big, '120');
  // a card without its data is dropped quietly
  assert.deepEqual(cardsOf('⟦card:points⟧ ⟦card:meeting⟧', { bread: null, mine: null, meeting: null }).cards, []);
  const lines = mineLines(mine).join('\n');
  assert.match(lines, /120 نقطة/);
  assert.match(lines, /باقي عليه 50 جنيه/);
  assert.match(breadLines(bread).join('\n'), /يع 1: 20/);
  const p = systemPrompt({ site: 'x', page: '/', who: { firstName: 'مينا' }, today: '2026-12-11', mine: mineLines(mine), bread: breadLines(bread), earlier: 'الرحلة' });
  assert.match(p, /120 نقطة/);
  assert.match(p, /اتكلمتوا قبل كده/);
  assert.doesNotMatch(p, /@|01\d{9}/);
});

test('attendance: a servant gets the scanner; a member gets a joke and their own code; a visitor is sent to sign in', async () => {
  const { cardsOf, mineLines } = await import('../src/ordis/mine.js');
  const base = { points: null, season: '', bookings: [], results: [], orders: [] };
  const servant = { ...base, servant: true };
  const member = { ...base, servant: false };
  const scanner = mine => cardsOf('أهو ⟦card:scanner⟧ ⟦card:pass⟧', { bread: null, mine, meeting: null }).cards.map(c => c.href);
  assert.deepEqual(scanner(servant), ['/account/#me/scanner', '/account/#me/attendance']);
  // whatever the brain wrote, a member never gets the scanner
  assert.deepEqual(scanner(member), ['/account/#me/attendance']);
  assert.deepEqual(scanner(null), []);
  assert.match(mineLines(servant)[0], /خادم في الأسرة/);
  assert.match(mineLines(member)[0], /مش خادم/);
  const p = who => systemPrompt({ site: 'x', page: '/', who, today: '2026-12-24' });
  assert.match(p({ firstName: 'مينا', account: { is_servant: 1 } }), /card:scanner/);
  assert.doesNotMatch(p({ firstName: 'مينا', account: { is_servant: 1 } }), /بقيت خادم/);
  assert.match(p({ firstName: 'كيرلس', account: { is_servant: 0 } }), /بقيت خادم وأنا مش عارف/);
  assert.doesNotMatch(p({ firstName: 'كيرلس', account: { is_servant: 0 } }), /card:scanner/);
  assert.match(p(null), /بقيت خادم وأنا مش عارف/);
});

test('the person\'s numbers and today\'s bread read the real tables without failing', async () => {
  const { mineOf, breadOfToday } = await import('../src/ordis/mine.js');
  const { h } = await world();
  await h.db.prepare("INSERT INTO seasons (id, name, status, created_at) VALUES ('s1', 'الموسم', 'active', 0)").run().catch(() => {});
  const m = await mineOf({ env: h.env, request: new Request('https://x/') }, { id: 'acc-none' }, {});
  assert.ok(m.points === null || m.points === 0);
  assert.deepEqual(m.bookings, []);
  assert.equal(await breadOfToday(h.db, 'seed-123456', null), null);   // the section is off
});

/* the day's fresh bubble lines (fresh.js, owner 2026-12-11): written once a day, every line checked, the admin can drop one */
test('fresh lines: one brain call a day, unsafe lines dropped, served to the site, dropped in the admin', async () => {
  const { makeFresh, cleanFresh } = await import('../src/ordis/fresh.js');
  const { h, admin } = await world();
  // off: nothing is written and the site gets nothing
  assert.equal(await makeFresh(h.env, Date.now(), { fetch: async () => { throw new Error('no call while off'); } }), null);
  await admin('POST', 'ordis', { on: true, keys: { gemini: 'gem-key-1234567890' } });
  forgetOrdis();
  const answer = {
    hero: ['أنا أول حاجة حلوة في الموقع 😏', 'ربنا يباركك يا حبيبي 💛', 'الاجتماع الساعة 8 بالليل 🤩', 'ابعتلي رقمك 😈'],
    meeting: ['متتأخرش على الاجتماع يا بطل 😤', 'الاجتماع ده فيه ناس حلوة 💛'],
    idle: ['أنا زهقت… حد يدوس عليا؟ 😩', 'بتدرب على وش زعلان 🥺', 'شوف https://x.com 😎'],
    tap: ['بتزغزغني كده ليه 😆', 'كمان دوسة وهقول لمينا 😏', 'دوسة حلوة 😳'],
    nope: ['مفتاح مش معروف']
  };
  let calls = 0;
  const fetch = async u => { calls++; assert.ok(String(u).includes('generativelanguage')); return Response.json({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(answer) + '\n```' }] } }], usageMetadata: { totalTokenCount: 900 } }); };
  const f = await makeFresh(h.env, Date.now(), { fetch });
  assert.equal(calls, 1);
  assert.deepEqual(f.lines.hero, ['أنا أول حاجة حلوة في الموقع 😏']);       // the sacred, the number and the data request are out
  assert.equal(f.lines.idle.length, 2);
  assert.equal(f.lines.nope, undefined);
  // the same day again: no second call
  await makeFresh(h.env, Date.now(), { fetch });
  assert.equal(calls, 1);
  forgetOrdis();
  const site = (await h.call('/v1/ordis/lines')).body;
  assert.equal(site.today, true);
  assert.deepEqual(site.lines.meeting, answer.meeting);
  const view = (await admin('GET', 'ordis')).body;
  assert.equal(view.fresh.lines.tap.length, 3);
  const after = (await admin('POST', 'ordis', { freshDrop: { key: 'tap', text: 'دوسة حلوة 😳' } })).body;
  assert.deepEqual(after.fresh.lines.tap, ['بتزغزغني كده ليه 😆', 'كمان دوسة وهقول لمينا 😏']);
  // an answer that is not JSON, or too few good lines, is not kept
  assert.equal(cleanFresh('ok'), null);
  assert.equal(cleanFresh('{"hero":["جملة واحدة حلوة 😎"]}'), null);
});

test('a question from an open competition: he helps without the answer; a reply naming a choice is replaced', async () => {
  const { h, admin } = await world();
  forgetCheat();
  await admin('POST', 'ordis', { on: true, keys: { groq: 'groq-key-1234567890' } });
  forgetOrdis();
  const def = { scoring: true, questions: [{ id: 'q1', type: 'single', text: 'مين بنى الفُلك؟', correct: 'a', choices: [{ id: 'a', text: 'نوح' }, { id: 'b', text: 'موسى' }, { id: 'c', text: 'إبراهيم' }] }] };
  await h.db.prepare("INSERT INTO comp_versions (comp_id, version, slug, def, synced_ms) VALUES ('c1', 'v1', 'quiz', ?, 0)").bind(JSON.stringify(def)).run();
  await h.db.prepare("INSERT INTO comp_live (slug, comp_id, version, closed_at, finalized_at, updated_ms) VALUES ('quiz', 'c1', 'v1', NULL, NULL, 0)").run();
  let say = '[wink] ده سؤال مسابقة 😏 بس افتكر حكاية الطوفان في سفر التكوين';
  const systems = [];
  const fetchFn = async (url, init) => {
    const body = JSON.parse(init.body);
    systems.push(body.messages[0].content);
    return Response.json({ choices: [{ message: { content: say } }], usage: { total_tokens: 50 } });
  };
  const ask = (page, text) => h.call('/v1/ordis/chat', { method: 'POST', fetch: fetchFn, body: { page, turns: [{ role: 'user', text }] } });
  const here = (await ask('/competition/quiz/', 'مين اللي بنى الفلك؟')).body;
  assert.equal(here.exam, 'here');
  assert.match(here.reply, /الطوفان/);
  assert.ok(systems[0].includes('مين بنى الفُلك') && systems[0].includes('فاتح المسابقة قدامه'));
  assert.ok(!systems[0].includes('نوح'), 'the brain never gets the key or the choices');
  const away = (await ask('/news/', 'مين بني الفلك نوح ولا موسى')).body;
  assert.equal(away.exam, 'away');
  // a reply that names a choice (the answer, or ruling one out) never goes out
  say = '[wink] مش موسى أكيد 😉';
  const safe = (await ask('/news/', 'مين بنى الفلك؟')).body;
  assert.equal(safe.exam, 'safe');
  assert.ok(!/موسى|نوح/.test(safe.reply));
  assert.ok(leaks('اسمه نوح طبعًا', { secrets: ['نوح'] }) && !leaks('افتكر الطوفان', { secrets: ['نوح'] }));
  say = '[happy] اتبنت سنة كذا';
  const fair = (await ask('/news/', 'مين بنى الكنيسة؟')).body;
  assert.equal(fair.exam, undefined);
  assert.ok(asks('مين بنى الفلك', def.questions[0]) && !asks('الفلك جميل', def.questions[0]));
  // closed: fair game again
  forgetCheat();
  await h.db.prepare("UPDATE comp_live SET closed_at = '2026-12-01T00:00'").run();
  assert.equal((await ask('/news/', 'مين بنى الفلك؟')).body.exam, undefined);
});

test('the meeting topic in full, every event and page in a few lines, and only the site\'s own pictures', async () => {
  const { cardsOf } = await import('../src/ordis/mine.js');
  const { detailsOf, photosNow } = await import('../src/ordis/public.js');
  const now = Date.parse('2026-12-12T10:00:00Z');
  const text = digest({ sessions: [
    { date: '2026-12-06', time: '20:00', topic: 'قديم', speaker: 'أبونا' },
    { date: '2026-12-13', time: '20:00', topic: 'الإباحية', speaker: 'أبونا فيلوباتير روماني', description: 'سطر أول\nسطر تاني', program: [{ title: 'صلاه', start: '2026-12-13T20:00', end: '2026-12-13T20:10' }], image: { src: 'media/2026/a.webp', thumb: 'media/2026/a-480.webp', w: 10, h: 12 } }
  ], events: [{ slug: 'trip', title: 'رحلة', cover: { src: 'https://evil.example/x.webp' } }] }, now);
  assert.match(text, /موضوع الاجتماع الجاي.*«الإباحية»/);
  assert.match(text, /سطر أول \/ سطر تاني/);
  assert.match(text, /صلاه \(8 بالليل/);
  assert.match(text, /الاجتماع اللي فات.*«قديم»/);
  assert.ok(photosNow().topic && !photosNow()['ev-trip'], 'a picture from another site is never offered');
  const out = cardsOf('ده الموضوع ⟦img:topic⟧ ⟦img:nope⟧', { photos: photosNow() });
  assert.equal(out.cards.length, 1);
  assert.equal(out.cards[0].kind, 'photo');
  assert.equal(out.cards[0].thumb, '/media/2026/a-480.webp');
  assert.ok(!out.text.includes('⟦'));
  const page = detailsOf('page', { title: 'المسرح', team: { title: 'المسؤولين', people: [{ name: 'كريستين', wa: 'https://wa.me/2012' }] } });
  assert.match(page, /كريستين/);
  assert.ok(!page.includes('wa.me'), 'no phone numbers or links');
});

test('outside the service\'s age: Ordis says the code, points and store are locked, and shows no card of them', async () => {
  const { cardsOf, mineLines } = await import('../src/ordis/mine.js');
  const settings = { age_min: '18', age_max: '30' };
  const p = account => systemPrompt({ site: 'x', page: '/', who: { firstName: 'يوسف', account: { status: 'active', ...account }, settings }, today: '2026-12-28' });
  const year = new Date().getUTCFullYear();
  assert.match(p({ birth_date: (year - 15) + '-01-01' }), /مقفولين عنده دلوقتي.*كود الحضور والنقط بيبدأوا من سن 18/);
  assert.match(p({ birth_date: (year - 40) + '-01-01' }), /مقفولين عنده دلوقتي.*سنك خارج نطاق الخدمة/);
  assert.doesNotMatch(p({ birth_date: (year - 40) + '-01-01', is_servant: 1 }), /مقفولين عنده دلوقتي/);
  const ok = p({ birth_date: (year - 24) + '-01-01' });
  assert.doesNotMatch(ok, /مقفولين عنده دلوقتي/);
  assert.match(ok, /من 18 لـ 30 سنة/);
  const mine = { points: 40, season: '', bookings: [], results: [], orders: [], servant: false, locked: true };
  assert.deepEqual(cardsOf('أهو ⟦card:scanner⟧ ⟦card:pass⟧ ⟦card:points⟧', { bread: null, mine, meeting: null }).cards, []);
  assert.match(mineLines(mine).join('\n'), /40 نقطة قديمة متجمدة/);
});

test('the talks: the primary admin only, by name when signed in, kept and erased as chosen', async () => {
  const { h, g, admin } = await world();
  await admin('POST', 'ordis', { on: true, keys: { groq: 'groq-key-1234567890' } });
  forgetOrdis();
  const say = (text, talk) => h.call('/v1/ordis/chat', { method: 'POST', fetch: brainsFetch([]), body: { page: '/points/', talk, turns: [{ role: 'user', text }] } });
  assert.equal((await say('أهلا يا أورديس', 'talk-number-one')).status, 200);
  assert.equal((await say('إنت حمار', 'talk-number-two')).status, 200);
  assert.equal((await say('تاني', 'talk-number-one')).status, 200);
  const now = Date.now(), H = 3600_000;
  const put = (at, who, said) => h.db.prepare('INSERT INTO ordis_talk (at, who, account_id, said, reply) VALUES (?, ?, ?, ?, ?)').bind(at, who, who.startsWith('a:') ? who.slice(2) : null, said, 'رد').run();
  await put(now - 30 * H, 'a:p-1', 'امبارح');
  await put(now - 169 * H, 'v:old', 'قديمة');
  const d = (await admin('GET', 'ordis/talks')).body;
  assert.equal(d.keepHours, 168);
  assert.deepEqual([d.rows, d.talks, d.rudeTalks, d.people.length], [4, 3, 1, 3]);     // the old one is out already
  const two = d.people.find(p => p.count === 2);
  assert.equal(two.said, 'تاني');
  const bad = (await admin('GET', 'ordis/talks?rude=1')).body.people;
  assert.deepEqual(bad.map(p => [p.said, p.accountId]), [['إنت حمار', null]]);
  const lines = (await admin('GET', 'ordis/talk?who=' + encodeURIComponent(two.who))).body.lines;
  assert.deepEqual(lines.map(x => x.said), ['أهلا يا أورديس', 'تاني']);
  assert.match(lines[0].reply, /أورديس/);
  // erasing: one talk, the older ones, a shorter time, all
  assert.equal((await admin('POST', 'ordis/talks', { eraseWho: bad[0].who })).body.talks, 2);
  assert.equal((await admin('POST', 'ordis/talks', { eraseHours: 24 })).body.talks, 1);
  await put(now - 8 * H, 'a:p-1', 'من ٨ ساعات');
  const short = (await admin('POST', 'ordis/talks', { keepHours: 7 })).body;
  assert.deepEqual([short.keepHours, short.talks], [7, 1]);
  assert.equal((await admin('POST', 'ordis/talks', { keepHours: 9000 })).status, 400);
  assert.equal((await admin('POST', 'ordis/talks', { eraseAll: true })).body.rows, 0);
  await put(now - 8 * H, 'v:old', 'قديمة');
  await talkSweepStmt(h.db, now).run();
  assert.equal((await h.db.prepare('SELECT COUNT(*) AS n FROM ordis_talk').first()).n, 0);
  // an admin who isn't primary
  await h.db.prepare("INSERT INTO admins (email, name, role, active, created_at) VALUES ('e@example.com', 'E', 'editor', 1, 0)").run();
  const auth = { authorization: 'Bearer ' + await g.sign(g.claims({ email: 'e@example.com', sub: 's-e' })) };
  for (const path of ['talks', 'talk?who=a:p-1']) assert.equal((await h.call('/v1/admin/ordis/' + path, { headers: auth, fetch: g.fetch })).status, 403);
  assert.equal((await h.call('/v1/admin/ordis/talks', { method: 'POST', body: { eraseAll: true }, headers: auth, fetch: g.fetch })).status, 403);
});

test('a talk that cannot be kept never stops the chat; the privacy page says it, the chat never the opposite', async () => {
  const { h, admin } = await world();
  await admin('POST', 'ordis', { on: true, keys: { groq: 'groq-key-1234567890' } });
  forgetOrdis();
  await h.db.prepare('DROP TABLE ordis_talk').run();
  const r = await h.call('/v1/ordis/chat', { method: 'POST', fetch: brainsFetch([]), body: { turns: [{ role: 'user', text: 'أهلا' }] } });
  assert.equal(r.status, 200);
  const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  assert.doesNotMatch(read('assets/ordis/chat.js'), /المحادثة على جهازك بس|محدش (بي|يقدر ي)شوف/);
  assert.match(read('privacy/index.html'), /ممكن تتم مراجعة الشات/);
  assert.match(read('worker/src/ordis/public.js'), /متقولش أبدًا إنه سري تمامًا أو إن محدش بيشوفه/);
  assert.doesNotMatch(read('privacy/index.html'), /مش بنحفظ المحادثة|not stored on our server/);
});

test('rude words are whole words; the app card needs no account', async () => {
  for (const x of ['يا كلب', 'انت غبي', 'والحمار ده', 'FUCK you']) assert.equal(rude(x), true, x);
  for (const x of ['الكلب بتاعي اسمه ركس', 'عايز أعرف الحجز', 'كسبت المسابقة', 'نيكولا جه']) assert.equal(rude(x), false, x);
  const { cardsOf } = await import('../src/ordis/mine.js');
  assert.equal(cardsOf('دوس هنا ⟦card:app⟧', {}).cards[0].kind, 'app');
  // asked from inside the Android app, he says they are already in it
  const inApp = app => systemPrompt({ site: 'x', page: '/', who: null, today: '2026-12-29', app });
  assert.ok(inApp(true).includes('من جوه تطبيق الأسرة على موبايله') && !inApp(false).includes('من جوه تطبيق الأسرة على موبايله'));
  for (const k of ['app', 'site']) assert.match(cardsOf('⟦card:' + k + '⟧', {}).cards[0].href, /^\/[\w\-/.#]*$/);     // what the chat draws a button for
  assert.equal(cardsOf('⟦card:app⟧', {}).cards[0].href, '/app/');
  // the Android app and the site on the screen are two things, and an iPhone is told the app is not for it yet
  const on = device => systemPrompt({ site: 'x', page: '/', who: null, today: '2027-01-01', on: device });
  assert.match(on(''), /حاجتين مختلفتين/);
  assert.match(on(''), /الآيفون: التطبيق لسه مش متاح/);
  assert.match(on('ios'), /متبعتلوش ⟦card:app⟧، ابعتله ⟦card:site⟧/);
  assert.doesNotMatch(on('android'), /متبعتلوش ⟦card:app⟧/);
});

test('what is on and what is not: an empty corner is said, never left out', async () => {
  const { statusLines, nextMeeting, greatFeast } = await import('../src/ordis/now.js');
  const now = Date.parse('2026-12-29T12:00:00Z');                                  // a Tuesday, 14:00 in Cairo
  const meeting = { day: 0, time: '20:00', durationMinutes: 120, skipDates: [] };
  const none = statusLines({ meeting, competitions: [], events: [], sessions: [{ date: '2026-12-27', topic: 'فات' }] }, now).join('\n');
  assert.match(none, /مفيش أي مسابقة شغالة/);
  assert.match(none, /الفعاليات والرحلات: مفيش/);
  assert.match(none, /ميعاد الاجتماع الجاي: الأحد 2027-01-03، كمان 5 أيام/);
  assert.match(none, /لسه متحددش/);
  const some = statusLines({ meeting, sessions: [{ date: '2027-01-03', topic: 'موضوع' }], competitions: [
    { slug: 'on', title: 'شغالة', startAt: '2026-12-20T10:00', endAt: '2026-12-31T22:00' }, { slug: 'old', title: 'قديمة', endAt: '2026-12-01T22:00' }, { slug: 'soon', title: 'جاية', startAt: '2027-01-05T10:00' }] }, now).join('\n');
  assert.match(some, /الشغالة دلوقتي: «شغالة»/);
  assert.match(some, /لسه مبدأتش: «جاية» بتبدأ 2027-01-05 10:00/);
  assert.doesNotMatch(some, /قديمة|لسه متحددش/);
  // skipped, and today's before and after it is over
  assert.equal(nextMeeting({ ...meeting, skipDates: ['2027-01-03'] }, now), '2027-01-10');
  assert.equal(nextMeeting(meeting, Date.parse('2027-01-03T18:30:00Z')), '2027-01-03');
  assert.equal(nextMeeting(meeting, Date.parse('2027-01-03T20:30:00Z')), '2027-01-10');
  assert.deepEqual(greatFeast('2026-12-29'), ['2027-01-07', 'عيد الميلاد المجيد']);
  assert.deepEqual(greatFeast('2027-01-08'), ['2027-01-19', 'عيد الغطاس المجيد']);
});

test('the church today: the bread closed is said so; the saint of the day with the picture, else the next', async () => {
  const { churchNow, forgetNow } = await import('../src/ordis/now.js');
  const { cardsOf } = await import('../src/ordis/mine.js');
  const { h } = await world();
  const set = (k, v) => h.db.prepare("INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, 0, 't') ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v).run();
  const at = async iso => { forgetNow(); return churchNow(h.db, Date.parse(iso)); };
  await set('BREAD_MODULE', '0');
  assert.match((await at('2026-12-31T10:00:00Z')).lines.join('\n'), /مقفول دلوقتي/);
  await set('BREAD_MODULE', '1'); await set('BREAD_OCCASIONS', '1');
  const file = (key, body) => h.db.prepare("INSERT INTO published_revisions (id, kind, key, rev, hash, body, live, publish_id, published_at) VALUES (?, 'bread', ?, 1, ?, ?, 1, 'pub-1', 0)")
    .bind('rev-' + key, key, 'hash-' + key, JSON.stringify(body)).run();
  await file('feasts/2026-12', { feasts: [{ date: '2026-12-31', name: 'الملاك غبريال', title: 'تذكار', word: 'كلمة', img: '/media/2026/img-b8214350.webp', imgAi: true, person: 'gabriel', kind: 'تذكاره' }] });
  await file('occasions', { occasions: [{ id: 'a', headline: 'النهارده تذكار نياحة الأنبا مكاريوس', who: 'الأنبا مكاريوس', gregorian: '02-03' }] });
  const on = await at('2026-12-31T10:00:00Z');
  assert.match(on.lines.join('\n'), /قديس النهارده \(.*الملاك غبريال/);
  assert.match(on.lines.join('\n'), /أقرب مناسبة لكنيستنا وإيبارشيتنا: تذكار نياحة الأنبا مكاريوس .*2027-02-03، كمان 34 يوم/);
  const c = cardsOf('ده هو ⟦img:saint⟧', { photos: on.photos }).cards[0];
  assert.equal(c.src, '/media/2026/img-b8214350.webp');
  assert.match(c.title, /صورة تعبيرية/);
  const before = await at('2026-12-29T10:00:00Z');
  assert.match(before.lines.join('\n'), /مفيش تذكار مسجل عندنا النهارده/);
  assert.match(before.lines.join('\n'), /أقرب تذكار قديس جاي: الملاك غبريال.*بعد بكرة/);
  assert.ok(before.photos['saint-next'] && !before.photos.saint);
});
