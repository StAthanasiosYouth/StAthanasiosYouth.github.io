// the «خبزنا اليومي» slide on the live home page (injected in the browser only, nothing saved), each cover, phone + desktop
// node docs/daily-bread/home-slide/shots.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(HERE, '../../../tools/package.json'));
const p = require('puppeteer-core');
const b = await p.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
for (const [vw, vh, tag] of [[390, 844, 'm'], [1280, 860, 'd']]) {
  for (const v of (process.argv.slice(2).length ? process.argv.slice(2) : ['a', 'b', 'c'])) {
    const pg = await b.newPage();
    await pg.setViewport({ width: vw, height: vh, isMobile: vw < 700, hasTouch: vw < 700 });
    await pg.evaluateOnNewDocument(() => { try { sessionStorage.setItem('athanasios:intro', '1'); } catch {} });
    await pg.goto('https://stathanasiosyouthsafaga.social/', { waitUntil: 'networkidle2' });
    await pg.waitForSelector('.s2-sugg__track .featured', { timeout: 20000 });
    await new Promise(r => setTimeout(r, 2500));
    const img = 'data:image/webp;base64,' + readFileSync(join(HERE, 'covers', `cover-${v}-1280.webp`)).toString('base64');
    await pg.evaluate((img, v2) => {
      const track = document.querySelector('.s2-sugg__track');
      const model = track.querySelector('.featured.has-banner') || track.firstElementChild;
      const s = model.cloneNode(true);
      s.classList.add('has-banner'); s.classList.remove('p7-slide');
      const t = s.querySelector('.s2-slide__tag'); if (t) t.lastChild.textContent = 'خبزنا اليومي';
      s.querySelectorAll('picture source').forEach(x => x.remove());
      s.querySelectorAll('.section-banner img').forEach(i => { i.src = img; ['srcset', 'sizes'].forEach(a => i.removeAttribute(a)); });
      s.querySelector('.featured__title a').textContent = 'خبزنا اليومي';
      let tx = s.querySelector('.featured__text'); if (!tx) { tx = document.createElement('p'); tx.className = 'featured__text'; s.querySelector('.featured__title').after(tx); }
      tx.textContent = v2 ? 'كلمة تحيينا... وكنيسة تجمعنا' : 'كلمة من الإنجيل تقوّيك كل يوم، ومناسبات كنيستنا في يومها';
      const cta = s.querySelector('.featured__cta'); if (cta && cta.firstChild) cta.firstChild.textContent = 'ادخل خبزنا اليومي';
      track.prepend(s);
      [...track.children].forEach((x, i) => x.classList.toggle('is-cur', i === 0));
      track.scrollTo({ left: 0, behavior: 'instant' }); track.style.transform = 'none';
      window.scrollTo(0, 0);
      document.querySelectorAll('.s2-sugg__dots button').forEach((d, i) => d.className = i ? '' : 'on');
    }, img, v.length > 1);
    await new Promise(r => setTimeout(r, 800));
    await pg.screenshot({ path: join(HERE, `shot-${v}-${tag}.png`) });
    await pg.close();
  }
}
await b.close(); console.log('ok');
