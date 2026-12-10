/* ORDIS — start him on this page (loaded last by load.js). No chat yet: that is Stage 04B. */
(function () {
  'use strict';
  if (!window.OrdisWidget || !window.OrdisLines || window.ordis) return;
  var base = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '/assets/ordis/';
  try {
    var widget = OrdisWidget.mount({
      master: base + 'img/ordis-blank.webp',
      body: base + 'img/ordis-body.webp',
      flame: base + 'img/ordis-flame.webp',
      page: OrdisLines.keyFor(location.pathname),
      chat: false
    });
    if (window.OrdisSenses) OrdisSenses.attach(widget);
    window.ordis = widget;
  } catch (e) {
    if (window.console) console.warn('ordis', e);
  }
})();
