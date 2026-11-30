/**
 * «صوتك يهمنا»: the seven types' icons and the heart, shared by the page (assets/js/voice/page.js)
 * and the home scene (assets/js/xp/voice.js). Gold line icons with a soft fill (.duo) and small
 * living parts (.rays, .drop, .dot, .beat, .flame, .twinkle, .piece) animated by the CSS.
 * Trusted static markup only.
 */

export const ICONS = {
  suggestion:
    '<path class="duo" d="M12 3a6 6 0 0 0-3.6 10.8c.75.56 1.1 1.35 1.1 2.2v1h5v-1c0-.85.35-1.64 1.1-2.2A6 6 0 0 0 12 3Z"/>' +
    '<path d="M10 20.5h4"/><path d="M10.5 11.5 12 13l1.5-1.5"/>' +
    '<g class="rays"><path d="M2.5 9H4"/><path d="M20 9h1.5"/><path d="M4.9 3.4l1 1"/><path d="M19.1 3.4l-1 1"/></g>',
  complaint:
    '<path class="duo" d="M7 14.5A4 4 0 0 1 8 6.6A5 5 0 0 1 17 7.2A3.7 3.7 0 0 1 17.5 14.5Z"/>' +
    '<path class="drop" d="M8.5 17.5l-.8 2.2"/><path class="drop d2" d="M12.5 17.5l-.8 2.2"/><path class="drop d3" d="M16.5 17.5l-.8 2.2"/>',
  contact:
    '<path class="duo" d="M6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-8A2.5 2.5 0 0 1 6.5 3Z"/>' +
    '<circle class="dot" cx="8.5" cy="9.5" r="1.15"/><circle class="dot d1" cx="12" cy="9.5" r="1.15"/><circle class="dot d2" cx="15.5" cy="9.5" r="1.15"/>',
  followup:
    '<circle class="duo" cx="9" cy="7.5" r="3.5"/><path d="M2.5 20.5a6.5 6.5 0 0 1 10.6-5"/>' +
    '<path class="duo beat" d="M17.5 21s-4-2.4-4-5.1a2.1 2.1 0 0 1 4-1 2.1 2.1 0 0 1 4 1c0 2.7-4 5.1-4 5.1Z"/>',
  prayer:
    '<path d="M6.5 21h11"/><rect class="duo" x="9.5" y="12" width="5" height="9" rx="1"/><path d="M12 10.6V12"/>' +
    '<path class="duo flame" d="M12 3c1.8 2.2 2.6 3.6 2.6 5a2.6 2.6 0 0 1-5.2 0c0-1.4.8-2.8 2.6-5Z"/>' +
    '<g class="rays"><path d="M5 8h1.5"/><path d="M17.5 8H19"/><path d="M6.6 3.4l1 1"/><path d="M17.4 3.4l-1 1"/></g>',
  positive:
    '<path class="duo" d="M11 3c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6Z"/>' +
    '<path class="duo twinkle" d="M18.5 14c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5Z"/>' +
    '<g class="twinkle d4"><path d="M5.5 16.5v3"/><path d="M4 18h3"/></g>',
  participate:
    '<path class="duo piece" d="M5.5 7.5h3.5a2 2 0 1 1 4 0h3.5v3.5a2 2 0 1 1 0 4v3.5h-3.5a2 2 0 1 0-4 0h-3.5v-3.5a2 2 0 1 0 0-4Z"/>'
};

export const HEART = '<path d="M12 21s-7.2-4.45-9.55-8.6C.45 8.86 2.2 4.5 6.45 4.5c2.27 0 4.03 1.24 5.55 3.1 1.52-1.86 3.28-3.1 5.55-3.1 4.25 0 6 4.36 4 7.9C19.2 16.55 12 21 12 21Z"/>';
