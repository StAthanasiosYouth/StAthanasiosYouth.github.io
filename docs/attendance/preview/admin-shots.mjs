// «الحضور» inside the REAL admin panel (its own rail, bars, tabs and CSS), with made-up people.
// Only the page's middle is the proposal; the rest is the panel as it is today.
// Usage: NODE_PATH=<folder>/node_modules node docs/attendance/preview/admin-shots.mjs
import { fileURLToPath } from 'node:url';
import { openStudio, sleep } from '../../../tools/tutorials/world.mjs';

const OUT = fileURLToPath(new URL('../shots/', import.meta.url));
const CSS = `
.att { display: grid; gap: 18px; min-width: 0; }
.att-hero { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 24px; padding: 24px; border: 1px solid transparent; border-radius: 24px; overflow: hidden;
  background: radial-gradient(60% 130% at 100% 0%, rgb(var(--acc-rgb) / .3), transparent 65%) padding-box, radial-gradient(60% 120% at 0% 100%, rgb(38 116 190 / .5), transparent 70%) padding-box, linear-gradient(120deg, #0f3a6b, #071a35 65%) padding-box, linear-gradient(130deg, rgb(var(--acc-hi-rgb) / .8), rgb(var(--acc-hi-rgb) / .12) 45%, rgb(var(--acc-hi-rgb) / .5)) border-box; }
.att-ring { position: relative; display: grid; place-items: center; width: 124px; height: 124px; border-radius: 50%; background: conic-gradient(from 200deg, var(--acc-hi), var(--acc-deep), var(--acc-hi)); }
.att-ring::before { content: ""; position: absolute; inset: 10px; border-radius: 50%; background: #0a2445; }
.att-ring span { position: relative; text-align: center; font-size: 12px; color: var(--text-2); }
.att-ring b { display: block; font-size: 36px; font-weight: 800; line-height: 1.1; color: transparent; background: var(--grad); -webkit-background-clip: text; background-clip: text; }
.att-hero h2 { margin: 0; font-size: 24px; font-weight: 800; }
.att-hero p { margin: 4px 0 0; color: var(--text-2); }
.att-facts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.att-facts span { padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 700; background: rgb(255 255 255 / .08); }
.att-hero__acts { display: grid; gap: 10px; }
.att-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
.att-p { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px 14px; padding: 16px; border: 1px solid var(--p-line-2); border-radius: 20px; background: linear-gradient(165deg, rgb(20 62 112 / .6), rgb(7 26 51 / .75)); }
.att-p__face { display: grid; place-items: center; width: 58px; height: 58px; border-radius: 50%; font-size: 22px; font-weight: 800; color: var(--acc-ink); background: var(--grad); box-shadow: 0 0 0 3px var(--bg), 0 0 0 4px var(--p-acc-line); }
.att-p__name { display: block; font-size: 16px; font-weight: 800; line-height: 1.5; }
.att-p__at { color: var(--text-3); font-size: 13px; }
.att-p__foot { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid var(--p-line-2); }
.att-by { flex: 1; min-width: 0; font-size: 13px; color: var(--text-2); line-height: 1.6; }
.att-by b { display: block; color: var(--text); }
.att-step { display: flex; align-items: center; flex: none; border: 1px solid var(--p-acc-line); border-radius: 14px; overflow: hidden; background: rgb(2 12 24 / .4); }
.att-step button { width: 44px; height: 44px; border: 0; font: 700 20px/1 inherit; color: var(--acc-hi); background: none; }
.att-step output { min-width: 38px; text-align: center; font-weight: 800; }
.att-late { display: inline-block; margin-inline-start: 6px; }
.att-give { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--p-line-2); }
.att-give .btn { flex: none; }
@media (max-width: 759px) {
  .att-hero { grid-template-columns: auto minmax(0, 1fr); gap: 16px; padding: 18px; }
  .att-ring { width: 96px; height: 96px; } .att-ring b { font-size: 28px; }
  .att-hero h2 { font-size: 19px; } .att-hero__acts { grid-column: 1 / -1; grid-template-columns: 1fr 1fr; }
  .att-list { grid-template-columns: minmax(0, 1fr); } .att-give .btn { flex: 1 1 100%; }
}`;

/* runs in the panel */
function draw() {
  const people = [['كيرلس سامي عادل', '٧:١٢ م', 'مينا عادل', 10], ['مارينا عادل فؤاد', '٧:١٥ م', 'مينا عادل', 10], ['يوسف هاني رزق', '٧:٢٠ م', 'مريم سمير', 20, 'late'], ['بيشوي نادر كمال', '٧:٣١ م', 'مريم سمير', 10, 'name'], ['مريم أشرف وديع', '٧:٣٤ م', 'مينا عادل', 10], ['أبانوب عماد لطفي', '٧:٤٠ م', 'مريم سمير', 10, 'late']];
  const extra = { late: '<span class="chip chip--info att-late">اتسجل من غير نت</span>', name: '<span class="chip chip--gold att-late">بالاسم</span>' };
  const tabs = document.querySelector('#subtabs');
  const first = tabs && tabs.querySelector('.tab');
  if (first) {
    tabs.querySelectorAll('[aria-current]').forEach(t => t.removeAttribute('aria-current'));
    const mine = first.cloneNode(true);
    mine.setAttribute('aria-current', 'page');
    const label = [...mine.querySelectorAll('*')].reverse().find(x => !x.children.length && x.textContent.trim() && !x.closest('svg')) || mine;
    label.textContent = 'الحضور';
    first.after(mine);
    mine.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  const kpis = document.querySelector('.y8-kpis');
  const host = kpis.parentElement;
  const box = document.createElement('div');
  box.className = 'att';
  box.innerHTML = `<section class="att-hero"><div class="att-ring"><span><b>٦</b>حضروا</span></div>
    <div><h2>اجتماع الأحد ٢٧ ديسمبر</h2><p>أول واحد ٧:١٢ م، وآخر واحد ٧:٤٠ م</p><div class="att-facts"><span>مينا عادل سجّل ٣</span><span>مريم سمير سجّلت ٣</span></div></div>
    <div class="att-hero__acts"><button class="btn">يوم تاني</button><button class="btn">سجّل حد بالاسم</button></div></section>
    <section class="card p8-card"><div class="p8-card__head"><div class="p8-card__titles"><h2 class="card__title">اللي حضروا</h2><p class="card__hint">تحت كل اسم: مين الخادم اللي سجّله. النقط مش بتتضاف غير لما تدوس الزرار تحت.</p></div><div class="p8-card__acts"><button class="btn btn--ghost">نفس النقط للكل</button></div></div>
    <div class="att-list">${people.map(p => `<article class="att-p"><span class="att-p__face">${p[0][0]}</span><div><bdi class="att-p__name">${p[0]}</bdi><span class="att-p__at">${p[1]}</span>${extra[p[4]] || ''}</div><div class="att-p__foot"><span class="att-by">سجّله الخادم<b>${p[2]}</b></span><span class="att-step"><button aria-label="زوّد">+</button><output>${String(p[3]).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])}</output><button aria-label="قلّل">−</button></span></div></article>`).join('')}</div>
    <div class="att-give"><span>إجمالي النقط: <b>٧٠</b></span><button class="btn btn--primary">ضيف النقط لـ ٦</button></div></section>`;
  host.replaceChildren(box);
  const title = [...document.querySelectorAll('h1')].find(x => x.getClientRects().length && x.textContent.includes('حسابات الشباب'));
  if (title) { const w = document.createTreeWalker(title, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.includes('حسابات الشباب')) w.currentNode.data = 'الحضور'; } else console.warn('title not found');
  scrollTo(0, 0);
  return document.documentElement.scrollWidth - innerWidth;
}

const studio = await openStudio({ port: 4637 });
try {
  for (const [dev, name] of [['d', '8-admin-desktop'], ['m', '8-admin']]) {
    const page = await studio.adminPage(dev);
    await page.evaluate(() => A.go('comps', 'youth'));
    await page.waitForSelector('.y8-kpis', { timeout: 10000 });
    await sleep(1200);
    await page.addStyleTag({ content: CSS });
    const over = await page.evaluate(draw);
    if (over > 0) console.log(name, 'overflows by', over);
    await sleep(400);
    await page.screenshot({ path: OUT + name + '.png' });
    if (dev === 'm') { await page.evaluate(() => document.querySelector('.att-list').scrollIntoView()); await sleep(300); await page.screenshot({ path: OUT + '8-admin-list.png' }); }
  }
  if (studio.errors.length) console.log(studio.errors.slice(0, 3));
} finally {
  await studio.close();
}
