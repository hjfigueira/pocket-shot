import { t } from '../i18n';
import { copyText, esc, findElement } from './util';

export interface KeyScreenOptions {
  /** The device's User ID. */
  token: string;
  /** Shown once after the device's rooms started moving to one User ID (ADR 01.08). */
  moved?: boolean;
  /** Shown on the way into a room, so its button goes on to the room. */
  entering?: boolean;
  onClose?: () => void;
}

/**
 * The "Your User ID" popup: the ID as text and a warning, with Copy and Close (ADR 03.06). No room code, name
 * or date: the ID is the same in every room. Returns a function that closes it.
 */
export function openKeyScreen(o: KeyScreenOptions): () => void {
  const L = t();
  const el = document.createElement('div');
  // on the way in, the room stays out of sight until the ID was seen
  el.className = o.entering ? 'keyscreen entering-room' : 'keyscreen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'ks-title');
  el.innerHTML = `<div class="ks-body">
<h2 id="ks-title">${esc(L.yourUserId)}</h2>
<p class="ks-id" aria-label="${esc(L.userId)}">${esc(o.token)}</p>
<p class="ks-warn">${esc(L.keyWarn)}</p>
${o.moved ? `<p class="ks-small">${esc(L.idMoved)}</p>` : ''}
<div class="ks-actions"><button type="button" data-a="copy">${L.copy}</button><button type="button" class="ks-close" data-a="close">${o.entering ? L.goToRoom : L.close}</button></div>
<p class="ks-status" role="status"></p>
</div>`;

  const idText = findElement(el, '.ks-id', HTMLParagraphElement);
  const status = findElement(el, '.ks-status', HTMLParagraphElement);
  let statusTimer: number | undefined;
  const copy = async () => {
    if (!(await copyText(o.token))) {
      // selected, so that the user can copy it by hand
      getSelection()?.selectAllChildren(idText);
      return;
    }
    // the room toast is behind this popup, so the confirmation is shown here
    status.textContent = L.idCopied;
    clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => (status.textContent = ''), 3500);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const close = () => {
    clearTimeout(statusTimer);
    el.remove();
    removeEventListener('keydown', onKey);
    o.onClose?.();
  };
  findElement(el, '[data-a=copy]', HTMLButtonElement).addEventListener('click', () => void copy());
  const closeButton = findElement(el, '[data-a=close]', HTMLButtonElement);
  closeButton.addEventListener('click', close);
  // on the way in, a stray tap must not dismiss an ID that was not saved yet
  if (!o.entering) {
    el.addEventListener('click', (e) => {
      if (e.target === el) close();
    });
  }
  addEventListener('keydown', onKey);
  document.body.append(el);
  closeButton.focus();
  return close;
}
