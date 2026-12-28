/**
 * YOUTH ACCOUNT: the first-time walkthrough (loaded only when it shows). Since Stage 02 it is the site's own guide
 * (guide/guides/account.js), with the person's name and photo: the same look, steps, swipe and soft close as every
 * other guide. Its seen-state stays on the server (onDone → POST /v1/account/onboarded), so it shows once on every
 * device; it reopens from «الدعم الفني» ← «إزاي تستخدم حسابك» and the account home's «شرح حسابي».
 */

const HINT = 'الشرح ده هتلاقيه دايمًا في آخر صفحة حسابك، تتفرّج عليه تاني وقت ما تحب.';

/* person: { firstName, photo }. onDone runs once, however it closes */
export async function openTour(person, { guest = false, lock = null, onDone = null, manual = false } = {}) {
  const { openGuide } = await import('../guide/engine.js');
  // the dialog is tagged for the page's own tests and styles ([data-tour], its buttons)
  const tag = () => {
    const d = document.querySelector('dialog.gd[data-guide="account"]');
    if (!d || d.hasAttribute('data-tour')) return;
    d.setAttribute('data-tour', '');
    d.setAttribute('aria-label', 'إزاي تستخدم حسابك');
    d.querySelector('.gd__skip')?.setAttribute('data-tour-skip', '');
    d.querySelector('.gd__btn--next')?.setAttribute('data-tour-next', '');
    d.querySelector('.gd__btn--back')?.setAttribute('data-tour-back', '');
  };
  let done = false;
  return openGuide('account', {
    manual,
    ctx: { person: person || {}, guest, lock },
    hint: HINT,
    onStep: tag,
    onDone: () => { if (!done) { done = true; if (onDone) onDone(); } }
  });
}
