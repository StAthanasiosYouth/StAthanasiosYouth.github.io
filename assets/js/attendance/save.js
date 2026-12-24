/* ATTENDANCE: the member's code as a picture kept on the phone: their name, the code, the family's name. */

import { qrSvg } from './qr.js';
import { linkOf } from './store.js';

const ROOT = new URL('../../../', import.meta.url);

const load = src => new Promise((done, fail) => {
  const img = new Image();
  img.onload = () => done(img);
  img.onerror = fail;
  img.src = src;
});
const asData = blob => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result));
  r.onerror = fail;
  r.readAsDataURL(blob);
});

export async function pictureOf(pass) {
  const logo = await fetch(new URL('assets/img/logo-256.webp', ROOT)).then(r => r.blob()).then(asData);
  const url = URL.createObjectURL(new Blob([qrSvg(linkOf(pass.code), { logo }).replace('<svg ', '<svg width="1000" height="1000" ')], { type: 'image/svg+xml' }));
  try {
    const [code] = await Promise.all([load(url), document.fonts ? document.fonts.load('700 64px Cairo', pass.name).catch(() => {}) : null]);
    const W = 1080, H = 1440;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');
    const back = c.createLinearGradient(0, 0, W * 0.3, H);
    back.addColorStop(0, '#0f3a6b');
    back.addColorStop(0.6, '#071a35');
    back.addColorStop(1, '#04101f');
    c.fillStyle = back;
    c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W / 2, 0, 0, W / 2, 0, W * 0.8);
    glow.addColorStop(0, 'rgba(215,170,80,.34)');
    glow.addColorStop(1, 'rgba(215,170,80,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
    const box = (x, y, s, r, fill) => { c.beginPath(); c.roundRect(x, y, s, s, r); c.fillStyle = fill; c.fill(); };
    const gold = c.createLinearGradient(110, 270, 970, 1130);
    gold.addColorStop(0, '#fbe7b4');
    gold.addColorStop(0.4, '#c08c34');
    gold.addColorStop(0.65, '#f6dda0');
    gold.addColorStop(1, '#8c6423');
    box(106, 276, 868, 84, gold);
    box(122, 292, 836, 70, '#fff');
    c.drawImage(code, 134, 304, 812, 812);
    c.textAlign = 'center';
    c.direction = 'rtl';
    c.fillStyle = '#f2d28b';
    let size = 68;
    do { c.font = `700 ${size}px Cairo, sans-serif`; size -= 4; } while (c.measureText(pass.name).width > W - 140 && size > 34);
    c.fillText(pass.name, W / 2, 190);
    c.fillStyle = '#dbe5f2';
    c.font = '600 38px Cairo, sans-serif';
    c.fillText('وريه للخادم وإنت داخل الاجتماع أو وإنت خارج', W / 2, 1238);
    c.fillStyle = '#f2d28b';
    c.font = '700 36px Cairo, sans-serif';
    c.fillText('أسرة البابا أثناسيوس', W / 2, 1330);
    return await new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('no picture'))), 'image/png'));
  }
  finally {
    URL.revokeObjectURL(url);
  }
}

/* an iPhone saves a picture to «الصور» only from its share sheet; elsewhere it downloads. → 'saved' | 'shared' | '' (they closed it) */
export async function savePicture(pass) {
  const file = new File([await pictureOf(pass)], 'كود حضوري.png', { type: 'image/png' });
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (apple && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    }
    catch (error) {
      if (error && error.name === 'AbortError') return '';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}
