// P7 step A: «حول كنيستنا» on the site's home. The real home is served locally and the proposed parts are added in the
// browser only, nothing is built:
//   · the first slide of the top carousel, with the WHOLE cover (16:9), not a band of it (owner 2026-12-02)
//   · «كنيستنا» first among the quick links
//   · its own section on the home, under «خدماتنا» here (the admin can move it), made to draw people in (owner)
// Usage: node docs/daily-bread/saints/p7/tools/home-mock.mjs [port=4341]
//   → p7/shots/50-home-{d,m}.webp (the top), 51-home-church-{d,m}.webp (the section)
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const puppeteer = createRequire('D:/private_projects/athanasios-links/tools/package.json')('puppeteer-core');
const PORT = process.argv[2] || '4341';
const P7 = '/docs/daily-bread/saints/p7/';



const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
for (const [k, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
  const p = await b.newPage(); await p.setBypassCSP(true); await p.setViewport(vp);   // the site's CSP refuses the mock's own style
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' });
  await p.waitForSelector('.s2-sugg__track', { timeout: 15000 });
  await p.evaluate(P7 => import(P7 + 'home-inject.js').then(m => m.inject(document)), P7);   // the same parts as home.html
  await new Promise(r => setTimeout(r, 1200));
  if (process.env.P7DBG) console.log(await p.evaluate(() => { const g = document.querySelector('.p7c__grid'), a = document.querySelector('.p7c__art'); return { sec: document.getElementById('p7c').getBoundingClientRect().width, gd: getComputedStyle(g).display, cols: getComputedStyle(g).gridTemplateColumns, art: a.getBoundingClientRect().toJSON(), artPos: getComputedStyle(a).position, img: getComputedStyle(a.querySelector('img')).position }; }));
  // the top: the carousel on our slide
  await p.evaluate(() => { const t = document.querySelector('.s2-sugg__track'); t.scrollLeft = 0; window.scrollTo(0, 0);
    document.querySelectorAll('.s2-sugg__dots button').forEach((d, i) => d.classList.toggle('on', i === 0)); });
  await new Promise(r => setTimeout(r, 500));
  await p.screenshot({ path: join(HERE, '..', 'shots', `50-home-${k}.webp`), type: 'webp', quality: 82 });
  // the section, with «خدماتنا» above it
  await p.evaluate(() => { const s = document.getElementById('p7c'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - (innerWidth < 760 ? 90 : 150)); });
  await new Promise(r => setTimeout(r, 900));
  await p.screenshot({ path: join(HERE, '..', 'shots', `51-home-church-${k}.webp`), type: 'webp', quality: 82 });
  await p.close();
}
await b.close(); console.log('ok');
