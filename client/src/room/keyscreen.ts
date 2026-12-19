import { t, formatDate } from '../i18n';
import { esc, findElement } from './util';

export interface KeyScreenOptions {
  code: string;
  name: string;
  token: string;
  /** When the key was made; left out when the device does not know it yet. */
  createdAt?: number;
  /** A key a narrator made for a player: shown once, with a hint instead of "don't share". */
  issued?: boolean;
  /** A key just made by recovering with a typed User ID: says the old one no longer works. */
  recovered?: boolean;
}

/**
 * The full-screen recovery key: room code, name, the User ID as text, key date and a warning, with Copy and Close
 * (ADR 03.06). Returns a function that closes it.
 */
export function openKeyScreen(o: KeyScreenOptions): () => void {
  const L = t();
  const el = document.createElement('div');
  el.className = 'keyscreen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'ks-title');
  const warning = o.issued
    ? `<p class="ks-warn">${esc(L.issuedHint(o.name))}</p><p class="ks-small">${esc(L.issuedOnce)}</p>`
    : `<p class="ks-warn">${esc(L.keyWarn)}</p>${o.recovered ? `<p class="ks-small">${esc(L.keyRecovered)}</p>` : ''}`;
  el.innerHTML = `<div class="ks-body">
<h2 id="ks-title">${esc(o.issued ? L.issuedTitle(o.name) : L.yourRecoveryKey)}</h2>
<p class="ks-code">${esc(o.code)}</p>
<p class="ks-name">${esc(o.name)}</p>
<p class="ks-id" aria-label="${esc(L.userId)}">${esc(o.token)}</p>
${o.createdAt ? `<p class="ks-date">${esc(L.keyCreated(formatDate(o.createdAt)))}</p>` : ''}
${warning}
<p class="ks-small">${esc(L.keyHolder(o.name))}</p>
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
  };
  findElement(el, '[data-a=copy]', HTMLButtonElement).addEventListener('click', () => void copy());
  const closeButton = findElement(el, '[data-a=close]', HTMLButtonElement);
  closeButton.addEventListener('click', close);
  addEventListener('keydown', onKey);
  document.body.append(el);
  closeButton.focus();
  return close;
}
