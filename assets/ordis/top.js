/* Ordis stays above EVERYTHING, even the site's modal dialogs (guides, tours), which live in the
   browser's top layer where no z-index reaches. Each Ordis layer becomes a manual popover (also in
   the top layer); whenever the page opens a dialog or popover, Ordis's layers are lifted again so
   they end up above it. A modal dialog also makes everything outside it untouchable, so while one is
   open the layers live inside it (owner 2026-12-29: he can be moved with the bell open) and go home
   as it closes. Not in the guides and tours: he keeps off those by himself. Order: effects canvas, Ordis, bubble, chat. */
(function () {
  const ORDER = ['ofx', 'ow', 'ofx-bubble', 'ochat'];
  const can = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
  const layers = new Set();
  function lift(node) {
    if (!node) return;
    layers.add(node);
    if (!can) return;
    if (!node.hasAttribute('popover')) node.setAttribute('popover', 'manual');
    raise();
  }
  let busy = false;
  const opened = new WeakMap(); let turn = 0;
  const HOST = 'dialog:modal:not([data-guide]):not([data-spot]):not(.ochat-viewer)';
  function host() {
    try {
      const all = [...document.querySelectorAll('dialog:modal')].sort((a, b) => (opened.get(a) || 0) - (opened.get(b) || 0));
      const last = all.pop();
      return last && last.matches(HOST) ? last : document.body;
    } catch { return document.body; }          // no :modal here: he stays as before
  }
  // the page may redraw its window, or drop it, with him inside
  const watch = new MutationObserver(() => { if ([...layers].some(n => !n.isConnected)) raise(); });
  function moveTo(home) {
    let moved = false;
    for (const n of layers) if (n.parentNode !== home) { home.append(n); moved = true; }
    if (!moved) return;
    watch.disconnect();
    if (home !== document.body) { watch.observe(home, { childList: true }); if (home.parentNode) watch.observe(home.parentNode, { childList: true }); }
  }
  function raise(home) {
    if (!can || busy) return;
    busy = true;
    // moving or re-showing a layer forgets its scroll and its focus: put them back
    const focus = [...layers].some(n => n.contains(document.activeElement)) ? document.activeElement : null;
    const logs = [...layers].flatMap(n => [...n.querySelectorAll('.ochat-log')]).map(n => [n, n.scrollTop]);
    moveTo(home instanceof Node ? home : host());
    const list = [...layers].filter(n => n.isConnected)
      .sort((a, b) => ORDER.findIndex(c => a.classList.contains(c)) - ORDER.findIndex(c => b.classList.contains(c)));
    for (const n of list) {
      try { if (n.matches(':popover-open')) n.hidePopover(); n.showPopover(); } catch { /* not supported here */ }
    }
    for (const [n, top] of logs) n.scrollTop = top;
    if (focus && document.activeElement !== focus) focus.focus({ preventScroll: true });
    busy = false;
  }
  // the page opened a dialog or a popover of its own: go back on top of it
  if (can) {
    const mine = n => [...layers].includes(n);
    new MutationObserver(list => {
      if (list.some(m => !mine(m.target) && (m.attributeName === 'open' ? m.target.hasAttribute('open') : true))) setTimeout(raise, 0);
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('toggle', e => { if (!mine(e.target) && e.newState === 'open') setTimeout(raise, 0); }, true);
    // showModal() does not always touch the 'open' attribute before paint: wrap it as well
    if (window.HTMLDialogElement) {
      const sm = HTMLDialogElement.prototype.showModal;
      HTMLDialogElement.prototype.showModal = function () { const r = sm.apply(this, arguments); opened.set(this, ++turn); setTimeout(raise, 0); return r; };
      const cl = HTMLDialogElement.prototype.close;
      HTMLDialogElement.prototype.close = function () {
        if ([...layers].some(n => this.contains(n))) raise(document.body);     // out before it hides
        const r = cl.apply(this, arguments); setTimeout(raise, 0); return r;
      };
      document.addEventListener('close', () => raise(), true);                 // closed by the browser itself
    }
  }
  window.OrdisTop = { lift, raise };
})();
