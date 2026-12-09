// Stage 03 — the director: a tutorial's scene script runs here, on the REAL admin and the REAL site (world.mjs),
// and becomes a take: real pictures of each state + the beats the film page (film/film.js) animates.
//
// A script (tools/tutorials/scenes/<id>.mjs) exports  async function scene(s) { … }  and uses:
//   s.d / s.m                       the computer / the phone take (when a step differs)
//   s.title(title, sub, kick)       the opening card
//   s.area(key, sub)                goes to a screen the way a servant does (side menu / bottom bar / «المزيد», then the tab)
//   s.say(text, opts)               a caption («…» gold; opts.tone 'warn' | 'ok' | 'site')
//   s.point(target, text, opts)     the camera and the pointer go to it, the rest dims, the caption explains
//   s.click(target, opts)           pointer to it, press, the real click, the new picture (a window slides in by itself)
//   s.type(target, text, opts)      the field fills (real typing in the page)
//   s.pick(target, value, opts)     a <select>: the real choice
//   s.upload(target, file)          a demo picture into a file input
//   s.run(js) / s.snapNow()         anything else in the panel, then a new picture
//   s.site(path, opts) / s.admin()  to the public site (slot b) and back; opts.split shows both side by side
//   s.card(…) / s.flow(…) / s.end() full-stage cards
// A target: 'css', 'css::text' (the visible element with that text / aria-label), or { sel, text, nth, within }.
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { sleep, STILL_CSS, VIEWPORTS } from './world.mjs';

const FIND = `(spec) => {
  const vis = n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).display !== 'none';
  const norm = s => (s || '').replace(/\\s+/g, ' ').trim();
  const within = spec.within ? [...document.querySelectorAll(spec.within)].filter(vis).pop() : null;
  const root = within || (document.querySelector('dialog[open]:not(.gdoc)') && !spec.page ? [...document.querySelectorAll('dialog[open]')].pop() : document);
  let all = [...root.querySelectorAll(spec.sel)].filter(vis);
  if (spec.text != null) {
    const t = norm(spec.text);
    const exact = all.filter(n => norm(n.textContent) === t || (n.getAttribute('aria-label') || '') === t || (n.getAttribute('placeholder') || '') === t || (n.value || '') === t);
    const ends = all.filter(n => norm(n.textContent).endsWith(' ' + t) || norm(n.textContent).startsWith(t + ' '));
    const has = all.filter(n => norm(n.textContent).includes(t) || (n.getAttribute('aria-label') || '').includes(t));
    all = exact.length ? exact : ends.length ? ends : has.sort((a, b) => a.textContent.length - b.textContent.length);
  }
  const n0 = all[spec.nth || 0];
  if (!n0) return null;
  const n1 = spec.up ? (n0.closest(spec.up) || n0) : n0;
  const n = spec.find ? n1.querySelector(spec.find) : n1;
  if (!n) return null;
  window.__tut = n;
  return true;
}`;

function parse(target) {
  if (typeof target === 'object') return target;
  const [sel, text] = String(target).split('::');
  return { sel, text: text == null ? undefined : text };
}

export class Director {
  constructor(studio, dev, dir) {
    this.studio = studio; this.dev = dev; this.dir = dir;
    this.d = dev === 'd'; this.m = dev === 'm';
    this.beats = []; this.shots = {}; this.n = 0;
    this.slot = 'a';
    this.page = null; this.sitePageRef = null;
    this.last = { a: null, b: null };
    this.sheet = { a: null, b: null };
    this.ptr = { a: false, b: false };
    this.warnings = [];
  }

  async init() {
    if (existsSync(this.dir)) rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.page = await this.studio.adminPage(this.dev);
    // the demo world starts published (quietly, before filming): the review then lists only this film's change
    if (!this.studio._published) {
      await this.page.evaluate(async () => {
        const r = await A.call('apiReview');
        await A.call('apiPublish', r.revision);
      }).catch(e => console.error('[tut] pre-publish failed:', e.message));
      this.studio._published = true;
      this.page = await this.studio.adminPage(this.dev);
    }
    await this.page.evaluate(() => window.scrollTo(0, 0));
    // the film opens on the panel as the servant sees it
    await this.show('cut', { d: 0, settle: 0 });
  }

  get current() { return this.slot === 'a' ? this.page : this.sitePageRef; }

  /* ---------- pictures ---------- */
  async snap(page = this.current) {
    const id = 's' + String(++this.n).padStart(3, '0');
    await page.screenshot({ path: join(this.dir, id + '.png'), type: 'png' });
    this.shots[id] = id + '.png';
    return id;
  }
  async sheetRect(page = this.current) {
    return page.evaluate(() => {
      const d = [...document.querySelectorAll('dialog[open]')].filter(n => n.getClientRects().length).pop();
      if (!d) return null;
      const r = d.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
  }
  /* a new picture of the current page, shown with the right movement */
  async show(trans, opts = {}) {
    const page = this.current;
    const before = this.sheet[this.slot];
    const after = await this.sheetRect(page);
    const id = await this.snap(page);
    let t = trans;
    let rect = null;
    if (!t) {
      if (after && !before) { t = 'sheet'; rect = after; }
      else if (!after && before) { t = 'unsheet'; rect = before; }
      else if (after && before && (Math.abs(after.h - before.h) > 40 || Math.abs(after.y - before.y) > 30)) { t = 'fade'; }
      else t = 'fade';
    }
    else if (t === 'sheet') rect = after;
    else if (t === 'unsheet') rect = before;
    this.sheet[this.slot] = after;
    this.beats.push({ t: 'show', slot: this.slot, shot: id, trans: t, rect, ...opts });
    this.last[this.slot] = id;
    return id;
  }

  /* ---------- finding things ---------- */
  async handle(target, { page = this.current, timeout = 6000 } = {}) {
    const spec = parse(target);
    const t0 = Date.now();
    while (true) {
      const ok = await page.evaluate(`(${FIND})(${JSON.stringify(spec)})`);
      if (ok) return page.evaluateHandle(() => window.__tut);
      if (Date.now() - t0 > timeout) throw new Error(`[${this.dev}] not found: ${JSON.stringify(spec)}`);
      await sleep(250);
    }
  }
  /* the element in view (a smooth scroll of real pictures when it is not), its box */
  async reveal(target, opts = {}) {
    const page = this.current;
    const h = await this.handle(target);
    const plan = await page.evaluate((n, margin) => {
      const r = n.getBoundingClientRect();
      const vh = innerHeight;
      // what covers the page: the top bar; on the phone the bottom bar too
      let top = margin.top, bottom = vh - margin.bottom;
      // inside an editor: its own sticky head and foot cover the edges too
      const dlg = n.closest('dialog');
      if (dlg) {
        const head = dlg.querySelector('.sheet__head, header');
        const foot = dlg.querySelector('.sheet__foot');
        if (head && !head.contains(n)) top = Math.max(top, head.getBoundingClientRect().bottom + 8);
        if (foot && !foot.contains(n)) bottom = Math.min(bottom, foot.getBoundingClientRect().top - 8);
      }
      if (r.top >= top && r.bottom <= bottom) return null;
      let sc = n.parentElement;
      while (sc && sc !== document.body) {
        const cs = getComputedStyle(sc);
        if (/(auto|scroll)/.test(cs.overflowY) && sc.scrollHeight > sc.clientHeight + 2) break;
        sc = sc.parentElement;
      }
      if (!sc || sc === document.body) sc = document.scrollingElement;
      const box = sc === document.scrollingElement ? { top: 0, h: vh } : (() => { const b = sc.getBoundingClientRect(); return { top: b.top, h: b.height }; })();
      const want = sc.scrollTop + (r.top + r.height / 2) - (Math.max(box.top, top) + (Math.min(box.top + box.h, bottom) - Math.max(box.top, top)) / 2);
      const max = sc.scrollHeight - sc.clientHeight;
      window.__sc = sc;
      return { from: sc.scrollTop, to: Math.max(0, Math.min(max, want)) };
    }, h, { top: this.d ? 84 : 76, bottom: this.m ? 104 : 16 });
    if (plan && Math.abs(plan.to - plan.from) > 4) {
      const steps = Math.max(4, Math.min(12, Math.round(Math.abs(plan.to - plan.from) / (this.d ? 70 : 60))));
      const shots = [];
      for (let i = 1; i <= steps; i++) {
        const p = i / steps, e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        await page.evaluate(y => { window.__sc.scrollTop = y; }, plan.from + (plan.to - plan.from) * e);
        await sleep(60);
        shots.push(await this.snap(page));
      }
      this.beats.push({ t: 'scroll', slot: this.slot, shots, d: Math.min(1.3, 0.45 + steps * 0.07) });
      this.last[this.slot] = shots[shots.length - 1];
      this.sheet[this.slot] = await this.sheetRect(page);
      if (this.m && this.ptr[this.slot]) this.ptr[this.slot] = false;
    }
    const box = await page.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, h);
    return { h, box: opts.box ? opts.box(box) : box };
  }

  /* ---------- beats ---------- */
  title(title, sub = '', kick = '') { this.beats.push({ t: 'title', title, sub, kick }); }
  say(text, opts = {}) { this.beats.push({ t: 'say', text, slot: this.slot, ...opts }); }
  clear() { this.beats.push({ t: 'clear' }); }
  wait(s = 0.6) { this.beats.push({ t: 'wait', s }); }
  card(o) { this.beats.push({ t: 'card', kind: 'text', ...o }); }
  flow(o) { this.beats.push({ t: 'card', kind: 'flow', ...o }); }
  end(title, sub = '') { this.beats.push({ t: 'end', title, sub }); }
  unfocus() { this.beats.push({ t: 'unfocus' }); }
  spot(box, opts = {}) { this.beats.push({ t: 'spot', slot: this.slot, box, ...opts }); }

  async focus(target, opts = {}) {
    const { box } = await this.reveal(target, opts);
    this.beats.push({ t: 'focus', slot: this.slot, box, zoom: opts.zoom, spot: opts.spot, pad: opts.pad, d: opts.d });
    return box;
  }

  /* the camera, the light and the pointer on a thing, with words */
  async point(target, text, opts = {}) {
    const { box } = await this.reveal(target, opts);
    if (opts.cam !== false) this.beats.push({ t: 'focus', slot: this.slot, box, zoom: opts.zoom, spot: opts.spot, pad: opts.pad, par: true, cam: opts.cam });
    if (opts.pointer !== false && (this.d || opts.finger)) { this.beats.push({ t: 'move', slot: this.slot, box, par: !!text }); this.ptr[this.slot] = true; }
    if (text) this.beats.push({ t: 'say', text, slot: this.slot, tone: opts.tone, kick: opts.kick, hold: opts.hold, place: opts.place });
    else this.beats.push({ t: 'wait', s: opts.hold || 0.9 });
    return box;
  }

  /* the real click, shown */
  async click(target, opts = {}) {
    const { h, box } = await this.reveal(target, opts);
    if (opts.say) { this.beats.push({ t: 'say', text: opts.say, slot: this.slot, tone: opts.tone, hold: 0, place: opts.place }); }
    if (opts.focus) this.beats.push({ t: 'focus', slot: this.slot, box, zoom: opts.zoom, par: true, spot: opts.spot });
    this.beats.push({ t: 'move', slot: this.slot, box, ax: opts.ax, ay: opts.ay });
    this.beats.push({ t: 'click', slot: this.slot, box });
    this.ptr[this.slot] = this.d;
    if (opts.real !== false) {
      if (opts.mouse) { await this.current.mouse.click(box.x + box.w / 2, box.y + box.h / 2); }
      else await this.current.evaluate(n => { n.focus && n.focus({ preventScroll: true }); n.click(); }, h);
    }
    await sleep(opts.wait || 1100);
    if (opts.after) await opts.after(this.current);
    if (opts.unfocus !== false && opts.focus) this.beats.push({ t: 'unfocus', par: true, d: 0.7 });
    if (opts.snap !== false) await this.show(opts.trans, opts.showOpts);
    if (opts.hold) this.wait(opts.hold);
    return box;
  }

  /* typing in a field: the real text, then the field fills in the film */
  async type(target, text, opts = {}) {
    const { h, box } = await this.reveal(target, opts);
    if (!opts.noClick) {
      this.beats.push({ t: 'move', slot: this.slot, box, ax: 0.8 });
      this.beats.push({ t: 'click', slot: this.slot, box, lift: true });
    }
    await this.current.evaluate((n, v, clear) => {
      n.focus({ preventScroll: true });
      if (clear !== false) { n.value = ''; n.dispatchEvent(new Event('input', { bubbles: true })); }
    }, h, opts.clear);
    await this.current.keyboard.type(text, { delay: 0 });
    await this.current.evaluate(n => { n.dispatchEvent(new Event('change', { bubbles: true })); }, h);
    await sleep(opts.wait || 350);
    // the field's own box after typing (a textarea may grow)
    const after = await this.current.evaluate(n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, h);
    await this.current.evaluate(n => n.blur && n.blur(), h).catch(() => {});
    const id = await this.snap();
    this.beats.push({ t: 'type', slot: this.slot, box: after, shot: id, text });
    this.last[this.slot] = id;
    return after;
  }

  /* a <select>, a date: the real value set, the change shown */
  async pick(target, value, opts = {}) {
    const { h, box } = await this.reveal(target, opts);
    this.beats.push({ t: 'move', slot: this.slot, box });
    this.beats.push({ t: 'click', slot: this.slot, box });
    await this.current.evaluate((n, v) => {
      if (n.tagName === 'SELECT') {
        const o = [...n.options].find(o => o.value === v || o.textContent.trim() === v);
        if (o) n.value = o.value;
      }
      else {
        const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n), 'value').set;
        set.call(n, v);
      }
      n.dispatchEvent(new Event('input', { bubbles: true }));
      n.dispatchEvent(new Event('change', { bubbles: true }));
    }, h, value);
    await sleep(opts.wait || 600);
    await this.show(opts.trans || 'fade', { d: 0.3 });
    return box;
  }

  async upload(target, file, opts = {}) {
    const h = await this.handle(target);
    await h.uploadFile(file);
    await sleep(opts.wait || 2200);
    await this.show(opts.trans || 'fade');
  }

  async run(js, opts = {}) {
    await this.current.evaluate(`(async () => { ${js} })()`);
    await sleep(opts.wait || 1000);
    if (opts.snap !== false) await this.show(opts.trans);
  }

  /* to a screen of the panel, the way a servant gets there */
  async area(key, sub, opts = {}) {
    const page = this.page;
    const info = await page.evaluate((k) => {
      const a = A.AREAS.find(x => x.key === k);
      if (!a) return null;
      const subs = (a.subs || []).map(s => ({ key: s.key, label: s.label }));
      return { label: a.label, short: a.short || a.label, subs };
    }, key);
    if (!info) throw new Error('no area ' + key);
    const subLabel = sub ? (info.subs.find(s => s.key === sub) || {}).label : null;
    const already = await page.evaluate((k, s) => A.area === k && (!s || A.sub[k] === s), key, sub || null);
    if (already && !opts.force) return;
    if (opts.instant) {
      await page.evaluate((k, s) => A.go(k, s || undefined), key, sub || null);
      await sleep(1300);
      await this.show(opts.trans || 'cut');
      return;
    }
    if (key === 'settings') {
      if (this.d) await this.click('button.navlink::الإعدادات', { wait: 1300, ...opts.clickOpts });
      else { await this.click('button.dockbtn--more', { wait: 900 }); await this.click('button::الإعدادات', { wait: 1300 }); }
    }
    else if (this.d) {
      const onArea = await page.evaluate(k => A.area === k, key);
      if (!onArea) await this.click(`button.navlink::${info.label}`, { wait: 1300 });
    }
    else {
      const onArea = await page.evaluate(k => A.area === k, key);
      if (!onArea) {
        const inDock = await page.evaluate(t => [...document.querySelectorAll('button.dockbtn')].some(b => b.textContent.trim() === t), info.short);
        if (inDock) await this.click(`button.dockbtn::${info.short}`, { wait: 1300 });
        else {
          await this.click('button.dockbtn--more', { wait: 900 });
          await this.click({ sel: 'button, a', text: info.label, within: 'dialog[open]' }, { wait: 1300 });
        }
      }
    }
    if (subLabel) {
      const onSub = await page.evaluate((k, s) => A.sub[k] === s, key, sub);
      if (!onSub) await this.click(`button.tab::${subLabel}`, { wait: 1200 });
    }
  }

  /* «راجع وانشر» the way a servant does it: the button, the review, the publish, «ظهر على الموقع» */
  async publish(opts = {}) {
    this.unfocus();
    if (opts.warn !== false) this.say(opts.warn || 'الحفظ لوحده مش معناه إن التعديل ظهر على الموقع. لسه محتاج *نشر*.', { tone: 'warn' });
    await this.point('#publish-open', this.d ? 'دوس «راجع وانشر».' : 'دوس زرار النشر الدهبي اللي فوق.', { page: true });
    await this.click('#publish-open', { wait: 2600 });
    this.say(opts.review || 'هنا بتشوف كل اللي اتغيّر قبل ما يوصل للموقع.');
    await this.point('dialog[open] .sheet__foot .btn--primary', 'لو كله تمام، دوس «انشر».');
    await this.click('dialog[open] .sheet__foot .btn--primary', { wait: 3200 });
    this.say(opts.done || 'اتنشر ✓ التعديل ظهر على الموقع دلوقتي.', { tone: 'ok' });
  }

  /* ---------- the public site ---------- */
  async site(path = '/', opts = {}) {
    if (!this.sitePageRef) this.sitePageRef = await this.studio.sitePage(this.dev, path, { setup: opts.setup });
    else if (opts.reload !== false) {
      await this.sitePageRef.goto(this.studio.SITE + path, { waitUntil: 'networkidle0' }).catch(() => {});
      await sleep(1600);
    }
    if (opts.prepare) await opts.prepare(this.sitePageRef);
    if (opts.scrollTo) {
      await this.sitePageRef.evaluate(sel => { const n = document.querySelector(sel); if (n) n.scrollIntoView({ block: 'center' }); }, opts.scrollTo);
      await sleep(500);
    }
    await this.sitePageRef.addStyleTag({ content: STILL_CSS + ' .spot-root, dialog.spot { display: none !important; }' }).catch(() => {});
    this.slot = 'b';
    this.sheet.b = await this.sheetRect(this.sitePageRef);
    const id = await this.snap(this.sitePageRef);
    this.beats.push({ t: 'show', slot: 'b', shot: id, trans: 'cut', d: 0, settle: 0 });
    this.beats.push({ t: 'layout', to: opts.split ? 'split' : 'b' });
    this.last.b = id;
    this.ptr.b = false;
  }
  async admin(opts = {}) {
    this.slot = 'a';
    this.beats.push({ t: 'layout', to: opts.split ? 'split' : 'a' });
    this.ptr.a = false;
  }
  layout(to) { this.beats.push({ t: 'layout', to }); }

  /* ---------- finish ---------- */
  take(meta) {
    const vp = VIEWPORTS[this.dev];
    return {
      id: meta.id, dev: this.dev, W: this.d ? 1920 : 1080, H: this.d ? 1080 : 1920, fps: 30,
      vw: vp.width, vh: vp.height, shots: this.shots, beats: this.beats, labels: meta.labels || null, noLabels: !!meta.noLabels
    };
  }
  save(meta) {
    const t = this.take(meta);
    writeFileSync(join(this.dir, 'take.json'), JSON.stringify(t, null, 1));
    return t;
  }
}
