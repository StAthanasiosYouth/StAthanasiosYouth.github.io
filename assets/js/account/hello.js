/**
 * «فعّل وصول رسايلنا» (owner, 2027-01-01): the member writes to the service once, from the address on their account;
 * Gmail trusts an address its owner has written to. A help, not a promise, and nothing here waits on it. The message
 * opens in their own mail: the site sends nothing and sees nothing. A computer seldom has a mail program, so a Gmail
 * address opens Gmail's own page there, in that account.
 */
const SERVICE_MAIL = 'athanasius.youth.safaga@gmail.com';   // worker/src/notify/gmail.js SENDER
export function helloProps(email, ua = navigator.userAgent) {
  const subject = 'تفعيل وصول رسايل الأسرة';
  const text = 'سلام، أنا مشترك في موقع أسرة البابا أثناسيوس وعايز رسايلكم توصلني على الإيميل ده.';
  const gmailPage = /@(gmail|googlemail)\.com$/i.test(email) && /Windows|Macintosh|X11|CrOS/.test(ua) && !/Mobile|Android/.test(ua);
  const q = encodeURIComponent;
  return {
    href: gmailPage
      ? 'https://mail.google.com/mail/?authuser=' + q(email) + '&view=cm&fs=1&to=' + q(SERVICE_MAIL) + '&su=' + q(subject) + '&body=' + q(text)
      : 'mailto:' + SERVICE_MAIL + '?subject=' + q(subject) + '&body=' + q(text),
    ...(gmailPage ? { target: '_blank', rel: 'noopener' } : {}),
    'data-mail-hello': ''
  };
}
export const HELLO = { title: 'فعّل وصول رسايلنا', sub: 'ابعتلنا الرسالة الجاهزة من إيميلك اللي سجّلت بيه. ده بيساعد رسايلنا توصلك ومتروحش Spam' };

/*
 * The same message for someone who takes the code (owner, 2027-01-01): offered before the code is sent, and again on
 * the code's screen for the next one. box: where it goes; title: what it is for; again: the button to press after it.
 * Plain numbered steps: many members don't know what Spam is, or what a mail program will do (owner).
 */
export async function helloFirst(box, email, title, again) {
  const { h } = await import('../dom.js');
  const done = h('p', { class: 'acct__notice', role: 'status' });
  const link = h('a', { class: 'btn acct__hello', ...helloProps(email) }, 'ابعتلنا رسالة من إيميلك');
  link.addEventListener('click', () => { done.textContent = 'بعتّ الرسالة؟ دوس دلوقتي «' + again + '».'; });
  box.append(
    h('p', { class: 'acct__how-t' }, title),
    h('ol', { class: 'acct__how-l' },
      h('li', {}, 'دوس «ابعتلنا رسالة من إيميلك». هتلاقي الرسالة مكتوبة جاهزة، دوس إرسال بس.'),
      h('li', {}, 'ارجع للصفحة دي ودوس «' + again + '».')),
    link, done,
    h('p', { class: 'field__hint' }, 'فايدتها إيه؟ لما تبعتلنا مرة، إيميلك بيعرفنا، وده بيساعد رسايلنا توصلك على طول. ابعتها من ' , h('span', { dir: 'ltr' }, email), '. ولو مش عايز، كمّل من غيرها.'));
  box.hidden = false;
}
