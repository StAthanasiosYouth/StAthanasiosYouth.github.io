/*
 * Ordis 04B in the admin («أورديس», docs/ordis/04B-PLAN.md): how things are today and the few switches.
 *
 *   GET  /v1/admin/ordis        → the switch, the preview link's code, each brain (key set?, model, today, 7 days),
 *                                 people who chatted today, the per-person ceiling. Numbers only (the talks: talk.js).
 *   POST /v1/admin/ordis        { on?, order?, ceiling?, keys?, models?, preview?, freshDrop?, freshNow? }  the primary admin only (production)
 *                               freshDrop { key, text }: take one of today's fresh bubble lines out; freshNow: his brain writes new ones now
 *                               (fresh.js). GET also returns fresh: { day, brain, at, lines }.
 *   POST /v1/admin/ordis/test   { brain }  → { works, code?, status?, detail?, models?, ms, reply? }  one tiny question
 *
 * A pasted key is kept in settings (ORDIS_KEY_<BRAIN>) and never sent back: the page sees only its last 4 characters.
 */

import { ApiError } from '../lib/http.js';
import { retry, cairoText } from '../lib/db.js';
import { activityStmt } from '../lib/activity.js';
import { randomId } from '../lib/hash.js';
import { BRAINS, BRAIN_IDS, DAILY, ask, models, BrainError } from './brains.js';
import { ordisSettings, forgetOrdis, keyOf, modelOf, orderOf, systemPrompt, splitMood } from './public.js';
import { readFresh, saveFresh, makeFresh, FRESH_KEYS } from './fresh.js';

const DAY_S = 86400;

function primaryOnly(ctx) {
  if (ctx.env.ENVIRONMENT === 'production' && ctx.actor.role !== 'primary') {
    throw new ApiError('denied', 'primary only', { message: 'إعدادات أورديس للأدمن الأساسي بس.' });
  }
}

/* GET /v1/admin/ordis */
export async function adminOrdis(ctx) {
  const env = ctx.env;
  const s = await ordisSettings(env, Date.now() + 60_000);   // fresh
  const now = Date.now();
  const day = cairoText(now).slice(0, 10);
  const weekAgo = cairoText(now - 6 * DAY_S * 1000).slice(0, 10);
  const window = Math.floor(now / 1000 / DAY_S) * DAY_S;
  const [rows, people] = await retry(() => env.DB.batch([
    env.DB.prepare('SELECT * FROM ordis_usage WHERE day >= ? ORDER BY day'),
    env.DB.prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE key LIKE 'ordis.day:%' AND window = ?")
  ].map((st, i) => i === 0 ? st.bind(weekAgo) : st.bind(window))));
  const days = {};
  for (const r of rows.results) days[r.day] = (days[r.day] || 0) + r.msgs;
  /* about how many messages a brain has left today: its daily share minus today's, by requests and (Groq) by tokens */
  function leftOf(id, today, at) {
    const d = DAILY[id];
    if (!d) return null;
    const msgs = today.msgs || 0;
    const per = msgs ? Math.max(500, Math.round((today.tokens || 0) / msgs)) : 2000;
    let left = d.rpd - msgs;
    if (d.tpd) left = Math.min(left, Math.floor((d.tpd - (today.tokens || 0)) / per));
    const resting = today.spent_at && at - today.spent_at < 15 * 60_000;
    return { left: resting ? 0 : Math.max(0, left), of: d.tpd ? Math.min(d.rpd, Math.floor(d.tpd / per)) : d.rpd, resets: d.resets, resting: !!resting };
  }
  const brains = BRAIN_IDS.map(id => {
    const secret = String(env[BRAINS[id].secret] || '');
    const pasted = String(s['ORDIS_KEY_' + id.toUpperCase()] || '');
    const key = keyOf(env, s, id);
    const today = rows.results.find(r => r.day === day && r.brain === id) || {};
    return {
      id, label: BRAINS[id].label, model: modelOf(s, id), defaultModel: BRAINS[id].model,
      key: key ? { from: secret ? 'secret' : 'admin', tail: key.slice(-4) } : null,
      pastedTail: pasted ? pasted.slice(-4) : '',
      today: { msgs: today.msgs || 0, tokens: today.tokens || 0, fails: today.fails || 0, lastError: today.last_error || '', lastErrorAt: today.last_error_at || 0, spentAt: today.spent_at || 0 },
      week: rows.results.filter(r => r.brain === id).reduce((n, r) => n + r.msgs, 0),
      left: leftOf(id, today, now)
    };
  });
  return {
    on: s.ORDIS_AI === '1',
    preview: ctx.env.ENVIRONMENT !== 'production' || ctx.actor.role === 'primary' ? s.ORDIS_AI_PREVIEW || '' : '',
    order: orderOf(s),
    ceiling: Number(s.ORDIS_DAY_CEILING) || 100,
    brains,
    today: { day, msgs: brains.reduce((n, b) => n + b.today.msgs, 0), people: (people.results[0] || {}).n || 0 },
    week: Object.keys(days).sort().map(d => ({ day: d, msgs: days[d] })),
    fresh: await readFresh(env).then(f => f && f.lines ? { day: f.day, brain: f.brain, at: f.at, lines: f.lines, today: f.day === day } : null).catch(() => null)
  };
}

/* POST /v1/admin/ordis */
export async function adminOrdisSave(ctx) {
  primaryOnly(ctx);
  const b = ctx.body || {};
  const now = Date.now();
  const set = [];
  const said = [];
  const put = (key, value) => set.push(ctx.env.DB.prepare(
    'INSERT INTO settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by'
  ).bind(key, value, now, ctx.actor.email));
  if (typeof b.on === 'boolean') { put('ORDIS_AI', b.on ? '1' : '0'); said.push(b.on ? 'شغّل مخ أورديس' : 'قفل مخ أورديس'); }
  if (Array.isArray(b.order)) {
    const order = b.order.filter(x => BRAIN_IDS.includes(x));
    if (order.length !== new Set(order).size || !order.length) throw new ApiError('bad', 'order', { field: 'order' });
    put('ORDIS_AI_ORDER', order.join(',')); said.push('ترتيب المخ');
  }
  if (b.ceiling != null) {
    const n = Number(b.ceiling);
    if (!Number.isInteger(n) || n < 10 || n > 1000) throw new ApiError('bad', 'ceiling', { field: 'ceiling', message: 'من 10 لـ 1000.' });
    put('ORDIS_DAY_CEILING', String(n)); said.push('حد الشخص في اليوم');
  }
  for (const [id, value] of Object.entries(b.keys || {})) {
    if (!BRAIN_IDS.includes(id)) throw new ApiError('bad', 'brain', { field: 'keys' });
    const v = String(value || '').trim();
    if (v && (v.length < 10 || v.length > 300 || /\s/.test(v))) throw new ApiError('bad', 'key', { field: 'key_' + id, message: 'المفتاح شكله مش مظبوط.' });
    put('ORDIS_KEY_' + id.toUpperCase(), v); said.push((v ? 'مفتاح ' : 'شال مفتاح ') + BRAINS[id].label);
  }
  for (const [id, value] of Object.entries(b.models || {})) {
    if (!BRAIN_IDS.includes(id)) throw new ApiError('bad', 'brain', { field: 'models' });
    const v = String(value || '').trim();
    if (v && !/^[\w.\-/:]{2,80}$/.test(v)) throw new ApiError('bad', 'model', { field: 'model_' + id });
    put('ORDIS_MODEL_' + id.toUpperCase(), v); said.push('موديل ' + BRAINS[id].label);
  }
  if (b.preview === 'new') { put('ORDIS_AI_PREVIEW', randomId('op-', 12)); said.push('لينك تجربة جديد'); }
  if (b.preview === 'off') { put('ORDIS_AI_PREVIEW', ''); said.push('قفل لينك التجربة'); }
  // the day's fresh bubble lines (fresh.js): drop one, or have him write new ones now
  if (b.freshDrop && typeof b.freshDrop === 'object') {
    const k = String(b.freshDrop.key || ''), t = String(b.freshDrop.text || '');
    if (!FRESH_KEYS.includes(k)) throw new ApiError('bad', 'key', { field: 'freshDrop' });
    const f = await readFresh(ctx.env);
    if (f && f.lines && Array.isArray(f.lines[k])) {
      f.lines[k] = f.lines[k].filter(x => x !== t);
      if (!f.lines[k].length) delete f.lines[k];
      await saveFresh(ctx.env, f, ctx.actor.email);
    }
    said.push('شال جملة من جمل النهارده');
  }
  if (b.freshNow === true) {
    const f = await makeFresh(ctx.env, now, { force: true, fetch: ctx.fetch, by: ctx.actor.email });
    if (!f) throw new ApiError('busy', 'fresh', { message: 'المخ مقدرش يكتب جمل دلوقتي. جرّب كمان شوية.' });
    said.push('كتب جمل جديدة للنهارده');
  }
  if (!set.length && !said.length) throw new ApiError('bad', 'nothing');
  set.push(activityStmt(ctx.env.DB, {
    actor: ctx.actor.email, actorName: ctx.actor.name, action: 'ordis.settings', entityType: 'settings', entityId: 'ORDIS',
    entityTitle: 'أورديس', summary: 'أورديس: ' + said.join('، ')
  }));
  await retry(() => ctx.env.DB.batch(set));
  forgetOrdis();
  return adminOrdis(ctx);
}

/* POST /v1/admin/ordis/test */
export async function adminOrdisTest(ctx) {
  primaryOnly(ctx);
  const id = String((ctx.body || {}).brain || '');
  if (!BRAIN_IDS.includes(id)) throw new ApiError('bad', 'brain');
  const s = await ordisSettings(ctx.env, Date.now() + 60_000);
  const key = keyOf(ctx.env, s, id);
  if (!key) return { works: false, code: 'nokey', ms: 0 };
  const t0 = Date.now();
  try {
    const out = await ask(ctx.fetch, id, {
      key, model: modelOf(s, id),
      system: systemPrompt({ site: '', page: '/admin/', who: null, today: cairoText(t0).slice(0, 10) }),
      turns: [{ role: 'user', text: 'عرّف نفسك في جملة واحدة.' }]
    });
    return { works: true, ms: Date.now() - t0, model: modelOf(s, id), reply: splitMood(out.text).reply.slice(0, 300) };
  } catch (e) {
    const code = e instanceof BrainError ? e.code : 'down';
    // a wrong model name: the names this key can use, so the admin can pick one
    return { works: false, code, status: e.status || 0, detail: e.detail || '', ms: Date.now() - t0, models: code === 'model' || code === 'down' ? await models(ctx.fetch, id, key) : [] };
  }
}
