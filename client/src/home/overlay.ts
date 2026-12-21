import { t } from '../i18n';
import { findElement } from '../room/util';

let close: (() => void) | undefined;

/** Closes the open overlay, if there is one. */
export const closeOverlay = () => close?.();

/** Full-screen overlay; a tap anywhere or Escape closes it and gives focus back to `opener`. */
export function openOverlay(opener: HTMLElement, label: string, body: string) {
  closeOverlay();
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', label);
  ov.innerHTML = `<button type="button" class="fab ov-close" aria-label="${t().close}">✕</button><div class="ov-body">${body}</div>`;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeOverlay();
  };
  close = () => {
    ov.remove();
    removeEventListener('keydown', onKey);
    close = undefined;
    opener.focus();
  };
  ov.addEventListener('click', closeOverlay);
  addEventListener('keydown', onKey);
  document.body.append(ov);
  findElement(ov, '.ov-close', HTMLButtonElement).focus();
}
