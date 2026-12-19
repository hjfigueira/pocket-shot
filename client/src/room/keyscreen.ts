import { t, formatDate } from '../i18n';
import { esc, findElement } from './util';
import { qrSvg, recoveryUrl } from './qr';

export interface KeyScreenOptions {
  code: string;
  name: string;
  token: string;
  /** When the key was made; left out when the device does not know it yet. */
  createdAt?: number;
  /** A key a narrator made for a player: shown once, with a hint and Share instead of "don't share". */
  issued?: boolean;
  /** A key just made by opening a recovery link: says the old printout no longer works. */
  recovered?: boolean;
  onShare?: (url: string) => void;
}

/**
 * The full-screen recovery key: QR code of the recovery link, room code, name, key date and a warning, with
 * Print and Close. Printing hides everything else on the page (see `body.print-key` in style.css).
 * Returns a function that closes it.
 */
export function openKeyScreen(o: KeyScreenOptions): () => void {
  const L = t(),
    url = recoveryUrl(o.code, o.token);
  const el = document.createElement('div');
  el.className = 'keyscreen';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'ks-title');
  // an issued key is printed for the player, so the paper still gets the "don't share" warning
  const warning = o.issued
    ? `<p class="ks-warn screen-only">${esc(L.issuedHint(o.name))}</p><p class="ks-small screen-only">${esc(L.issuedOnce)}</p><p class="ks-warn print-only">${esc(L.keyWarn)}</p>`
    : `<p class="ks-warn">${esc(L.keyWarn)}</p>${o.recovered ? `<p class="ks-small screen-only">${esc(L.keyRecovered)}</p>` : ''}`;
  el.innerHTML = `<div class="ks-body">
<h2 id="ks-title">${esc(o.issued ? L.issuedTitle(o.name) : L.yourRecoveryKey)}</h2>
${qrSvg(url, L.recoveryKey)}
<p class="ks-code">${esc(o.code)}</p>
<p class="ks-name">${esc(o.name)}</p>
${o.createdAt ? `<p class="ks-date">${esc(L.keyCreated(formatDate(o.createdAt)))}</p>` : ''}
${warning}
<p class="ks-small">${esc(L.keyHolder(o.name))}</p>
<p class="print-only">${esc(L.keyScan)}</p>
<div class="ks-actions"><button type="button" data-a="print">${L.print}</button>${o.issued && o.onShare ? `<button type="button" data-a="share">${L.shareKey}</button>` : ''}<button type="button" class="ks-close" data-a="close">${L.close}</button></div>
</div>`;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const close = () => {
    el.remove();
    document.body.classList.remove('print-key');
    removeEventListener('keydown', onKey);
  };
  findElement(el, '[data-a=print]', HTMLButtonElement).addEventListener('click', () => window.print());
  el.querySelector('[data-a=share]')?.addEventListener('click', () => o.onShare?.(url));
  const closeButton = findElement(el, '[data-a=close]', HTMLButtonElement);
  closeButton.addEventListener('click', close);
  addEventListener('keydown', onKey);
  document.body.classList.add('print-key');
  document.body.append(el);
  closeButton.focus();
  return close;
}
