/**
 * «كمّل بحساب Google» on the account page (API: worker/src/account/google.js). Loaded only when a screen with the
 * button is about to show, so a member who is signed in never asks Google for anything.
 *
 * The button is the site's own, with Google's mark as Google draws it. Google opens its own window over the page; what
 * comes back is a short-lived token the Worker checks with Google. It is kept in memory only, while the form is filled.
 */

import { h } from '../dom.js';

const SRC = 'https://accounts.google.com/gsi/client';
const SVG = 'http://www.w3.org/2000/svg';
/* Google's «G»: its four colours and its shape are never changed */
const MARK = [
  ['#EA4335', 'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'],
  ['#4285F4', 'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'],
  ['#FBBC05', 'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'],
  ['#34A853', 'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z']
];

let loading = null;

/* ---------- the account page's parts (kit: app.js) ---------- */

/* the button, or where to open the page instead; rejects when Google can't be reached */
export async function fillBox(kit, box, or, mode) {
  const forgot = mode === true;
  const { S, showError } = kit;
  const fill = (...kids) => {
    box.replaceChildren(...kids.filter(Boolean), h('p', { class: 'acct__or', 'aria-hidden': 'true' }, or));
    box.hidden = false;
  };
  if (insideApp()) {
    fill(h('p', { class: 'acct__notice', 'data-google-app': '' }, 'عايز تكمّل بحساب Google؟ افتح الصفحة دي من Chrome أو Safari، لأن Google مش بيشتغل من جوه التطبيق ده.'));
    return;
  }
  const onToken = credential => withGoogle(kit, credential, forgot);
  const button = googleButton(await loadGoogle(), S.config.google, { onToken, onError: showError });
  fill(mode === 'new' ? twoWays() : null, button, h('p', { class: 'field__hint' }, 'Google بيأكد إيميلك، فمش محتاج كود.'));
}

/* a new account: which way to take, in plain words, and what people ask about it (owner: few are at home with this) */
function twoWays() {
  const ask = (q, a) => [h('dt', {}, q), h('dd', {}, a)];
  return h('div', { class: 'acct__how', 'data-two-ways': '' },
    h('p', { class: 'acct__how-t' }, 'اختار طريقة واحدة:'),
    h('ol', { class: 'acct__how-l' },
      h('li', {}, h('b', {}, 'معاك Gmail؟ '), 'دوس «كمّل بحساب Google» واختار إيميلك. دي الأسهل، ومن غير كود.'),
      h('li', {}, h('b', {}, 'مش عايز تستخدم Google؟ '), 'اكتب بياناتك تحت، وهنبعتلك كود على إيميلك.')),
    h('details', { class: 'acct__ask' }, h('summary', {}, 'عندك سؤال؟'),
      h('dl', {},
        ask('هتشوفوا باسورد Google بتاعي؟', 'لأ. ولا بنقرا رسايلك. Google بيقولنا اسمك وإيميلك بس.'),
        ask('هدخل بأنهي باسورد؟', 'الموقع هيعملك باسورد ويوريهولك. احفظه. ولو اخترت Google، تقدر كمان تدخل بنفس الزرار من غير باسورد.'),
        ask('الكود ما وصلش؟', 'بص في Spam، واتأكد إن إيميلك فيه مساحة. أو دوس «كمّل بحساب Google»، ومش هتحتاج كود.'),
        ask('نسيت الباسورد؟', 'من صفحة الدخول دوس «نسيت الباسورد؟» وهتاخد واحد جديد.'))));
}

/* Google's word on whose address it is: an account → straight in; none → the rest of the form */
async function withGoogle({ S, call, showError, signedIn, deviceId, viewForgot, openRegister }, credential, forgot) {
  const reply = await call('POST', '/v1/account/google', forgot ? { credential, check: true } : { credential, shared: S.shared, device: deviceId() });
  if (!reply.ok) {
    showError(reply.message || 'حصلت مشكلة. جرّب تاني.');
    return;
  }
  if (reply.session) {
    await signedIn(reply, reply.account.email, '');
    return;
  }
  if (forgot && !reply.exists) {
    showError('مفيش حساب بالإيميل ده. اختار الإيميل اللي عملت بيه حسابك.');
    return;
  }
  S.google = { credential, email: reply.email };
  if (forgot) {
    viewForgot(reply.email);
    return;
  }
  // the name Google has is often short or in Latin letters: a start, to complete or to write again
  if (!S.form.name) S.form.name = reply.name || '';
  openRegister(reply.email);
}

/* «نسيت الباسورد» once Google said it's them: a new password with one press, no message */
export function resetView({ S, call, card, title, errorLine, textBtn, support, show, showError, viewSignin, viewForgot, viewPassword }) {
  const go = h('button', { class: 'btn btn--primary', type: 'button', 'data-google-reset': '' }, 'اعملي باسورد جديد');
  go.addEventListener('click', async () => {
    go.disabled = true;
    const reply = await call('POST', '/v1/account/google', { credential: S.google.credential, reset: true });
    S.google = null;
    if (reply.ok && reply.password) {
      S.issued = { email: reply.email, password: reply.password, firstName: reply.firstName, lock: null, first: false };
      viewPassword();
      return;
    }
    viewForgot();
    showError(reply.message || 'حصلت مشكلة. جرّب تاني.');
  });
  show(card(
    title('نسيت الباسورد؟'),
    h('p', { class: 'acct__lead' }, 'Google أكّد إن ', h('span', { dir: 'ltr' }, S.email), ' بتاعك، فمش محتاج كود. الموقع هيعملك باسورد جديد، والقديم هيقف.'),
    errorLine(),
    h('div', { class: 'actions' }, go),
    textBtn('ارجع لتسجيل الدخول', () => viewSignin()),
    support()
  ));
}

/* ---------- Google's side ---------- */

/* a page opened inside Facebook, Instagram… : Google refuses to sign in there */
const insideApp = (ua = navigator.userAgent) => /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview|Snapchat|; wv\)/i.test(ua);

/* Google's script, ahead of the press: a window opened after a wait is blocked as a pop-up. Rejects when unreachable */
function loadGoogle() {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SRC;
      s.async = true;
      s.onload = () => (window.google && window.google.accounts && window.google.accounts.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error('gsi')));
      s.onerror = () => { loading = null; s.remove(); reject(new Error('gsi')); };
      document.head.append(s);
    });
  }
  return loading;
}

function mark() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  for (const [fill, d] of MARK) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('fill', fill);
    p.setAttribute('d', d);
    svg.append(p);
  }
  return h('span', { class: 'acct__gmark' }, svg);
}

/* the button: onToken(token) after Google's yes (waited for), onError(words) when its window can't open */
function googleButton(oauth2, clientId, { onToken, onError }) {
  const words = h('span', {}, 'كمّل بحساب Google');
  const button = h('button', { type: 'button', class: 'btn acct__gbtn', 'data-google-go': '' }, mark(), words);
  const busy = on => {
    button.disabled = on;
    words.textContent = on ? 'لحظة…' : 'كمّل بحساب Google';
  };
  const client = oauth2.initTokenClient({
    client_id: clientId,
    scope: 'openid email profile',
    callback: async reply => {
      if (!reply || !reply.access_token) return;
      busy(true);
      try { await onToken(reply.access_token); }
      finally { busy(false); }
    },
    // closing Google's window is a choice, not a fault
    error_callback: e => { if (e && e.type === 'popup_failed_to_open') onError('المتصفح منع شباك Google. اسمح بالنوافذ المنبثقة وجرّب تاني.'); }
  });
  button.addEventListener('click', () => {
    onError('');
    client.requestAccessToken({ prompt: 'select_account' });
  });
  return button;
}
