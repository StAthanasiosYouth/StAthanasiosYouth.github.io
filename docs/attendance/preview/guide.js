/* The real guide player on the real guides: ?g=<key>&n=<step>&servant=1 */
import { openGuide } from '../../../assets/js/guide/engine.js';
const q = new URLSearchParams(location.search);
openGuide(q.get('g'), { manual: true, ctx: { person: { firstName: 'كيرلس' }, servant: q.has('servant') } });
const go = left => setTimeout(() => {
  const next = document.querySelector('.gd__btn--next');
  if (left && next) { next.click(); go(left - 1); } else document.body.dataset.ready = '1';
}, 900);
go(Number(q.get('n') || 0));
