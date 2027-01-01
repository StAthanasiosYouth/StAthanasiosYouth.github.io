/*
 * Ordis 04B: the AI brains (docs/ordis/04B-PLAN.md). Every brain runs on its provider's servers, on its FREE tier:
 * nothing is downloaded or stored here, and no billing is ever set up (owner 2026-12-11, final). When a provider says
 * «enough for now» (HTTP 429) the next one in the order answers; the person never notices.
 *
 * Keys: a Worker secret (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY) wins; else the one the primary admin pasted
 * in «أورديس» (settings ORDIS_KEY_<BRAIN>, never sent back to any page). Models: settings ORDIS_MODEL_<BRAIN> or the
 * default below, changeable in the admin when a provider renames its models.
 */

export const BRAINS = {
  // 2026-12-11 measured: gemini-3.5-flash-lite answers in under a second; gemini-flash-latest took over 25 s
  gemini: { label: 'Google Gemini', model: 'gemini-3.5-flash-lite', secret: 'GEMINI_API_KEY' },
  groq: { label: 'Groq', model: 'openai/gpt-oss-120b', secret: 'GROQ_API_KEY' },
  // 2026-12-11: Cerebras now wants a card, so the third brain is OpenRouter's free models (no card; ~50 a day)
  // 2026-12-11 measured: gpt-oss-120b:free gone, gemma-4-31b:free busy; nemotron-3-ultra:free answers in ~2.5 s
  openrouter: { label: 'OpenRouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free', secret: 'OPENROUTER_API_KEY' }
};
export const BRAIN_IDS = Object.keys(BRAINS);

/* each brain's free share a day, read from the providers' own pages on 2026-12-11 for the default models
   (AI Studio «Rate limit», Groq «Limits», OpenRouter's free tier). The admin shows «what's left» from these:
   an estimate, since the providers keep the real count. Groq's tokens a day are its real ceiling. */
export const DAILY = {
  gemini: { rpd: 500, resets: '١٠ الصبح (نص الليل في أمريكا)' },
  groq: { rpd: 1000, tpd: 200000, resets: 'بالتدريج على مدار اليوم' },
  openrouter: { rpd: 50, resets: '٢ الصبح (نص الليل جرينتش)' }
};

const OPENAI_URL = { groq: 'https://api.groq.com/openai/v1/chat/completions', openrouter: 'https://openrouter.ai/api/v1/chat/completions' };
const GEMINI_URL = m => 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent';
const OPENROUTER_SPARE = ['nvidia/nemotron-3.5-lightning:free', 'z-ai/glm-5.3:free'];      // free only, always
const TIMEOUT_MS = 25_000;

export class BrainError extends Error {
  constructor(code, status, detail) { super(code); this.code = code; this.status = status || 0; this.detail = detail || ''; }
}

function codeOf(status) {
  if (status === 429) return 'rate';
  if (status === 401 || status === 403) return 'key';
  if (status === 404 || status === 400) return 'model';
  return 'down';
}

/*
 * ask(fetch, brain, { key, model, system, turns }) → { text, tokens }
 * turns: [{ role: 'user' | 'ordis', text }] (oldest first, the last one is the person's)
 */
export async function ask(fetch, brain, { key, model, system, turns, max = 1024 }) {
  let res;
  try {
    if (brain === 'gemini') {
      res = await fetch(GEMINI_URL(model), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: turns.map(t => ({ role: t.role === 'ordis' ? 'model' : 'user', parts: [{ text: t.text }] })),
          generationConfig: { maxOutputTokens: max, temperature: 0.9 }
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    } else {
      const body = {
        model,
        messages: [{ role: 'system', content: system }, ...turns.map(t => ({ role: t.role === 'ordis' ? 'assistant' : 'user', content: t.text }))],
        max_tokens: max,
        temperature: 0.9
      };
      if (brain === 'openrouter') {
        // its free models think first, and the thinking counts in max_tokens: with 1024 the reply came back empty
        // (every one of its tries in December 2026). Little thinking, room for it, and another free model if one is gone.
        body.reasoning = { effort: 'low' };
        body.max_tokens = max + 2000;
        body.models = [model, ...OPENROUTER_SPARE.filter(m => m !== model)];
        delete body.model;
      } else if (/gpt-oss/.test(model)) body.reasoning_effort = 'low';
      res = await fetch(OPENAI_URL[brain], {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    }
  } catch (e) {
    throw new BrainError('down', 0, e && e.name === 'TimeoutError' ? 'timeout' : 'network');
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = String((j.error && (j.error.message || j.error.status)) || j.message || '').slice(0, 200); } catch { /* none */ }
    throw new BrainError(codeOf(res.status), res.status, detail);
  }
  let data;
  try { data = await res.json(); } catch { throw new BrainError('bad'); }
  let text = '';
  let tokens = 0;
  if (brain === 'gemini') {
    const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
    text = parts.filter(p => !p.thought).map(p => p.text || '').join('');
    tokens = Number((data.usageMetadata || {}).totalTokenCount) || 0;
  } else {
    text = String(((((data.choices || [])[0] || {}).message) || {}).content || '');
    tokens = Number((data.usage || {}).total_tokens) || 0;
  }
  text = text.trim();
  if (!text) throw new BrainError('bad');
  return { text, tokens };
}

/* the provider's model names that can chat (the admin's test shows them when a model name is wrong) */
export async function models(fetch, brain, key) {
  try {
    if (brain === 'gemini') {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return [];
      const j = await res.json();
      return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name).replace(/^models\//, '')).slice(0, 40);
    }
    const res = await fetch(OPENAI_URL[brain].replace('/chat/completions', '/models'), { headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    const j = await res.json();
    const ids = (j.data || []).map(m => String(m.id));
    return (brain === 'openrouter' ? ids.filter(x => /:free$/.test(x)) : ids).slice(0, 40);
  } catch {
    return [];
  }
}
