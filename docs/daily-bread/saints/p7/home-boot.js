// P7 step A: loaded only by the study server on /?p7=home — waits for the home to be built, then adds the proposed
// «كنيستنا» parts (home-inject.js). #church scrolls to the new section.
import { inject } from './home-inject.js';
const wait = setInterval(() => {
  if (!document.querySelector('.s2-sugg__track') || document.getElementById('p7c')) return;
  clearInterval(wait); inject(document);
  if (location.hash === '#church') setTimeout(() => document.getElementById('p7c').scrollIntoView({ block: 'center' }), 300);
}, 150);
