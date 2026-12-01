// P7: the hymn's words on the recording's own clock. In: the approved text (stanzas of lines) and the word times that
// faster-whisper heard (khobzna-work/p7-praise/<id>-chunks.json or -words.json). Out: p7/local/<id>-sync.json.
// Alignment: dynamic programming over normalised words (letters only; alef/ya/ta-marbuta/hamza folded), a fuzzy word
// score, the recording may sing extra words (refrains, repeats: skipped) and miss some (their time is interpolated).
// Usage: node docs/daily-bread/saints/p7/tools/hymn-sync.mjs <id>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..', '..');
const WORK = 'D:/private_projects/khobzna-work/p7-praise';
const id = process.argv[2];
const norm = w => w.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآٱا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئء]/g, 'ء').replace(/ڤ/g, 'ف').replace(/[^\u0621-\u064A]/g, '');
function sim(a, b) {   // 1 − normalised edit distance
  a = norm(a); b = norm(b); if (!a || !b) return 0;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[a.length][b.length] / Math.max(a.length, b.length);
}

const SRC = {
  mercurius: () => {
    const o = JSON.parse(readFileSync(join(ROOT, 'daily-bread/data/occasions.json'), 'utf8')).patrons.patron.praise;
    return { title: 'مديح الشهيد العظيم أبي سيفين', by: 'التسجيل: قناة CTV', words: `${WORK}/mercurius-chunks.json`, audio: 'local/mercurius-full.m4a',
      stanzas: o.verses.map(v => [...v, o.refrain]) };
  },
  athanasius: () => ({ title: 'مديح البابا أثناسيوس الرسولي', by: 'التسجيل: الشماس بولس ملاك · قناة ME Sat · الكلام من التسجيل (بيتراجع)', words: `${WORK}/athanasius-words.json`, audio: 'local/athanasius-full.m4a',
    stanzas: JSON.parse(readFileSync(`${WORK}/athanasius-text.json`, 'utf8')) })
};
const S = SRC[id]();
const asr = JSON.parse(readFileSync(S.words, 'utf8'));
const exp = [];   // [stanza, line, word]
S.stanzas.forEach((st, a) => st.forEach((l, b) => l.split(/\s+/).filter(Boolean).forEach(w => exp.push({ a, b, w }))));

// DP: score = matches; gaps free on the recording's side (extra sung words), small cost for a missing text word
const n = exp.length, m = asr.length, GAP_T = -0.15;
const F = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
const B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
for (let i = 1; i <= n; i++) { F[i][0] = F[i - 1][0] + GAP_T; B[i][0] = 1; }
for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
  const s = sim(exp[i - 1].w, asr[j - 1].w), mt = F[i - 1][j - 1] + (s >= 0.5 ? s : -0.6);
  const up = F[i - 1][j] + GAP_T, left = F[i][j - 1];
  if (mt >= up && mt >= left) { F[i][j] = mt; B[i][j] = 0; } else if (up >= left) { F[i][j] = up; B[i][j] = 1; } else { F[i][j] = left; B[i][j] = 2; }
}
let i = n, j = m;
while (i > 0 && j > 0) { const b = B[i][j]; if (b === 0) { if (sim(exp[i - 1].w, asr[j - 1].w) >= 0.5) exp[i - 1].t = asr[j - 1].s; i--; j--; } else if (b === 1) i--; else j--; }
// interpolate the words nobody matched, keep times rising
const known = exp.map((e, k) => (e.t != null ? k : -1)).filter(k => k >= 0);
let hits = known.length;
for (let k = 0; k < n; k++) if (exp[k].t == null) {
  const p = known.filter(x => x < k).pop(), q = known.find(x => x > k);
  exp[k].t = p == null ? exp[q].t - (q - k) * 0.6 : q == null ? exp[p].t + (k - p) * 0.6 : exp[p].t + (exp[q].t - exp[p].t) * (k - p) / (q - p);
}
for (let k = 1; k < n; k++) if (exp[k].t < exp[k - 1].t) exp[k].t = exp[k - 1].t + 0.05;
const dur = Number((asr.at(-1).e + 4).toFixed(1));
const stanzas = S.stanzas.map((st, a) => st.map((l, b) => ({ w: exp.filter(e => e.a === a && e.b === b).map(e => [e.w, Number(e.t.toFixed(2))]) })));
writeFileSync(join(HERE, '..', 'local', `${id}-sync.json`), JSON.stringify({ title: S.title, by: S.by, audio: S.audio, dur, stanzas }));
console.log(id, 'words', n, 'matched', hits, `(${Math.round(hits / n * 100)}%)`, 'dur', dur);
