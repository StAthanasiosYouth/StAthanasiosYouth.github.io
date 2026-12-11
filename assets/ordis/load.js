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
    if (/^\/admin(\/|$)/.test(location.pathname)) return;
    if (navigator.webdriver && !/[?&]ordis=1\b/.test(location.search)) return;
  } catch (e) { return; }
  window.__ordis = true;

  var me = document.currentScript;
  var base = me ? me.src.replace(/[^/]*$/, '') : '/assets/ordis/';
  var V = '14';
  var add = function (file) {
    var s = document.createElement('script');
    s.src = base + file + '?v=' + V;
    s.async = false;                       // keep their order
    (document.head || document.documentElement).appendChild(s);
  };

  add('senses.js');
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'ordis.css?v=' + V;
  (document.head || document.documentElement).appendChild(css);

  var rest = function () {
    ['top.js', 'face.js', 'sound.js', 'fx.js', 'lines-gpt.js', 'lines-spots.js', 'lines.js', 'widget.js', 'boot.js', 'chat.js'].forEach(add);
  };
  var later = function () { (window.requestIdleCallback || setTimeout)(rest, { timeout: 1500 }); };
  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later, { once: true });
})();
