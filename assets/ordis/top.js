/* Ordis stays above EVERYTHING, even the site's modal dialogs (guides, tours), which live in the
   browser's top layer where no z-index reaches. Each Ordis layer becomes a manual popover (also in
   the top layer); whenever the page opens a dialog or popover, Ordis's layers are lifted again so
   they end up above it. Order: effects canvas, Ordis, bubble, chat. */
(function () {
  const ORDER = ['ofx', 'ow', 'ofx-bubble', 'oc'];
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
  function raise() {
    if (!can || busy) return;
    busy = true;
    const list = [...layers].filter(n => n.isConnected)
      .sort((a, b) => ORDER.findIndex(c => a.classList.contains(c)) - ORDER.findIndex(c => b.classList.contains(c)));
    for (const n of list) {
      try { if (n.matches(':popover-open')) n.hidePopover(); n.showPopover(); } catch { /* not supported here */ }
    }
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
      HTMLDialogElement.prototype.showModal = function () { const r = sm.apply(this, arguments); setTimeout(raise, 0); return r; };
    }
  }
  window.OrdisTop = { lift, raise };
})();
