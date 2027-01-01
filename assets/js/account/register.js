/**
 * «إنشاء حساب جديد» (docs/YOUTH-ACCOUNTS-PLAN.md §6): the form and its review, on the account page. Loaded when someone
 * asks for it; a member who has an account never downloads it. The page's state and parts come from app.js.
 */

import { h } from '../dom.js';
import { validEmail, emailTypo, arDigits, monthNames, dateText, birthDateOf, birthYears } from './model.js';

export function registerViews({ S, card, title, field, errorLine, check, textBtn, support, show, showError, call, turnstileToken, resetCheck, googleBox, viewSignin, viewOtp, viewPassword }) {

  function viewRegister() {
    const F = S.form;
    const errs = S.fieldErrors;
    const phone = h('input', { class: 'field__input', type: 'tel', name: 'phone', id: 'acct-phone', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', value: F.phone });
    const name = h('input', { class: 'field__input', type: 'text', name: 'name', id: 'acct-name', autocomplete: 'name', maxlength: '80', value: F.name });
    const options = (list, chosen, none) => [
      h('option', { value: '' }, none),
      ...list.map(([value, label]) => h('option', { value, selected: String(chosen) === String(value) || null }, label))
    ];
    const day = h('select', { class: 'field__input', id: 'acct-day', name: 'bday-day', autocomplete: 'bday-day', 'aria-label': 'اليوم' },
      ...options(Array.from({ length: 31 }, (_, i) => [i + 1, arDigits(i + 1)]), F.day, 'اليوم'));
    const month = h('select', { class: 'field__input', id: 'acct-month', name: 'bday-month', autocomplete: 'bday-month', 'aria-label': 'الشهر' },
      ...options(monthNames().map((m, i) => [i + 1, m]), F.month, 'الشهر'));
    const year = h('select', { class: 'field__input', id: 'acct-year', name: 'bday-year', autocomplete: 'bday-year', 'aria-label': 'السنة' },
      ...options(birthYears().map(y => [y, arDigits(y)]), F.year, 'السنة'));
    const hp = h('div', { class: 'hp', 'aria-hidden': 'true' }, h('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off' }));

    const needEmail = !validEmail(S.email);
    const address = needEmail ? h('input', {
      class: 'field__input', type: 'email', name: 'email', id: 'acct-reg-email', autocomplete: 'username', inputmode: 'email',
      autocapitalize: 'off', spellcheck: 'false', dir: 'ltr', value: S.email
    }) : null;
    const typo = needEmail || S.google ? null : emailTypo(S.email);
    const form = h('form', { class: 'form', method: 'post', novalidate: true },
      needEmail
        ? field('الإيميل', address, { id: 'email', error: errs.email })
        : h('div', { class: 'acct__email' },
          h('span', { dir: 'ltr', 'data-reg-email': '' }, S.email),
          textBtn('تعديل', () => { S.google = null; viewSignin({ prefill: S.email }); })),
      S.google ? h('p', { class: 'acct__notice', role: 'status', 'data-google-ok': '' }, 'Google أكّد إن الإيميل ده بتاعك، فمش محتاج كود. كمّل بياناتك بس.') : null,
      typo ? h('p', { class: 'acct__notice', role: 'status' }, 'قصدك ', h('span', { dir: 'ltr' }, typo), '؟ ', textBtn('أيوه، صلّحه', () => { S.email = typo; viewRegister(); })) : null,
      errs.email && !needEmail ? h('p', { class: 'field__error', role: 'alert' }, errs.email) : null,
      field('رقم الموبايل', phone, { id: 'phone', error: errs.phone }),
      field('الاسم الثلاثي أو الرباعي', name, { id: 'name', hint: 'يُفضّل كتابة اسمك باللغة العربية لتسهيل البحث عن حسابك والتعرّف عليك.', error: errs.name }),
      h('fieldset', { class: 'acct__dob', 'data-field': 'birthDate' },
        h('legend', { class: 'field__label' }, 'تاريخ الميلاد'),
        h('div', { class: 'acct__dobrow' }, day, month, year),
        h('p', { class: 'field__hint' }, 'التاريخ مش هيتغير بعد إنشاء الحساب، فاكتبه صح.'),
        errs.birthDate ? h('p', { class: 'field__error', role: 'alert' }, errs.birthDate) : null),
      hp,
      errorLine(),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn--primary', type: 'submit' }, 'متابعة')));

    form.addEventListener('submit', event => {
      event.preventDefault();
      Object.assign(F, { phone: phone.value, name: name.value, day: day.value, month: month.value, year: year.value });
      S.hp = hp.querySelector('input').value;
      S.fieldErrors = {};
      S.error = '';
      if (needEmail) {
        S.email = address.value.trim();
        if (!validEmail(S.email)) {
          S.fieldErrors = { email: 'اكتب إيميلك صح.' };
          viewRegister();
          return;
        }
        // the form's own hint: «قصدك …؟» once, with a way to fix it
        if (emailTypo(S.email)) {
          viewRegister();
          return;
        }
      }
      if (!birthDateOf(F.year, F.month, F.day)) {
        S.fieldErrors = { birthDate: 'اختار اليوم والشهر والسنة.' };
        viewRegister();
        return;
      }
      viewConfirm();
    });

    show(card(title('إنشاء حساب جديد'), S.google ? null : googleBox('أو بالإيميل والكود', 'new'), form,
      h('p', { class: 'acct__support' }, 'بنتعامل مع بياناتك حسب ', h('a', { href: '../privacy/#accounts' }, 'سياسة الخصوصية'), '.'),
      textBtn('عندي حساب، سجّل دخول', () => viewSignin({ prefill: validEmail(S.email) ? S.email : '' }), { 'data-have-account': '' }),
      support('محتاج مساعدة؟')), needEmail ? '#acct-reg-email' : errs.phone ? '#acct-phone' : errs.name ? '#acct-name' : '#acct-phone');
  }

  function viewConfirm() {
    const F = S.form;
    const birth = birthDateOf(F.year, F.month, F.day);
    const label = S.google ? 'اعمل حسابي' : 'ابعت كود التحقق';
    const go = h('button', { class: 'btn btn--primary', type: 'button', 'data-send': '' }, label);
    go.addEventListener('click', async () => {
      go.disabled = true;
      go.textContent = S.google ? 'لحظة…' : 'بنبعت…';
      const token = S.google ? '' : await turnstileToken();
      const filled = { phone: F.phone, name: F.name, birthDate: birth, hp: S.hp || '' };
      const reply = S.google
        ? await call('POST', '/v1/account/google', { ...filled, credential: S.google.credential })
        : await call('POST', '/v1/account/register/start', { ...filled, email: S.email, turnstile: token });
      go.disabled = false;
      go.textContent = label;
      resetCheck();
      if (reply.ok && reply.password) {
        S.google = null;
        S.issued = { email: reply.email, password: reply.password, firstName: reply.firstName, lock: reply.lock || null, first: true };
        viewPassword();
        return;
      }
      if (reply.code === 'invalid' && reply.field === 'google') {
        // Google's word lasts an hour: what they wrote stays, the button is pressed again
        S.google = null;
        S.fieldErrors = {};
        S.error = reply.message;
        viewRegister();
        return;
      }
      if (reply.ok) {
        S.pendingId = reply.pendingId;
        S.otp = { kind: 'register', minutes: reply.minutes, wait: reply.resendAfter, testCode: reply.testCode || '' };
        S.error = '';
        viewOtp();
        return;
      }
      if (reply.code === 'invalid' && reply.field) {
        S.fieldErrors = { [reply.field]: reply.message };
        viewRegister();
        return;
      }
      showError([reply.message, reply.hint].filter(Boolean).join(' '));
    });
    const hello = S.google ? null : h('div', { class: 'acct__hellobox', hidden: true });
    if (hello) {
      import('./hello.js').then(m => m.helloFirst(hello, S.email, 'عايز الكود يوصلك بسهولة؟ قبل ما تطلبه:', go.textContent)).catch(() => {});
    }
    show(card(
      title('راجع بياناتك'),
      h('p', { class: 'acct__lead', 'data-confirm': '' }, 'تاريخ ميلادك ' + dateText(birth) + ' ورقمك ', h('span', { dir: 'ltr' }, F.phone), ' — صح؟'),
      h('p', { class: 'field__hint' }, 'تاريخ الميلاد مش هيتغير بعد كده.'),
      S.google ? null : h('p', { class: 'field__hint', 'data-spam-note': '' }, 'هنبعتلك كود من ٦ أرقام على إيميلك. لو مش لاقيه، بص في Spam (الرسائل غير المرغوب فيها).'),
      S.google ? null : h('p', { class: 'acct__notice', 'data-space-note': '' }, h('b', {}, 'اتأكد إن إيميلك فيه مساحة'), ' عشان يستقبل الرسالة. لو مليان، الكود مش هيوصلك.' + (S.config.google ? ' ساعتها دوس «تعديل» واختار «كمّل بحساب Google»، من غير كود.' : '')),
      hello,
      errorLine(),
      S.google ? null : check(),
      h('div', { class: 'actions' }, go, h('button', { class: 'btn', type: 'button', onclick: viewRegister }, 'تعديل')),
      support('محتاج مساعدة؟')
    ));
  }

  return viewRegister;
}
