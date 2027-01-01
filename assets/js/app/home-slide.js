/*
 * The Android app's card among the home's Suggestions (owner, 2027-01-01): the cover (tools/build-app-slide.mjs), a line,
 * and the way to /app/. Its place is the admin's (slide.js); before anything was chosen: after the church's, before the featured.
 * Called by assets/js/home.js startHome() after the church's card and the bread's are in.
 */
import { h } from '../dom.js';
import { ownSlide, slideOn } from '../slide.js';

const ROOT = new URL('../../../', import.meta.url).href;
const IMG = ROOT + 'assets/img/app/home-slide-';

export function placeSlide(main) {
  const track = main.querySelector('.s2-sugg__track');
  if (slideOn('app') === false || !main.isConnected || !track || track.querySelector('.app-slide')) return;
  const s = ownSlide({ key: 'app', cls: 'app-slide', title: 'أسرتك بقت تطبيق', text: 'إشعارات وهو مقفول، وكود حضورك من غير نت.', cta: 'شوف التطبيق وحمّله', href: ROOT + 'app/',
    img: IMG + '1280.webp', srcset: `${IMG}640.webp 640w, ${IMG}1280.webp 1280w, ${IMG}1600.webp 1600w`, alt: 'تطبيق أسرة البابا أثناسيوس على الموبايل',
    art: h('img', { class: 'app-slide__icon', src: ROOT + 'assets/img/icon-192.png', alt: '', width: 64, height: 64 }) });
  const first = [...track.children].find(x => x.dataset.kind === 'featured' || x.dataset.kind === 'service');
  if (first) first.before(s); else track.append(s);
}
