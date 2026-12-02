// P7 step A: where «حول كنيستنا» sits on the site's home — the real home (served locally) with the proposed parts added
// in the browser only: a first slide in the top carousel (the cover's band) and a «كنيستنا» quick link.
// Usage: node docs/daily-bread/saints/p7/tools/home-mock.mjs [port=4341]   → p7/shots/50-home-d.webp, 50-home-m.webp
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');
const PORT = process.argv[2] || '4341';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const p = await b.newPage(); await p.setViewport(vp);
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' });
  await p.waitForSelector('.s2-sugg__track', { timeout: 15000 });
  await p.evaluate(() => {
    const track = document.querySelector('.s2-sugg__track');
    const model = track.querySelector('.featured.has-banner') || track.firstElementChild;
    const s = model.cloneNode(true);
    s.classList.add('has-banner', 'p7-church');
    const tag = s.querySelector('.s2-slide__tag'); if (tag) tag.lastChild.textContent = 'كنيستنا';
    const art = s.querySelector('img'); if (art) { art.src = '/docs/daily-bread/saints/p7/local/cover-church-banner.webp'; art.srcset = ''; art.removeAttribute('sizes'); art.style.objectFit = 'cover'; art.style.objectPosition = '50% 0%'; }
    const a = s.querySelector('.featured__title a'); a.textContent = 'تاريخ وحكاية كنيستنا'; a.removeAttribute('href');
    let t = s.querySelector('.featured__text'); if (!t) { t = document.createElement('p'); t.className = 'featured__text'; s.querySelector('.featured__title').after(t); }
    t.textContent = 'من الكنيسة الخشبية الأولى إلى اليوم… شفعاؤنا، وآباؤنا، وفيلم «حكاية أب»';
    const cta = s.querySelector('.featured__cta'); if (cta) cta.firstChild.textContent = 'ادخل الصفحة';
    const CH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4M5 21V11l7-5 7 5v10M9 21v-5a3 3 0 0 1 6 0v5M3 21h18"/></svg>';
    const artIc = s.querySelector('.featured__art svg'); if (artIc) artIc.outerHTML = CH;
    const tagIc = s.querySelector('.s2-slide__tag svg'); if (tagIc) tagIc.outerHTML = CH;
    track.prepend(s);
    [...track.children].forEach((c, i) => c.classList.toggle('is-on', i === 0));
    track.scrollTo?.({ left: 0 }); track.style.transform = ''; 
    const dots = document.querySelector('.s2-sugg__dots'); if (dots) { const d0 = dots.firstElementChild.cloneNode(true); dots.querySelectorAll('button').forEach(x => x.classList.remove('on')); d0.classList.add('on'); dots.prepend(d0); dots.hidden = false; }
    const chips = document.querySelector('.s2-chips');
    if (chips) { const c = chips.firstElementChild.cloneNode(true); c.lastChild.textContent = 'كنيستنا'; const ic = c.querySelector('svg'); if (ic) ic.outerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4M5 21V11l7-5 7 5v10M9 21v-5a3 3 0 0 1 6 0v5M3 21h18"/></svg>'; chips.prepend(c); }
  });
  await new Promise(r => setTimeout(r, 800));
  await p.evaluate(() => { const t = document.querySelector('.s2-sugg__track'); t.scrollLeft = 0; t.scrollTo?.(0, 0); document.querySelectorAll('.s2-sugg__dots button').forEach((d, i) => d.classList.toggle('on', i === 0)); });
  await new Promise(r => setTimeout(r, 600));
  await p.screenshot({ path: join(HERE, '..', 'shots', `50-home-${k}.webp`), type: 'webp', quality: 82 });
  await p.close();
}
await b.close(); console.log('ok');
