/*
 * The download itself: the newest version the Worker gives out (worker/src/app/android.js, GET /v1/app/latest), and the
 * page's own code and link for a friend.
 */

const API = 'https://athanasios-api.menazak-lab.workers.dev';
const digits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]).replace('.', '٫');

/* old phones only take the 32-bit file; every other one takes arm64 */
async function abi() {
  try {
    const { bitness } = await navigator.userAgentData.getHighEntropyValues(['bitness']);
    return bitness === '32' ? 'armeabi-v7a' : 'arm64-v8a';
  } catch { return /armv7|armv8l/i.test(navigator.userAgent + navigator.platform) ? 'armeabi-v7a' : 'arm64-v8a'; }
}

export async function download() {
  const buttons = [...document.querySelectorAll('[data-get]')], said = document.querySelector('[data-said]'), box = said.parentElement, how = box.querySelector('a');
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
  let state = 'wait', gone;

  // the answer stands where the visitor is: nobody is taken to another place of the page
  const tell = (words, steps) => { said.textContent = words; how.hidden = !steps; box.classList.add('on'); clearTimeout(gone); gone = setTimeout(() => box.classList.remove('on'), steps ? 14000 : 6000); };
  how.addEventListener('click', () => box.classList.remove('on'));

  buttons.forEach(a => a.addEventListener('click', e => {
    if (state === 'ready') { tell('الملف بينزل. افتحه من الإشعارات لما يخلص.', true); return; }
    e.preventDefault();
    tell(iphone ? 'النسخة دي للأندرويد. على الآيفون الموقع شغال معاك زي ما هو.'
      : state === 'none' ? 'النسخة لسه بتتجهز، وهتنزل هنا أول ما تبقى جاهزة.'
      : state === 'wait' ? 'لحظة، بنجيب آخر نسخة.' : 'مقدرناش نوصل للنسخة. اتأكد من النت وجرّب تاني.');
    if (state === 'failed') look();
  }));

  async function look() {
    state = 'wait';
    try {
      const res = await fetch(`${API}/v1/app/latest`), got = await res.json(), m = got.data || got;
      const file = m.files && (m.files[await abi()] || m.files['arm64-v8a']);
      if (!m.code || !file) { state = 'none'; return; }
      if (iphone) return;
      state = 'ready';
      buttons.forEach(a => { a.href = `${API}/app/android/${encodeURIComponent(file.file)}`; });
      document.querySelectorAll('[data-meta]').forEach(p => {
        p.textContent = `نسخة ${digits(m.name)}، ${digits(Math.round(file.size / 1e6))} ميجا، للأندرويد ٨٫١ أو أحدث، ومجاني`;
      });
    } catch { state = 'failed'; }
  }
  look();
}

export async function sharing() {
  const url = document.querySelector('link[rel="canonical"]').href, button = document.querySelector('[data-share]'), label = button.querySelector('span');
  button.addEventListener('click', async () => {
    if (navigator.share) { try { await navigator.share({ title: document.title, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); label.textContent = 'اللينك اتنسخ'; }
    catch { label.textContent = url; }
    setTimeout(() => { label.textContent = 'ابعت اللينك'; }, 2600);
  });

  const { default: qrcode } = await import('../../vendor/qrcode.mjs');
  const qr = qrcode(0, 'M');
  qr.addData(url); qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  document.querySelector('[data-qr]').innerHTML = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
}
