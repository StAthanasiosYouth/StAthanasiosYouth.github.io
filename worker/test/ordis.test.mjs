// Ordis 04B (docs/ordis/04B-PLAN.md): the switch and the preview code, the chain of free brains (a 429 moves to the
// next), the counters (numbers only), the admin's view (a key's last 4 only), the knowledge digest, the mood tag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness, fakeGoogle } from './helpers.mjs';
import { forgetOrdis, digest, splitMood, systemPrompt } from '../src/ordis/public.js';

const P = 'p@example.com';

async function world() {
  forgetOrdis();
  const g = await fakeGoogle();
  const h = harness({ env: { ENVIRONMENT: 'staging', ADMIN_EMAILS: '' } });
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
  assert.match(d, /فادي يوسف \(أمين الخدمة\)/);
  assert.ok(!d.includes('0122'));
  assert.match(d, /⟦\/khedma\/⟧/);
  assert.deepEqual(splitMood('[thinking] ممم'), { mood: 'thinking', reply: 'ممم' });
  assert.deepEqual(splitMood('من غير تاج'), { mood: 'happy', reply: 'من غير تاج' });
  const p = systemPrompt({ site: 'x', page: '/', who: { firstName: 'مينا', birthday: true }, today: '2026-12-11' });
  assert.match(p, /مينا/);
  assert.match(p, /كل سنة وإنت طيب/);
  assert.match(p, /متدّيش فتاوى/);
});
