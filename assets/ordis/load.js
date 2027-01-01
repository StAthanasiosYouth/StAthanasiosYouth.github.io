/*
 * ORDIS (أورديس) — the site's companion robot, on every page (Stage 04A, owner 2026-12-10).
 *
 * This loader is the only thing a page needs. assets/js/look.js adds it to every page that loads look.js;
 * pages without look.js (daily-bread) load it themselves. It:
 *   1. loads senses.js at once, so Ordis can hear the music/hymns the page starts (it patches the media and
 *      Web Audio play calls; nothing else on the page changes);
 *   2. loads the rest once the page has loaded, so he never slows the first paint.
 * Never in the admin, never inside a frame, never for automated browsers unless ?ordis=1.
 * Design notes, rules and the lines: docs/ordis/ORDIS.md.
 */
(function () {
  'use strict';
  try {
    if (window.top !== window || window.__ordis) return;
    if (/^\/(admin|app)(\/|$)/.test(location.pathname)) return;   // on /app/ he is the page's own guide (assets/js/app/main.js)
    if (navigator.webdriver && !/[?&]ordis=1\b/.test(location.search)) return;
  } catch (e) { return; }
  window.__ordis = true;

  var me = document.currentScript;
  var base = me ? me.src.replace(/[^/]*$/, '') : '/assets/ordis/';
  var V = '45';
  var add = function (file) {
    var s = document.createElement('script');
    s.src = base + file + '?v=' + V;
    s.async = false;                       // keep their order
    (document.head || document.documentElement).appendChild(s);
  };

  /* he stays with you from page to page (owner 2026-12-11): the page he left saved how he looked (widget.js, on
     pagehide); that copy shows at once, in the same spot, until the real one takes over. No copy (a first visit,
     another screen size): he comes in as before, once the page has loaded. */
  var ghost = null;
  try {
    var g = JSON.parse(sessionStorage.getItem('ordis-ghost') || 'null');
    if (g && g.html && Date.now() - g.at < 30 * 60000 && g.iw === innerWidth && Math.abs(g.ih - innerHeight) < 160) {
      var box = document.createElement('div');
      box.innerHTML = g.html.replace(/\bof(\d+)/g, 'ogh$1');
      ghost = box.firstElementChild;
      if (ghost) {
        ['ow--arrive', 'ow--away', 'ow--hover', 'ow--held', 'ow--fly', 'ow--boost', 'ow--catch', 'ow--hey'].forEach(function (c) { ghost.classList.remove(c); });
        ghost.className = ghost.className.replace(/\bow--m-\S+/g, '');
        ghost.classList.add('ow-ghost');
        ghost.removeAttribute('tabindex'); ghost.removeAttribute('role'); ghost.setAttribute('aria-hidden', 'true');
        ghost.style.visibility = 'hidden';
        document.documentElement.appendChild(ghost);
        window.__ordisGhost = ghost;
      }
    }
  } catch (e) { ghost = null; }

  add('senses.js');
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'ordis.css?v=' + V;
  if (ghost) css.onload = function () { if (ghost.isConnected) ghost.style.visibility = ''; };
  (document.head || document.documentElement).appendChild(css);

  var rest = function () {
    ['top.js', 'face.js', 'sound.js', 'fx.js', 'lines-gpt.js', 'lines-spots.js', 'lines.js', 'widget.js', 'boot.js', 'chat.js'].forEach(add);
  };
  var later = function () { (window.requestIdleCallback || setTimeout)(rest, { timeout: 1500 }); };
  if (ghost) {                               // he is already here: the rest comes now, not after every image
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rest, { once: true }); else rest();
  } else if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
})();
