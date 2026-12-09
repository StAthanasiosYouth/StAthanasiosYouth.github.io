/*
 * Stage 03 — the tutorial film's stage (tools/tutorials/render.mjs drives it).
 *
 *   load(take)      → { duration, sounds }   compiles the take's beats into a timeline
 *   renderAt(t)     → Promise                 draws the frame at t seconds (every frame is a pure function of t)
 *
 * A take (tools/tutorials/director.mjs writes it): { dev: 'd' | 'm', W, H, vw, vh, shots: { id: url }, beats: [...] }.
 * Boxes are in the captured page's CSS pixels ({ x, y, w, h }). Two device slots: 'a' (the admin) and 'b' (the site).
 *
 * Beats (par: true → starts with the next beat instead of before it):
 *   title { title, sub, kick }          the opening card with the family's logo, then the devices fly in
 *   layout { to: 'a' | 'b' | 'split' }  which device(s) are on the stage (a camera-like move between them)
 *   show { slot, shot, trans: 'cut' | 'fade' | 'sheet' | 'unsheet' | 'flip' | 'push', rect }
 *   say { text, tone: '' | 'warn' | 'ok' | 'site', kick, hold }   a caption («…» = gold); it stays until the next one
 *   clear                                 the caption leaves
 *   focus { slot, box, zoom, spot }       the camera moves in; the rest dims (spot)
 *   unfocus                               the camera back to the whole stage
 *   move { slot, box }                    the pointer (or the finger) goes there
 *   click { slot, box }                   a press (ripple, sound)
 *   swipe { slot, from, to }              the finger drags
 *   type { slot, box, shot, text }        the field fills from the right, like typing (the after-picture revealed)
 *   scroll { slot, shots, rect }          a smooth scroll (a short flip-book of real pictures)
 *   card { kind: 'flow' | 'text', ... }   a full-stage card over the dimmed devices
 *   wait { s }
 *   end { title, sub }                    the closing card
 */
(function () {
  'use strict';

  var take, W, H, D, K, FPS;
  var tl = null;          // compiled timeline
  var pending = [];

  /* ---------------- helpers ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function ease(p) { p = clamp(p, 0, 1); return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function easeOut(p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function easeBack(p) { p = clamp(p, 0, 1); var c = 1.4; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }
  function el(tag, cls, parent) { var n = document.createElement(tag); if (cls) n.className = cls; if (parent) parent.appendChild(n); return n; }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function rich(s) { return esc(s).replace(/«([^»]+)»/g, '<b>«$1»</b>').replace(/\*([^*]+)\*/g, '<b>$1</b>'); }

  var ICONS = {
    info: '<path d="M12 8h.01M11 12h1v5h1"/><circle cx="12" cy="12" r="9"/>',
    warn: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17h.01"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9"/>',
    site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    send: '<path d="m4 12 16-8-6 17-3-7-7-2z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.8.8 2.8 2.6 3 5.2"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>',
    arrow: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6l-8-3z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17z"/><path d="M10 21h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'
  };
  function svg(name, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.info) + '</svg>';
  }
  var POINTER = '<svg width="40" height="48" viewBox="0 0 40 48"><path d="M5 3 L5 37 L13.5 29.5 L19.5 43.5 L26 40.6 L20 27 L32 27 Z" fill="#fff" stroke="#0a1426" stroke-width="2.6" stroke-linejoin="round"/></svg>';

  /* ---------------- devices ---------------- */
  var stage, world, capsBox, labelsBox, card;
  var slots = {};

  function geometry() {
    if (D === 'd') {
      K = 1504 / take.vw;
      var sw = take.vw * K, sh = take.vh * K, chrome = 42;
      return { w: sw, h: sh + chrome, sx: 0, sy: chrome, sw: sw, sh: sh, chrome: chrome };
    }
    K = 1490 / take.vh;
    var pw = take.vw * K, ph = take.vh * K, bez = 16, status = 46;
    return { w: pw + bez * 2, h: ph + status + bez * 2, sx: bez, sy: bez + status, sw: pw, sh: ph, bez: bez, status: status };
  }

  function makeDevice(key, url) {
    var g = geometry();
    var dev = el('div', 'dev ' + (D === 'm' ? 'phone' : 'desk'), world);
    dev.style.width = g.w + 'px'; dev.style.height = g.h + 'px';
    el('div', 'shell', dev);
    if (D === 'd') {
      var chrome = el('div', 'chrome', dev);
      chrome.style.height = g.chrome + 'px';
      chrome.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><span class="url">' + svg('lock', 14) + '<span></span></span><span style="width:56px"></span>';
      chrome.querySelector('.url span').textContent = url;
    }
    else {
      var st = el('div', 'status', dev);
      st.style.left = g.bez + 'px'; st.style.right = g.bez + 'px'; st.style.top = g.bez + 'px'; st.style.height = (g.status + 2) + 'px';
      st.style.borderRadius = '46px 46px 0 0';
      st.innerHTML = '<span>9:41</span><span style="display:flex;gap:6px;align-items:center">' +
        '<svg width="20" height="14" viewBox="0 0 20 14"><rect x="0" y="9" width="3.5" height="5" rx="1" fill="#fff"/><rect x="5.5" y="6" width="3.5" height="8" rx="1" fill="#fff"/><rect x="11" y="3" width="3.5" height="11" rx="1" fill="#fff"/><rect x="16.5" y="0" width="3.5" height="14" rx="1" fill="#fff"/></svg>' +
        '<svg width="30" height="14" viewBox="0 0 30 14"><rect x=".8" y=".8" width="25" height="12.4" rx="3.6" stroke="#fff" stroke-opacity=".5" fill="none"/><rect x="3" y="3" width="20" height="8" rx="2" fill="#fff"/><rect x="27.4" y="4.5" width="2" height="5" rx="1" fill="#fff" fill-opacity=".5"/></svg></span>';
      var island = el('div', 'island', dev);
      island.style.top = (g.bez + 8) + 'px';
    }
    var screen = el('div', 'screen', dev);
    screen.style.left = g.sx + 'px'; screen.style.top = g.sy + 'px'; screen.style.width = g.sw + 'px'; screen.style.height = g.sh + 'px';
    if (D === 'm') screen.style.borderRadius = '0 0 46px 46px';
    var layers = [0, 1, 2, 3].map(function () { var i = el('img', '', screen); i.decoding = 'sync'; i.style.opacity = 0; return i; });
    var spot = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    spot.setAttribute('class', 'spot');
    spot.setAttribute('viewBox', '0 0 ' + g.sw + ' ' + g.sh);
    spot.innerHTML = '<defs><filter id="glow-' + key + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter></defs>' +
      '<path class="dim" fill="#020914" fill-rule="evenodd"/><rect class="halo" fill="none" stroke="#f2d28b" stroke-width="10" filter="url(#glow-' + key + ')"/><rect class="ring" fill="none" stroke="#f2d28b" stroke-width="3.5"/>';
    screen.appendChild(spot);
    var fx = el('div', '', dev);
    fx.style.cssText = 'position:absolute;left:' + g.sx + 'px;top:' + g.sy + 'px;width:' + g.sw + 'px;height:' + g.sh + 'px;overflow:visible;z-index:9;';
    var ripple = el('div', 'ripple', fx);
    var ripple2 = el('div', 'ripple', fx);
    var caret = el('div', 'caret', fx);
    var pointer;
    if (D === 'd') { pointer = el('div', 'cursor', fx); pointer.innerHTML = POINTER; }
    else { pointer = el('div', 'finger', fx); pointer.style.width = '78px'; pointer.style.height = '78px'; }
    var label = el('div', 'label' + (key === 'b' ? ' site' : ''), labelsBox);
    label.innerHTML = svg(key === 'b' ? 'site' : 'gear', 22) + '<span></span>';
    label.querySelector('span').textContent = key === 'b' ? (take.labels && take.labels.b || 'الموقع — اللي الأعضاء بيشوفوه') : (take.labels && take.labels.a || 'لوحة الإدارة');
    return { key: key, g: g, dev: dev, screen: screen, layers: layers, spot: spot, fx: fx, ripple: ripple, ripple2: ripple2, caret: caret, pointer: pointer, label: label, srcs: ['', '', '', ''] };
  }

  function setImg(s, i, url) {
    var img = s.layers[i];
    if (s.srcs[i] === url) return;
    s.srcs[i] = url;
    if (!url) { img.removeAttribute('src'); return; }
    img.src = url;
    pending.push(img.decode().catch(function () {}));
  }

  /* ---------------- layouts: where each device sits ---------------- */
  function poses(layout) {
    var g = slots.a.g;
    var cx = W / 2, cy = D === 'd' ? H / 2 + 6 : H / 2 - 10;
    var P = {};
    if (layout === 'split') {
      var s = D === 'd' ? 0.585 : 0.6;
      var gap = D === 'd' ? 44 : 56;
      var half = (g.w * s + gap) / 2;
      // right to left: the admin on the right (read first), the site on the left (the result)
      P.a = { x: cx + half, y: cy + (D === 'd' ? 40 : 30), s: s, o: 1 };
      P.b = { x: cx - half, y: cy + (D === 'd' ? 40 : 30), s: s, o: 1 };
    }
    else if (layout === 'b') {
      P.b = { x: cx, y: cy, s: 1, o: 1 };
      P.a = { x: cx + W * 0.62, y: cy, s: 0.86, o: 0 };
    }
    else if (layout === 'none') {
      P.a = { x: cx, y: cy + 60, s: 0.9, o: 0 };
      P.b = { x: cx - W * 0.62, y: cy, s: 0.86, o: 0 };
    }
    else {
      P.a = { x: cx, y: cy, s: 1, o: 1 };
      P.b = { x: cx - W * 0.62, y: cy, s: 0.86, o: 0 };
    }
    return P;
  }

  /* a point of a slot's screen (CSS px of the page) → stage coordinates, at a pose */
  function toStage(slot, pose, x, y) {
    var g = slots[slot].g;
    var lx = g.sx + x * K - g.w / 2, ly = g.sy + y * K - g.h / 2;
    return { x: pose.x + lx * pose.s, y: pose.y + ly * pose.s };
  }

  /* ---------------- compile ---------------- */
  function readTime(text) { var n = String(text || '').replace(/[«»*]/g, '').length; return clamp(1.5 + n * 0.062, 2.1, 5.6); }

  function compile() {
    var T = 0;
    var t = {
      layout: [{ t: 0, d: 0, to: 'none' }],
      shots: { a: [], b: [] }, types: { a: [], b: [] },
      cam: [{ t: 0, d: 0, s: 1, fx: W / 2, fy: H / 2 }],
      spot: { a: [{ t: 0, d: 0, box: null }], b: [{ t: 0, d: 0, box: null }] },
      ptr: { a: [{ t: 0, d: 0, x: null, y: null, v: 0 }], b: [{ t: 0, d: 0, x: null, y: null, v: 0 }] },
      press: { a: [], b: [] }, caps: [], cards: [], sounds: [], labelsOff: []
    };
    var layoutNow = 'none';
    var ptrNow = { a: { x: null, y: null, v: 0 }, b: { x: null, y: null, v: 0 } };
    var camNow = { s: 1, fx: W / 2, fy: H / 2 };
    var lastCap = null;
    function sfx(kind, at, gain) { t.sounds.push({ t: at, kind: kind, gain: gain == null ? 1 : gain }); }

    function camFor(slot, box, zoom) {
      var P = poses(layoutNow)[slot];
      var a = toStage(slot, P, box.x, box.y), b = toStage(slot, P, box.x + box.w, box.y + box.h);
      var bw = Math.max(40, b.x - a.x), bh = Math.max(30, b.y - a.y);
      var zmax = D === 'd' ? 1.85 : 1.62;
      var s = zoom || clamp(Math.min(W * (D === 'd' ? 0.42 : 0.6) / bw, H * (D === 'd' ? 0.36 : 0.3) / bh), 1, zmax);
      if (layoutNow === 'split') s = zoom || clamp(s, 1, 1.5);
      var fx = (a.x + b.x) / 2, fy = (a.y + b.y) / 2;
      return clampCam({ s: s, fx: fx, fy: fy });
    }
    function clampCam(c) {
      // keep the stage covered: never show past the devices' outer edge more than the margin of the whole view
      var hw = W / (2 * c.s), hh = H / (2 * c.s);
      c.fx = clamp(c.fx, hw, W - hw);
      c.fy = clamp(c.fy, hh, H - hh);
      return c;
    }
    function camTo(c, d) { t.cam.push({ t: T, d: d, s: c.s, fx: c.fx, fy: c.fy }); camNow = c; }
    function endCap(at) { if (lastCap && lastCap.t1 == null) lastCap.t1 = at; lastCap = null; }

    take.beats.forEach(function (b) {
      var start = T, dur = 0, slot = b.slot || 'a';
      switch (b.t) {
        case 'title': {
          dur = b.hold || 3.1;
          t.cards.push({ kind: 'title', t0: T, t1: T + dur + 0.5, b: b });
          sfx('intro', T + 0.05);
          T += dur - 0.15;
          t.layout.push({ t: T, d: 0.95, to: b.to || 'a' }); layoutNow = b.to || 'a';
          sfx('whoosh', T, 0.7);
          dur = 1.0;
          break;
        }
        case 'layout': {
          dur = b.d || 1.0;
          if (camNow.s !== 1) { camTo({ s: 1, fx: W / 2, fy: H / 2 }, dur); }
          ['a', 'b'].forEach(function (k) { if (ptrNow[k].v) { t.ptr[k].push({ t: T, d: 0.25, x: ptrNow[k].x, y: ptrNow[k].y, v: 0 }); ptrNow[k].v = 0; } t.spot[k].push({ t: T, d: 0.3, box: null }); });
          t.layout.push({ t: T, d: dur, to: b.to }); layoutNow = b.to;
          sfx('whoosh', T);
          break;
        }
        case 'show': {
          var tr = b.trans || 'fade';
          dur = b.d != null ? b.d : { cut: 0, fade: 0.45, sheet: 0.55, unsheet: 0.45, flip: 0.12, push: 0.5 }[tr];
          t.shots[slot].push({ t: T, d: dur, shot: b.shot, trans: tr, rect: b.rect || null });
          if (tr === 'sheet' || tr === 'push') sfx('swoosh', T, 0.55);
          if (tr === 'unsheet') sfx('swoosh', T, 0.35);
          if (b.spotOff !== false) t.spot[slot].push({ t: T, d: 0.25, box: null });
          dur += b.settle != null ? b.settle : (tr === 'cut' || tr === 'flip' ? 0 : 0.25);
          break;
        }
        case 'say': {
          endCap(T);
          lastCap = { t0: T, t1: null, text: b.text, tone: b.tone || '', kick: b.kick || '', place: b.place || '', avoid: b.avoid || null, slot: slot };
          t.caps.push(lastCap);
          if (b.tone === 'ok') sfx('chime', T + 0.1, 0.6);
          else sfx('pop', T, 0.35);
          dur = b.hold != null ? b.hold : readTime(b.text);
          break;
        }
        case 'clear': endCap(T); dur = b.d || 0.3; break;
        case 'focus': {
          dur = b.d || 0.95;
          var c = camFor(slot, b.box, b.zoom);
          if (b.cam !== false) camTo(c, dur);
          if (b.spot !== false) t.spot[slot].push({ t: T, d: dur * 0.8, box: b.box, pad: b.pad });
          break;
        }
        case 'spot': { dur = b.d || 0.6; t.spot[slot].push({ t: T, d: dur, box: b.box || null, pad: b.pad }); break; }
        case 'unfocus': {
          dur = b.d || 0.85;
          camTo({ s: 1, fx: W / 2, fy: H / 2 }, dur);
          ['a', 'b'].forEach(function (k) { t.spot[k].push({ t: T, d: dur * 0.7, box: null }); });
          break;
        }
        case 'move': {
          var to = { x: b.box.x + b.box.w * (b.ax != null ? b.ax : 0.5), y: b.box.y + b.box.h * (b.ay != null ? b.ay : 0.55) };
          var now = ptrNow[slot];
          if (D === 'm') {
            if (!now.v) { dur = 0.35; t.ptr[slot].push({ t: T, d: 0, x: to.x, y: to.y, v: 0 }); t.ptr[slot].push({ t: T, d: dur, x: to.x, y: to.y, v: 1, appear: 1 }); }
            else { var dm = Math.hypot(to.x - now.x, to.y - now.y); dur = clamp(0.35 + dm / 900, 0.4, 0.8); t.ptr[slot].push({ t: T, d: dur, x: to.x, y: to.y, v: 1 }); }
          }
          else {
            if (!now.v) {
              var from = { x: take.vw * 0.15, y: take.vh * 1.08 };
              t.ptr[slot].push({ t: T, d: 0, x: now.x == null ? from.x : now.x, y: now.y == null ? from.y : now.y, v: 0 });
              now = { x: now.x == null ? from.x : now.x, y: now.y == null ? from.y : now.y };
            }
            var dd = Math.hypot(to.x - now.x, to.y - now.y);
            dur = b.d || clamp(0.45 + dd / 1500, 0.5, 1.05);
            t.ptr[slot].push({ t: T, d: dur, x: to.x, y: to.y, v: 1, arc: 1 });
          }
          ptrNow[slot] = { x: to.x, y: to.y, v: 1 };
          break;
        }
        case 'click': {
          var p = ptrNow[slot];
          t.press[slot].push({ t: T, x: p.x, y: p.y });
          sfx(D === 'm' ? 'tap' : 'click', T + 0.06);
          dur = b.d || 0.32;
          if (D === 'm' && b.lift !== false) {
            t.ptr[slot].push({ t: T + 0.42, d: 0.3, x: p.x, y: p.y, v: 0 });
            ptrNow[slot] = { x: p.x, y: p.y, v: 0 };
          }
          break;
        }
        case 'swipe': {
          dur = b.d || 0.9;
          t.ptr[slot].push({ t: T, d: 0.25, x: b.from.x, y: b.from.y, v: 1 });
          t.ptr[slot].push({ t: T + 0.25, d: dur - 0.25, x: b.to.x, y: b.to.y, v: 1, drag: 1 });
          t.press[slot].push({ t: T + 0.2, x: b.from.x, y: b.from.y, hold: dur - 0.2 });
          sfx('swoosh', T + 0.25, 0.4);
          ptrNow[slot] = { x: b.to.x, y: b.to.y, v: 1 };
          break;
        }
        case 'type': {
          var n = String(b.text || '').length;
          dur = b.d || clamp(0.25 + n * 0.055, 0.6, 2.4);
          t.types[slot].push({ t: T, d: dur, box: b.box, shot: b.shot });
          t.shots[slot].push({ t: T + dur, d: 0, shot: b.shot, trans: 'cut' });
          sfx('type', T, Math.min(1, dur));
          dur += 0.2;
          break;
        }
        case 'scroll': {
          var list = b.shots, step = (b.d || 0.9) / list.length;
          list.forEach(function (s, i) { t.shots[slot].push({ t: T + i * step, d: step * 0.98, shot: s, trans: 'flip' }); });
          dur = b.d || 0.9;
          sfx('scroll', T, 0.35);
          break;
        }
        case 'card': {
          dur = b.hold || 4.2;
          endCap(T);
          t.cards.push({ kind: b.kind || 'text', t0: T, t1: T + dur, b: b });
          sfx('whoosh', T, 0.45);
          break;
        }
        case 'wait': dur = b.s || 0.6; break;
        case 'end': {
          endCap(T);
          T += 0.2;
          dur = b.hold || 3.4;
          t.cards.push({ kind: 'end', t0: T, t1: T + dur + 1, b: b });
          sfx('end', T + 0.15);
          break;
        }
      }
      if (!b.par) T = start + (b.t === 'title' ? T - start + dur : dur) + (b.after || 0);
      else T = start;
    });
    endCap(T);
    t.duration = T + 0.4;
    t.caps.forEach(function (c) { if (c.t1 == null) c.t1 = t.duration - 0.3; });
    return t;
  }

  /* ---------------- evaluate at t ---------------- */
  function camAt(time) {
    var list = tl.cam, prev = list[0], cur = { s: prev.s, fx: prev.fx, fy: prev.fy };
    for (var i = 1; i < list.length; i++) {
      var k = list[i];
      if (k.t > time) break;
      var p = k.d ? ease((time - k.t) / k.d) : 1;
      cur = { s: lerp(cur.s, k.s, p), fx: lerp(cur.fx, k.fx, p), fy: lerp(cur.fy, k.fy, p) };
    }
    return cur;
  }

  function layoutAt(time) {
    var list = tl.layout, from = poses('none'), to = from, p = 1, cur = list[0];
    for (var i = 1; i < list.length; i++) {
      if (list[i].t > time) break;
      from = blend(from, to, p);
      to = poses(list[i].to);
      p = list[i].d ? ease((time - list[i].t) / list[i].d) : 1;
      cur = list[i];
    }
    return blend(from, to, p);
  }
  function blend(A, B, p) {
    var out = {};
    ['a', 'b'].forEach(function (k) { out[k] = { x: lerp(A[k].x, B[k].x, p), y: lerp(A[k].y, B[k].y, p), s: lerp(A[k].s, B[k].s, p), o: lerp(A[k].o, B[k].o, p) }; });
    return out;
  }

  function ptrAt(slot, time) {
    var list = tl.ptr[slot], cur = { x: list[0].x, y: list[0].y, v: list[0].v, drag: 0, appear: 0 };
    for (var i = 1; i < list.length; i++) {
      var k = list[i];
      if (k.t > time) break;
      var p = k.d ? clamp((time - k.t) / k.d, 0, 1) : 1;
      var e = k.arc ? ease(p) : ease(p);
      var x0 = cur.x == null ? k.x : cur.x, y0 = cur.y == null ? k.y : cur.y;
      var x = lerp(x0, k.x, e), y = lerp(y0, k.y, e);
      if (k.arc) { var dx = k.x - x0, dy = k.y - y0; var bow = Math.sin(Math.PI * e) * 0.08; x += -dy * bow; y += dx * bow; }
      cur = { x: x, y: y, v: lerp(cur.v, k.v, k.d ? easeOut(p) : 1), drag: k.drag && p < 1 ? 1 : 0, appear: k.appear ? p : 1 };
    }
    return cur;
  }

  function spotAt(slot, time) {
    var list = tl.spot[slot], box = null, alpha = 0, pad = 10;
    var prevBox = null, prevA = 0;
    for (var i = 0; i < list.length; i++) {
      var k = list[i];
      if (k.t > time) break;
      var p = k.d ? ease((time - k.t) / k.d) : 1;
      var target = k.box ? 1 : 0;
      if (k.box && box) box = { x: lerp(box.x, k.box.x, p), y: lerp(box.y, k.box.y, p), w: lerp(box.w, k.box.w, p), h: lerp(box.h, k.box.h, p) };
      else if (k.box) box = k.box;
      alpha = lerp(alpha, target, p);
      if (!k.box && p >= 1) box = null;
      pad = k.pad != null ? k.pad : 10;
    }
    return { box: box, a: alpha, pad: pad };
  }

  function shotAt(slot, time) {
    var list = tl.shots[slot], cur = null, prev = null;
    for (var i = 0; i < list.length; i++) { if (list[i].t > time) break; prev = cur; cur = list[i]; }
    if (!cur) return null;
    var p = cur.d ? clamp((time - cur.t) / cur.d, 0, 1) : 1;
    return { cur: cur, prev: prev, p: p };
  }

  /* ---------------- draw ---------------- */
  function drawDevice(s, pose, time) {
    s.dev.style.left = (pose.x - s.g.w / 2) + 'px';
    s.dev.style.top = (pose.y - s.g.h / 2) + 'px';
    s.dev.style.transform = 'scale(' + pose.s + ')';
    s.dev.style.opacity = pose.o;
    s.dev.style.visibility = pose.o < 0.01 ? 'hidden' : 'visible';
    if (pose.o < 0.01) return;
    var st = shotAt(s.key, time);
    var L = s.layers;
    L.forEach(function (img) { img.style.opacity = 0; img.style.clipPath = 'none'; img.style.transform = 'none'; });
    if (st) {
      var cur = st.cur, prev = st.prev, p = st.p, url = take.shots[cur.shot], purl = prev ? take.shots[prev.shot] : null;
      var e = ease(p);
      if (!purl || p >= 1 || cur.trans === 'cut') { setImg(s, 0, url); L[0].style.opacity = 1; }
      else if (cur.trans === 'sheet' || cur.trans === 'unsheet') {
        var r = cur.rect || { x: 0, y: 0, w: take.vw, h: take.vh };
        var rx = r.x * K, ry = r.y * K, rw = r.w * K, rh = r.h * K, sw = s.g.sw, sh = s.g.sh;
        var open = cur.trans === 'sheet';
        var under = open ? purl : url, over = open ? url : purl, q = open ? e : 1 - e;
        setImg(s, 0, under); L[0].style.opacity = 1;
        setImg(s, 1, over); L[1].style.opacity = q;
        L[1].style.clipPath = 'path(evenodd, "M0 0H' + sw + 'V' + sh + 'H0Z M' + rx + ' ' + ry + 'H' + (rx + rw) + 'V' + (ry + rh) + 'H' + rx + 'Z")';
        setImg(s, 2, over); L[2].style.opacity = clamp(q * 1.4, 0, 1);
        L[2].style.clipPath = 'inset(' + ry + 'px ' + (sw - rx - rw) + 'px ' + (sh - ry - rh) + 'px ' + rx + 'px round ' + (D === 'm' ? 18 * K : 22) + 'px)';
        var dy = (1 - q) * (D === 'm' ? 120 : 46);
        var sc = 0.97 + 0.03 * q;
        L[2].style.transformOrigin = (rx + rw / 2) + 'px ' + (ry + rh / 2) + 'px';
        L[2].style.transform = 'translateY(' + dy + 'px) scale(' + sc + ')';
      }
      else if (cur.trans === 'push') {
        setImg(s, 0, purl); L[0].style.opacity = 1 - e * 0.6;
        setImg(s, 1, url); L[1].style.opacity = e; L[1].style.transform = 'translateX(' + (-(1 - e) * 60) + 'px)';
      }
      else { setImg(s, 0, purl); L[0].style.opacity = 1; setImg(s, 1, url); L[1].style.opacity = e; }
    }
    // typing: the after-picture revealed from the right inside the field
    var types = tl.types[s.key], ty = null;
    for (var i = 0; i < types.length; i++) if (types[i].t <= time && time < types[i].t + types[i].d) ty = types[i];
    if (ty) {
      var tp = clamp((time - ty.t) / ty.d, 0, 1);
      var bx = ty.box.x * K, by = ty.box.y * K, bw = ty.box.w * K, bh = ty.box.h * K;
      setImg(s, 3, take.shots[ty.shot]);
      L[3].style.opacity = 1;
      var shown = bw * tp;
      L[3].style.clipPath = 'inset(' + by + 'px ' + (s.g.sw - bx - bw) + 'px ' + (s.g.sh - by - bh) + 'px ' + (bx + bw - shown) + 'px)';
      s.caret.style.display = 'block';
      s.caret.style.left = (bx + bw - shown - 3) + 'px'; s.caret.style.top = (by + bh * 0.22) + 'px'; s.caret.style.height = (bh * 0.56) + 'px';
      s.caret.style.opacity = (Math.floor(time * 4) % 2 || tp < 1) ? 1 : 0;
    }
    else s.caret.style.display = 'none';

    // spotlight
    var sp = spotAt(s.key, time);
    var dim = s.spot.querySelector('.dim'), ring = s.spot.querySelector('.ring'), halo = s.spot.querySelector('.halo');
    if (sp.box && sp.a > 0.003) {
      var pad = (sp.pad != null ? sp.pad : 10) * K;
      var x = sp.box.x * K - pad, y = sp.box.y * K - pad, w = sp.box.w * K + pad * 2, h = sp.box.h * K + pad * 2, rr = Math.min(18 * K, h / 2);
      var sw2 = s.g.sw, sh2 = s.g.sh;
      dim.setAttribute('d', 'M0 0H' + sw2 + 'V' + sh2 + 'H0Z ' + roundRect(x, y, w, h, rr));
      dim.setAttribute('fill-opacity', (0.62 * sp.a).toFixed(3));
      [ring, halo].forEach(function (n) { n.setAttribute('x', x); n.setAttribute('y', y); n.setAttribute('width', w); n.setAttribute('height', h); n.setAttribute('rx', rr); });
      ring.setAttribute('stroke-opacity', (0.95 * sp.a).toFixed(3));
      halo.setAttribute('stroke-opacity', (0.45 * sp.a * (0.8 + 0.2 * Math.sin(time * 4))).toFixed(3));
      s.spot.style.display = 'block';
    }
    else s.spot.style.display = 'none';

    // the pointer / finger
    var pt = ptrAt(s.key, time);
    if (pt.x == null || pt.v < 0.01) { s.pointer.style.opacity = 0; }
    else {
      var press = 0;
      tl.press[s.key].forEach(function (pr) {
        var dt = time - pr.t, hold = pr.hold || 0.16;
        if (dt >= 0 && dt < hold + 0.18) press = Math.max(press, dt < hold ? Math.min(1, dt / 0.07) : 1 - (dt - hold) / 0.18);
      });
      s.pointer.style.opacity = pt.v;
      if (D === 'd') {
        var sc2 = (1 - press * 0.16);
        s.pointer.style.transform = 'translate(' + (pt.x * K - 5) + 'px,' + (pt.y * K - 3) + 'px) scale(' + sc2 + ')';
      }
      else {
        var size = 78, scf = (pt.appear < 1 ? 1.5 - 0.5 * easeOut(pt.appear) : 1) * (1 - press * 0.18);
        s.pointer.style.transform = 'translate(' + (pt.x * K - size / 2) + 'px,' + (pt.y * K - size / 2) + 'px) scale(' + scf + ')';
      }
    }
    // ripples
    var rip = [s.ripple, s.ripple2], ri = 0;
    rip.forEach(function (r) { r.style.opacity = 0; });
    tl.press[s.key].forEach(function (pr) {
      var dt = time - pr.t - 0.05;
      if (dt < 0 || dt > 0.7 || ri > 1) return;
      var q = easeOut(dt / 0.7), rad = (D === 'd' ? 16 : 30) + q * (D === 'd' ? 46 : 80);
      var r = rip[ri++];
      r.style.width = r.style.height = (rad * 2) + 'px';
      r.style.transform = 'translate(' + (pr.x * K - rad) + 'px,' + (pr.y * K - rad) + 'px)';
      r.style.opacity = (1 - q) * 0.9;
    });
  }

  function roundRect(x, y, w, h, r) {
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + h - r) + 'Q' + (x + w) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h) +
      'H' + (x + r) + 'Q' + x + ' ' + (y + h) + ' ' + x + ' ' + (y + h - r) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Z';
  }

  /* captions */
  var capNodes = [];
  function capNode(i) {
    if (!capNodes[i]) capNodes[i] = el('div', 'cap', capsBox);
    return capNodes[i];
  }
  function drawCaps(time, cam, lay) {
    var live = tl.caps.filter(function (c) { return time >= c.t0 - 0.01 && time < c.t1 + 0.35; });
    capNodes.forEach(function (n) { n.style.display = 'none'; });
    live.slice(-2).forEach(function (c, i) {
      var n = capNode(i);
      if (n._key !== c) {
        n._key = c;
        n.className = 'cap' + (c.tone ? ' ' + c.tone : '');
        var ic = c.tone === 'warn' ? 'warn' : c.tone === 'ok' ? 'ok' : c.tone === 'site' ? 'site' : c.icon || 'arrow';
        n.innerHTML = '<span class="ico">' + svg(ic, 30) + '</span><span class="txt">' + (c.kick ? '<span class="kicker">' + esc(c.kick) + '</span>' : '') + rich(c.text) + '</span>';
        n.style.fontSize = (D === 'd' ? 38 : 48) + 'px';
        n.style.maxWidth = (D === 'd' ? 1240 : W - 96) + 'px';
        n.style.width = 'max-content';
        n._place = null;
      }
      n.style.display = 'flex';
      if (!n._place) n._place = placeCap(c, n);
      var inP = easeBack(clamp((time - c.t0) / 0.38, 0, 1));
      var outP = clamp((time - c.t1) / 0.3, 0, 1);
      var o = clamp((time - c.t0) / 0.2, 0, 1) * (1 - outP);
      n.style.opacity = o;
      var lift = (1 - inP) * 26 + outP * -10;
      n.style.top = n._place.y + 'px';
      n.style.transform = 'translate(-50%,' + lift + 'px) scale(' + (0.96 + 0.04 * Math.min(1, inP)) + ')';
    });
  }
  function placeCap(c, n) {
    var h = n.offsetHeight;
    var bottom = D === 'd' ? H - 52 - h : H - 96 - h, top = D === 'd' ? 52 : 92;
    if (c.place === 'top') return { y: top };
    if (c.place === 'bottom') return { y: bottom };
    // away from what is being shown: the spot's box (or the pointer) in stage coordinates at the caption's time
    var tt = c.t0 + 0.95, cam = camAt(tt), lay = layoutAt(tt);
    var sp = spotAt(c.slot || 'a', tt), box = sp.box, pt = ptrAt(c.slot || 'a', tt);
    var yStage = null;
    if (c.avoid) box = c.avoid;
    if (box) { var p1 = toStage(c.slot || 'a', lay[c.slot || 'a'], box.x + box.w / 2, box.y + box.h / 2); yStage = p1.y; }
    else if (pt.x != null && pt.v > 0.5) { var p2 = toStage(c.slot || 'a', lay[c.slot || 'a'], pt.x, pt.y); yStage = p2.y; }
    if (yStage == null) return { y: bottom };
    var yFrame = (yStage - cam.fy) * cam.s + H / 2;
    return { y: yFrame > H * 0.56 ? top : bottom };
  }

  /* cards */
  function drawCards(time) {
    var on = tl.cards.filter(function (c) { return time >= c.t0 && time < c.t1; })[0];
    if (!on) { card.style.display = 'none'; card._key = null; return 0; }
    card.style.display = 'grid';
    var b = on.b, big = D === 'd';
    if (card._key !== on) {
      card._key = on;
      if (on.kind === 'title' || on.kind === 'end') {
        var logo = big ? 230 : 300;
        card.innerHTML = '<div class="inner"><div class="logo" style="width:' + logo + 'px;height:' + logo + 'px"><div class="halo"></div><div class="ring"></div><img src="' + take.logo + '" alt=""></div>' +
          '<div class="kick" style="font-size:' + (big ? 26 : 34) + 'px;margin-top:' + (big ? 46 : 64) + 'px">' + esc(b.kick || (on.kind === 'end' ? 'خلصنا ✓' : 'شرح لوحة الإدارة')) + '</div>' +
          '<h1 style="font-size:' + (big ? 74 : 84) + 'px;margin-top:10px;max-width:' + (big ? 1500 : 960) + 'px">' + rich(b.title || '') + '</h1>' +
          (b.sub ? '<p style="font-size:' + (big ? 32 : 40) + 'px;margin-top:14px;max-width:' + (big ? 1300 : 920) + 'px">' + rich(b.sub) + '</p>' : '') +
          (on.kind === 'end' ? '<span class="chip" style="font-size:' + (big ? 26 : 34) + 'px;margin-top:' + (big ? 36 : 52) + 'px">' + svg('video', 28) + 'الشرح ده موجود دايمًا من أيقونة الفيديو في اللوحة</span>' : '') +
          '</div>';
      }
      else if (on.kind === 'flow') {
        card.innerHTML = '<div class="inner">' + (b.kick ? '<div class="kick" style="font-size:' + (big ? 26 : 34) + 'px;margin-bottom:12px">' + esc(b.kick) + '</div>' : '') +
          '<h1 style="font-size:' + (big ? 56 : 64) + 'px;margin-bottom:' + (big ? 44 : 60) + 'px;max-width:' + (big ? 1500 : 960) + 'px">' + rich(b.title || '') + '</h1>' +
          '<div class="flow" style="flex-direction:' + (big ? 'row' : 'column') + '">' + b.nodes.map(function (nd, i) {
            return (i ? '<span class="arrow" style="transform:rotate(' + (big ? 0 : -90) + 'deg)">' + svg('arrow', 54) + '</span>' : '') +
              '<div class="node' + (nd.on ? ' on' : '') + '" style="font-size:' + (big ? 30 : 38) + 'px;min-width:' + (big ? 300 : 640) + 'px">' + svg(nd.icon || 'info', 56) + '<b>' + rich(nd.title) + '</b>' + (nd.sub ? '<small style="font-size:.72em">' + rich(nd.sub) + '</small>' : '') + '</div>';
          }).join('') + '</div></div>';
      }
      else {
        card.innerHTML = '<div class="inner">' + (b.icon ? '<div style="color:var(--gold-hi);margin-bottom:22px">' + svg(b.icon, big ? 84 : 110) + '</div>' : '') +
          (b.kick ? '<div class="kick" style="font-size:' + (big ? 26 : 34) + 'px">' + esc(b.kick) + '</div>' : '') +
          '<h1 style="font-size:' + (big ? 62 : 70) + 'px;margin-top:10px;max-width:' + (big ? 1500 : 960) + 'px">' + rich(b.title || '') + '</h1>' +
          (b.sub ? '<p style="font-size:' + (big ? 34 : 42) + 'px;margin-top:18px;max-width:' + (big ? 1350 : 940) + 'px">' + rich(b.sub) + '</p>' : '') +
          (b.steps ? '<div class="steps" style="margin-top:' + (big ? 40 : 56) + 'px;font-size:' + (big ? 30 : 36) + 'px;max-width:' + (big ? 1600 : 980) + 'px">' + b.steps.map(function (s, i) { return '<span><i>' + (b.numbers === false ? '•' : '٠١٢٣٤٥٦٧٨٩'[i + 1]) + '</i>' + rich(s) + '</span>'; }).join('') + '</div>' : '') +
          '</div>';
      }
    }
    var inP = clamp((time - on.t0) / 0.5, 0, 1), outP = clamp((time - (on.t1 - 0.45)) / 0.45, 0, 1);
    var o = easeOut(inP) * (1 - outP);
    card.style.opacity = o;
    var inner = card.firstChild;
    inner.style.transform = 'translateY(' + ((1 - easeOut(inP)) * 30 - outP * 20) + 'px) scale(' + (0.97 + 0.03 * easeOut(inP)) + ')';
    var ring = card.querySelector('.ring');
    if (ring) ring.style.setProperty('--a', ((time - on.t0) * 140) + 'deg');
    var lg = card.querySelector('.logo');
    if (lg) lg.style.transform = 'scale(' + (0.82 + 0.18 * easeBack(clamp((time - on.t0) / 0.9, 0, 1))) + ')';
    // the title card's text arrives after the logo
    [].slice.call(inner.children).forEach(function (c, i) {
      if (i === 0) return;
      var q = easeOut(clamp((time - on.t0 - 0.35 - i * 0.12) / 0.5, 0, 1));
      c.style.opacity = q; c.style.transform = 'translateY(' + ((1 - q) * 22) + 'px)';
    });
    return o;
  }

  /* ---------------- public ---------------- */
  window.load = function (data) {
    take = data; D = take.dev; W = take.W; H = take.H; FPS = take.fps || 30;
    stage = document.getElementById('stage');
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    document.body.style.width = W + 'px'; document.body.style.height = H + 'px';
    world = document.getElementById('world'); capsBox = document.getElementById('caps'); labelsBox = document.getElementById('labels'); card = document.getElementById('card');
    world.style.width = W + 'px'; world.style.height = H + 'px';
    slots.a = makeDevice('a', take.urlA || 'stathanasiosyouthsafaga.social/admin');
    slots.b = makeDevice('b', take.urlB || 'stathanasiosyouthsafaga.social');
    var g1 = document.querySelector('#bg .g1'), g2 = document.querySelector('#bg .g2');
    g1._base = [W * 0.62, -H * 0.12]; g2._base = [-W * 0.08, H * 0.55];
    tl = compile();
    return { duration: tl.duration, sounds: tl.sounds };
  };

  window.renderAt = function (time) {
    pending = [];
    var lay = layoutAt(time), cam = camAt(time);
    var cardO = drawCards(time);
    // the world dims under a card
    var dimW = 1 - cardO * 0.78;
    world.style.opacity = dimW;
    world.style.filter = cardO > 0.01 ? 'blur(' + (cardO * 10).toFixed(1) + 'px)' : 'none';
    world.style.transform = 'translate(' + (W / 2) + 'px,' + (H / 2) + 'px) scale(' + cam.s + ') translate(' + (-cam.fx) + 'px,' + (-cam.fy) + 'px)';
    drawDevice(slots.a, lay.a, time);
    drawDevice(slots.b, lay.b, time);
    // labels: over each device, only at the whole view
    ['a', 'b'].forEach(function (k) {
      var s = slots[k], P = lay[k];
      var top = toStage(k, P, take.vw * (k === 'a' && D === 'd' ? 1 : 0.5), 0);
      var fx = (top.x - cam.fx) * cam.s + W / 2, fy = (P.y - s.g.h / 2 * P.s - cam.fy) * cam.s + H / 2;
      var show = P.o * clamp(1 - (cam.s - 1) * 6, 0, 1) * (1 - cardO) * (take.noLabels ? 0 : 1);
      s.label.style.opacity = show;
      s.label.style.display = show < 0.01 ? 'none' : 'inline-flex';
      if (show >= 0.01) {
        var lw = s.label.offsetWidth, lh = s.label.offsetHeight;
        var lx = D === 'd' && lay.b.o < 0.5 && k === 'a' ? fx - lw : fx - lw / 2;
        if (D === 'd' && lay.b.o < 0.5 && k === 'a') lx = W / 2 - lw / 2;
        s.label.style.left = clamp(lx, 12, W - lw - 12) + 'px';
        s.label.style.top = Math.max(8, fy - lh - (D === 'd' ? 6 : 14)) + 'px';
        s.label.style.fontSize = (D === 'd' ? 20 : 26) + 'px';
      }
    });
    drawCaps(time, cam, lay);
    // the background drifts slowly
    var g1 = document.querySelector('#bg .g1'), g2 = document.querySelector('#bg .g2');
    g1.style.transform = 'translate(' + (g1._base[0] + Math.sin(time * 0.21) * 60) + 'px,' + (g1._base[1] + Math.cos(time * 0.17) * 40) + 'px)';
    g2.style.transform = 'translate(' + (g2._base[0] + Math.cos(time * 0.19) * 50) + 'px,' + (g2._base[1] + Math.sin(time * 0.23) * 50) + 'px)';
    return Promise.all(pending).then(function () { return true; });
  };
})();
