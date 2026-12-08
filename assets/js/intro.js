/*
 * INTRO: which opening the home plays (classic script in <head>, before the first paint).
 *  - no account here: the card intro (intro-card.js). Stage 02: a first-visit path, over only when completed
 *    (athanasios.onboard.v1); a refresh returns to the welcome or its guide (data-intro-at). docs/USER-GUIDES.md
 *  - an account here: the member's short welcome (intro-member.js), once per tab.
 * Never: preview, frame, deep link, reduced motion, data saver, sessionStorage athanasios:intro = '1'.
 */
(function () {

  'use strict';

  var html = document.documentElement;
  var SEEN = 'athanasios:intro';
  var SESSION_KEY = 'athanasios.account.v1';
  /* this device has had an account: the card intro is over for good (kept after a sign-out) */
  var MEMBER = 'athanasios.intro.member.v1';
  var ONBOARD = 'athanasios.onboard.v1';
  var AT = 'athanasios.onboard.at';

  function store(name) { try { return window[name] || null; } catch (e) { return null; } }
  function get(s, key) { try { return s ? s.getItem(key) : null; } catch (e) { return null; } }
  function signedIn() {
    var list = [store('sessionStorage'), store('localStorage')];
    for (var i = 0; i < list.length; i++) {
      try {
        var v = JSON.parse(get(list[i], SESSION_KEY) || 'null');
        if (v && typeof v.token === 'string' && /^as1\./.test(v.token)) return true;
      }
      catch (e) { /* not a session */ }
    }
    return false;
  }
  function framed() {
    try { return window.top !== window.self; }
    catch (e) { return true; }
  }

  // a held moment of the card intro, for the comparison shots with the approved S1 (intro-card.js)
  if (/[?&]ic-freeze=\d/.test(location.search)) { html.setAttribute('data-intro', 'card'); return; }

  var member = signedIn();
  if (member) {
    try { localStorage.setItem(MEMBER, '1'); } catch (e) { /* the session says it anyway */ }
  }

  if (
    html.hasAttribute('data-preview') ||
    (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    location.hash.length > 1 ||
    framed() ||
    // an automated browser (tests, audits) only when it asks: ?ic=1
    (navigator.webdriver && !/[?&]ic=1/.test(location.search)) ||
    !!(navigator.connection && navigator.connection.saveData) ||
    get(store('sessionStorage'), SEEN) === '1' ||
    !document.documentElement.animate || !window.CSS || !CSS.supports('translate', '1px')
  ) {
    return;
  }

  if (member) {
    try { sessionStorage.setItem(SEEN, '1'); }
    catch (e) { /* it plays this once anyway */ }
    html.setAttribute('data-intro', 'member');
    return;
  }
  if (get(store('localStorage'), MEMBER) === '1' || get(store('localStorage'), ONBOARD) === '1') return;

  html.setAttribute('data-intro', 'card');
  try {
    var at = JSON.parse(get(store('sessionStorage'), AT) || 'null');
    if (at && (at.s === 'choice' || at.s === 'guide')) html.setAttribute('data-intro-at', at.s);
  }
  catch (e) { /* the start */ }

}());
