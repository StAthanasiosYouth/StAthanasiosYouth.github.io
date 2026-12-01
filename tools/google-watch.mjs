// Weekly «مراقبة جوجل» (.github/workflows/google-watch.yml): is Google showing the
// family domain yet, or still the old github.io address? Read-only: asks the
// Search Console URL Inspection API (service account gsc-watch, Restricted
// user on sc-domain:stathanasiosyouthsafaga.social, no key: GitHub OIDC) and
// checks the live redirects, then rewrites docs/GOOGLE-WATCH.md («الزتونة» +
// a new log entry on top) and writes the issue comment to $SUMMARY_FILE.
//
//   ACCESS_TOKEN=… node tools/google-watch.mjs            (CI)
//   node tools/google-watch.mjs --dry                     (no token: site checks only, prints)

import { readFileSync, writeFileSync } from 'node:fs';
import { ROOT } from './lib/gs.mjs';

const NEW = 'https://stathanasiosyouthsafaga.social/';
const OLD = 'https://stathanasiosyouth.github.io/';
const PROPERTY = 'sc-domain:stathanasiosyouthsafaga.social';
const DEADLINE = '2026-12-28';      // four weeks after the Change of Address (2026-11-30)
const FILE = ROOT + 'docs/GOOGLE-WATCH.md';
const DRY = process.argv.includes('--dry');
const today = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);   // Cairo date

async function head(url) {
  try {
    const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'google-watch (family site check)' } });
    return { status: res.status, location: res.headers.get('location') || '' };
  }
  catch (err) { return { status: 0, location: '', error: String(err.message || err) }; }
}

async function site() {
  const home = await head(NEW);
  const old = await head(OLD);
  const voice = await head(NEW + 'your-voice-matters/');
  let robots = '';
  try { robots = await (await fetch(NEW + 'robots.txt')).text(); } catch { /* reported below */ }
  return {
    home: home.status === 200,
    redirect: old.status === 301 && old.location.startsWith(NEW),
    voice: voice.status === 200,
    robots: robots.includes(`Sitemap: ${NEW}sitemap.xml`),
    raw: { home: home.status, old: `${old.status} ${old.location}`, voice: voice.status }
  };
}

async function inspect(url) {
  const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.ACCESS_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ inspectionUrl: url, siteUrl: PROPERTY, languageCode: 'en' })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Search Console ${res.status}: ${body.error?.message || 'no answer'}`);
  const s = body.inspectionResult?.indexStatusResult || {};
  return { verdict: s.verdict || '?', coverage: s.coverageState || '?', canonical: s.googleCanonical || '', lastCrawl: (s.lastCrawlTime || '').slice(0, 10) };
}

function previousState(text) {
  const m = text.match(/<!-- state: (\{.*?\}) -->/);
  try { return m ? JSON.parse(m[1]) : {}; } catch { return {}; }
}

const checks = await site();
let home = null, about = null, apiError = '';
if (!DRY) {
  try { home = await inspect(NEW); about = await inspect(NEW + 'about/'); }
  catch (err) { apiError = err.message; }
}

const siteOk = checks.home && checks.redirect && checks.voice && checks.robots;
const solved = Boolean(home && home.canonical.startsWith(NEW));
const late = today >= DEADLINE;

let verdict, need;
if (!siteOk) { verdict = '⚠️ محتاجة تدخّل'; need = 'الموقع أو التحويل فيه مشكلة. ابعت لـ Claude: «google-watch بيقول الموقع فيه مشكلة».'; }
else if (apiError) { verdict = '⚠️ محتاجة تدخّل'; need = 'الأداة مقدرتش تسأل Search Console. ابعت لـ Claude: «google-watch مش قادر يوصل لـ Search Console».'; }
else if (solved) { verdict = '✅ اتحلت'; need = 'ابعت لـ Claude: «جرّب تضيف لينك الموقع لصفحة الكنيسة على خرائط جوجل». وبعدها ممكن توقف المراقبة.'; }
else if (late) { verdict = '⚠️ محتاجة تدخّل'; need = `عدّى ${DEADLINE} وجوجل لسه مختار العنوان القديم. ابعت لـ Claude: «google-watch: جوجل لسه على github.io بعد 4 أسابيع».`; }
else { verdict = '⏳ لسه'; need = 'مفيش. استنى.'; }

const text = readFileSync(FILE, 'utf8');
const before = previousState(text);
const state = { canonical: home?.canonical || before.canonical || '', coverage: home?.coverage || before.coverage || '' };
let change = 'مفيش تغيير عن الأسبوع اللي فات.';
if (home && before.canonical && before.canonical !== home.canonical) change = `جوجل غيّر العنوان الأصلي للرئيسية من \`${before.canonical}\` لـ \`${home.canonical}\`.`;
else if (home && before.coverage && before.coverage !== home.coverage) change = `حالة الرئيسية اتغيرت: «${home.coverage}».`;
else if (!before.canonical) change = 'أول فحص من GitHub.';

const yn = ok => (ok ? 'سليم ✅' : 'فيه مشكلة ❌');
const entry = [
  `### ${today}`,
  `- **الحالة:** ${verdict}`,
  home ? `- الرئيسية الجديدة: ${home.verdict === 'PASS' ? 'متأرشفة' : 'مش متأرشفة'} («${home.coverage}»). العنوان الأصلي حسب جوجل: \`${home.canonical || 'مفيش'}\`. آخر زيارة من جوجل: ${home.lastCrawl || '؟'}.` : `- Search Console: ${apiError || 'ما اتسألش (تجربة)'}`,
  about ? `- صفحة «عن الأسرة»: «${about.coverage}»، الأصل: \`${about.canonical || 'مفيش'}\`.` : null,
  `- الموقع: الرئيسية ${yn(checks.home)}، التحويل من القديم ${yn(checks.redirect)}، «صوتك يهمنا» ${yn(checks.voice)}، robots ${yn(checks.robots)}.`,
  `- الجديد: ${change}`
].filter(Boolean).join('\n');

const zatona = [
  '<!-- zatona:start -->',
  `- **الحالة:** ${verdict}`,
  `- **آخر فحص:** ${today} (أوتوماتيك من GitHub)`,
  `- **المطلوب منك:** ${need}`,
  `<!-- state: ${JSON.stringify(state)} -->`,
  '<!-- zatona:end -->'
].join('\n');

const out = text
  .replace(/<!-- zatona:start -->[\s\S]*?<!-- zatona:end -->/, zatona)
  .replace('<!-- log:start -->', `<!-- log:start -->\n\n${entry}`);

const summary = [
  `@MenaZak أخبار جوجل والموقع — ${today}`,
  '',
  `**الحالة:** ${verdict}`,
  `**الجديد:** ${change}`,
  `**المطلوب منك:** ${need}`,
  '',
  entry.split('\n').slice(2, -1).join('\n'),
  '',
  'الملف الكامل: https://github.com/StAthanasiosYouth/StAthanasiosYouth.github.io/blob/main/docs/GOOGLE-WATCH.md'
].join('\n');

if (DRY) { console.log(summary); process.exit(0); }
writeFileSync(FILE, out);
writeFileSync(process.env.SUMMARY_FILE || 'google-watch-summary.md', summary);
console.log(summary);
