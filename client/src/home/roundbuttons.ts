import { t } from '../i18n';
import { installMode, promptInstall } from '../pwa';
import { qrSvg } from '../room/qr';
import { esc, findElement } from '../room/util';
import { openOverlay } from './overlay';

const ICON_QR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h3v3h-3zm3-3h2v3h-2zm-6 6h3v2h-3zm6 0h2v2h-2z"/></svg>';
const ICON_INSTALL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6zM4 19h16v2H4z"/></svg>';

/** The round buttons at the bottom of the home screen: install the app, and show its QR code. */
export function renderRoundButtons(box: HTMLElement) {
  const L = t();
  box.innerHTML = `${installMode() ? `<button type="button" class="fab" id="install" aria-label="${L.install}" title="${L.install}">${ICON_INSTALL}</button>` : ''}
<button type="button" class="fab" id="siteqr" aria-label="${L.siteQrShow}" title="${L.siteQrShow}" aria-haspopup="dialog">${ICON_QR}</button>`;

  box.querySelector('#install')?.addEventListener('click', (e) => {
    // iOS has no install prompt: explain the Share > Add to Home Screen steps instead
    if (installMode() === 'ios')
      openOverlay(e.currentTarget as HTMLElement, L.install, `<p class="ov-text">${L.installIos}</p>`);
    else void promptInstall();
  });
  findElement(box, '#siteqr', HTMLButtonElement).addEventListener('click', (e) =>
    openOverlay(
      e.currentTarget as HTMLElement,
      L.siteQr,
      `${qrSvg(location.origin + '/', `${L.siteQr}: ${location.host}`)}<p class="ov-text"><b>${esc(location.host)}</b><br>${L.scanToOpen}</p>`,
    ),
  );
}
