import { t } from '../i18n';
import { installMode, promptInstall } from '../pwa';
import { qrSvg } from '../room/qr';
import { esc, findElement } from '../room/util';
import { cleanName, saveProfile } from './form';
import type { StepContext } from './index';
import { openOverlay } from './overlay';
import { bindRecentRooms, errorLine, recentRooms, showError } from './parts';

const ICON_QR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h3v3h-3zm3-3h2v3h-2zm-6 6h3v2h-3zm6 0h2v2h-2z"/></svg>';
const ICON_INSTALL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6zM4 19h16v2H4z"/></svg>';

/** The first step: the name, Recent rooms, and the round buttons to install the app and show its QR code. */
export function renderName(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav } = ctx;
  box.innerHTML = `<h2 class="step-title" tabindex="-1"><label for="nm">${L.yourName}</label></h2>
<div class="fieldset"><input id="nm" maxlength="40" autocomplete="nickname" placeholder="${L.yourNamePh}" value="${esc(form.name)}"></div>
<button type="button" class="primary" id="continue">${L.continue}</button>
${errorLine()}
${recentRooms()}
<div class="fabs">
${installMode() ? `<button type="button" class="fab" id="install" aria-label="${L.install}" title="${L.install}">${ICON_INSTALL}</button>` : ''}
<button type="button" class="fab" id="siteqr" aria-label="${L.siteQrShow}" title="${L.siteQrShow}" aria-haspopup="dialog">${ICON_QR}</button>
</div>`;

  const nameIn = findElement(box, '#nm', HTMLInputElement);
  const continueButton = findElement(box, '#continue', HTMLButtonElement);
  nameIn.addEventListener('input', () => {
    form.name = nameIn.value;
    saveProfile(form);
  });
  nameIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') continueButton.click();
  });
  continueButton.addEventListener('click', () => {
    const name = cleanName(nameIn.value);
    if (!name) {
      showError(box, L.needName);
      nameIn.focus();
      return;
    }
    form.name = name;
    saveProfile(form);
    nav.continueFromName();
  });

  bindRecentRooms(box, ctx);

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
