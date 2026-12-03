/*
 * «حول كنيستنا» — is the page open (OUR_CHURCH), is the film on (FILMS + published)? GET /v1/films/state on the Worker,
 * once per page load (the Worker caches it 60 s). When the Worker cannot be reached, a device that already saw the page
 * open keeps it (offline / a slow line); the film then waits (its files are on the Worker anyway).
 * Also used by the home (assets/js/our-church/home.js) and the «كنيستنا» tab of «خبزنا اليومي».
 */
import { bookApiUrl } from '../page/book-config.js';

export const ON_KEY = 'church.on';
const WAIT_MS = 5000;
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

let memo = null;
export function churchState() {
  if (memo) return memo;
  memo = (async () => {
    const api = bookApiUrl();
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), WAIT_MS);
    try {
      const r = await fetch(api + '/v1/films/state', { credentials: 'omit', signal: ctl.signal });
      const b = await r.json();
      if (!r.ok || typeof b.church !== 'boolean') throw new Error('state');
      set(ON_KEY, b.church ? '1' : '0');
      // bread: the home's «خبزنا اليومي» slide and card ({ slide, card }) while that section is open, else null
      return { api, church: b.church, films: !!b.films, list: Array.isArray(b.list) ? b.list : [], bread: b.bread && typeof b.bread === 'object' ? b.bread : null };
    }
    catch {
<<<<<<< HEAD
      // the local preview (tools/serve.mjs) cannot reach the Worker: the page shows as open there, never on the site
      const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
      return { api, church: local || get(ON_KEY) === '1', films: false, list: [], offline: true };
=======
      return { api, church: get(ON_KEY) === '1', films: false, list: [], bread: null, offline: true };
>>>>>>> origin/main
    }
    finally { clearTimeout(t); }
  })();
  return memo;
}
