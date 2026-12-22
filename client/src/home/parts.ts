import { t, getLang, type Lang } from '../i18n';

/** Pieces that more than one part of the home screen (or the room menu) uses. */

export const langSwitch = () =>
  `<div class="lang" role="group" aria-label="${t().language}">${(['pt', 'en'] as Lang[])
    .map((l) => `<button type="button" data-lang="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`)
    .join('')}</div>`;

let toastTimer: number | undefined;

/** A quick notice on top of the screen: black background, gone by itself. */
export function homeToast(msg: string) {
  let el = document.querySelector<HTMLElement>('.home-toast');
  if (!el) {
    el = document.createElement('p');
    el.className = 'home-toast';
    el.setAttribute('role', 'alert');
    document.body.append(el);
  }
  const toast = el;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3500);
}

/** Stops a quick notice: entering a room ends it. */
export function hideHomeToast() {
  clearTimeout(toastTimer);
  document.querySelector('.home-toast')?.classList.remove('show');
}
