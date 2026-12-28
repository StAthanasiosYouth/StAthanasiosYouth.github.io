/*
 * THE SITE WITH NO CONNECTION, for a signed-in member (home and account pages, once the page has settled):
 *   - the service worker is registered (sw.js: the network first, the kept copy only when it fails),
 *   - the home, the account and everything they import are kept, found by reading the files themselves, so a new
 *     module is never forgotten in a list,
 *   - the member's code is kept, a servant's waiting scans are sent, and «servant» reaches the bottom bar.
 */

import { readPass, refreshPass, watchQueue, session, queued } from './store.js';

const CACHE = 'site-v1';            // sw.js has the same name
const AT = 'athanasios.site.kept.v1';
const DAY = 20 * 3600000;
const PASS_FRESH = 6 * 3600000;
const PAGES = ['/index.html', '/account/'];
// what the screens that work offline open by themselves (dynamic imports are not followed)
const MORE = ['/assets/js/attendance/card.js', '/assets/js/attendance/page.js', '/assets/js/attendance/offline.js', '/assets/js/attendance/camera.js', '/assets/js/attendance/save.js',
  '/assets/js/attendance/keep.js', '/assets/css/attendance.css', '/assets/vendor/jsqr.mjs', '/assets/img/logo-256.webp', '/assets/img/logo-128.webp', '/assets/js/icons-brand.js'];

/* the files a file needs: a page's own tags, a module's static imports, a stylesheet's imports and fonts */
function needs(text, url) {
  const path = url.pathname;
  const out = [];
  const take = re => { for (const m of text.matchAll(re)) out.push(m[1]); };
  if (/\.m?js$/.test(path)) take(/^\s*(?:import|export)\b[^'"()]*?['"](\.{1,2}\/[^'"]+)['"]/gm);
  else if (/\.css$/.test(path)) { take(/@import\s+(?:url\()?['"]?([^'")]+)/g); take(/url\(['"]?([^'")]+\.woff2)/g); }
  else { take(/<script[^>]+src="([^"]+)"/g); take(/<link[^>]+rel="(?:stylesheet|modulepreload|preload)"[^>]+href="([^"]+\.(?:css|js|woff2))"/g); }
  return out.map(x => { try { return new URL(x, url); } catch { return null; } }).filter(u => u && u.origin === location.origin && u.pathname.startsWith('/assets/'));
}

async function keepSite() {
  if (!('caches' in window)) return;
  try { if (Date.now() - Number(localStorage.getItem(AT)) < DAY) return; } catch { return; }
  const cache = await caches.open(CACHE);
  const seen = new Set();
  let list = [...PAGES, ...MORE].map(p => new URL(p, location.origin));
  let whole = true;
  while (list.length) {
    const next = [];
    for (let i = 0; i < list.length; i += 6) {
      await Promise.all(list.slice(i, i + 6).map(async url => {
        if (seen.has(url.pathname)) return;
        seen.add(url.pathname);
        try {
          const res = await fetch(url.origin + url.pathname, { cache: 'no-cache', credentials: 'same-origin' });
          if (res.status !== 200) { whole = false; return; }
          await cache.put(url.origin + url.pathname, res.clone());
          if (/\.(?:m?js|css|html)$|\/$/.test(url.pathname)) next.push(...needs(await res.text(), url));
        }
        catch { whole = false; }
      }));
    }
    list = next;
  }
  if (whole) try { localStorage.setItem(AT, String(Date.now())); } catch { /* again next time */ }
}

let kept = false;
export function keepForOffline() {
  if (kept || !session() || document.documentElement.hasAttribute('data-preview')) return;
  kept = true;
  if (queued().length) watchQueue();
  const pass = readPass();
  // closes: kept by a version that didn't know the service's age yet
  if (!pass || pass.closes === undefined || Date.now() - pass.at > PASS_FRESH) refreshPass();
  const saver = navigator.connection && navigator.connection.saveData;
  if ('serviceWorker' in navigator && !saver) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(() => keepSite()).catch(error => console.warn(error));
  }
}
