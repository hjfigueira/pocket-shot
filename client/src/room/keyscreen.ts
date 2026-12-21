import { t } from '../i18n';
import { esc, findElement } from './util';

export interface KeyScreenOptions {
  /** The device's User ID. */
  token: string;
  /** Shown once after the device's rooms started moving to one User ID (ADR 01.08). */
  moved?: boolean;
  onClose?: () => void;
}

/**
 * The full-screen "Your User ID": the ID as text and a warning, with Copy and Close (ADR 03.06). No room code, name
 * or date: the ID is the same in every room. Returns a function that closes it.
 */
export function openKeyScreen(o: KeyScreenOptions): () => void {
  const L = t();
  const el = document.createElement('div');
  el.className = 'keyscreen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'ks-title');
  el.innerHTML = `<div class="ks-body">
<h2 id="ks-title">${esc(L.yourUserId)}</h2>
<p class="ks-id" aria-label="${esc(L.userId)}">${esc(o.token)}</p>
<p class="ks-warn">${esc(L.keyWarn)}</p>
${o.moved ? `<p class="ks-small">${esc(L.idMoved)}</p>` : ''}
<div class="ks-actions"><button type="button" data-a="copy">${L.copy}</button><button type="button" class="ks-close" data-a="close">${L.close}</button></div>
<p class="ks-status" role="status"></p>
</div>`;

  const idText = findElement(el, '.ks-id', HTMLParagraphElement);
  const status = findElement(el, '.ks-status', HTMLParagraphElement);
  let statusTimer: number | undefined;
  // the clipboard API exists only on secure pages (not plain http on a LAN) and may be refused: selecting the ID
  // then lets the user copy it by hand
  const selectId = () => getSelection()?.selectAllChildren(idText);
  const copy = async () => {
    if (!isSecureContext) {
      selectId();
      return;
    }
    try {
      await navigator.clipboard.writeText(o.token);
    } catch {
      selectId();
      return;
    }
    // the room toast is hidden behind this screen, so the confirmation is shown here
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
  addEventListener('keydown', onKey);
  document.body.append(el);
  closeButton.focus();
  return close;
}
