// Links from content.json to our own site (either address) become same-site
// paths: no new tab, and never the old github.io address in the page.

import test from 'node:test';
import assert from 'node:assert/strict';
import { external, ownPath } from '../assets/js/dom.js';

test('own-site links become same-site paths on both addresses', () => {
  assert.equal(ownPath('https://stathanasiosyouth.github.io/your-voice-matters/'), '/your-voice-matters/');
  assert.equal(ownPath('https://stathanasiosyouthsafaga.social/about/'), '/about/');
  assert.equal(ownPath('https://www.stathanasiosyouthsafaga.social/events/x/?a=1#b'), '/events/x/?a=1#b');
  assert.equal(ownPath('https://STATHANASIOSYOUTH.github.io'), '/');
  assert.equal(ownPath('http://stathanasiosyouth.github.io?x=1'), '/?x=1');
  assert.deepEqual(external('https://stathanasiosyouth.github.io/your-voice-matters/'), { href: '/your-voice-matters/' });
});

test('other links stay external in a new tab', () => {
  for (const href of ['https://www.facebook.com/x', 'https://evil.com/stathanasiosyouth.github.io/', 'https://stathanasiosyouth.github.io.evil.com/', 'https://wa.me/201', 'mailto:a@b.c', '']) {
    assert.equal(ownPath(href), null, href);
  }
  assert.deepEqual(external('https://www.facebook.com/x'), { href: 'https://www.facebook.com/x', target: '_blank', rel: 'noopener' });
});
