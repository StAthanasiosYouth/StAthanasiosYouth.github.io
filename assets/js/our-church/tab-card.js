/*
 * «اعرف أكتر عن كنيستنا» in the «كنيستنا» tab of «خبزنا اليومي» (P7, approved shot 08-tab; DECISIONS-2026-11-25 §4):
 * a calm card under «مناسباتنا الجاية» that opens «حول كنيستنا». Only while OUR_CHURCH = 1 (state.js); its look is
 * in bread.css («P7 — OUR CHURCH»). Called by assets/js/bread/page.js after each render of the tab.
 */
import { churchState } from './state.js';
import { iconSvg } from '../icons.js';

const ROOT = new URL('../../../', import.meta.url).href;

export async function placeTabCard(app) {
  const st = await churchState();
  if (!st.church) return;
  const main = app.querySelector('main.ch');
  if (!main || main.querySelector('.oc-more')) return;
  const a = document.createElement('a');
  a.className = 'oc-more';
  a.href = ROOT + 'our-church/';
  a.innerHTML = `<img class="oc-more__pic" src="${ROOT}media/2026/img-7e55bbcd.webp" alt="" loading="lazy">
    <span class="oc-more__w"><small>${iconSvg('church')}حول كنيستنا</small><b>تعرّف على كنيستنا</b><small>تاريخها منذ الكنيسة الخشبية الأولى، وآباؤها الرعاة، وفيلم «حكاية أب» عن الأنبا ثاؤفيلس</small></span>
    <span class="oc-more__go" aria-hidden="true">‹</span>`;
  const next = main.querySelector('.ch-next');
  if (next) next.after(a); else main.append(a);
}
