import { t } from '../i18n';
import { installMode, promptInstall } from '../pwa';
import { qrSvg } from '../room/qr';
import { esc, findElement } from '../room/util';
import { rooms, userId } from '../store';
import { renderHello } from './hello';
import type { StepContext } from './index';
import { openOverlay } from './overlay';
import { bindNameInput, nameInput, saveTypedName, takeName } from './parts';

const ICON_QR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h3v3h-3zm3-3h2v3h-2zm-6 6h3v2h-3zm6 0h2v2h-2z"/></svg>';
const ICON_INSTALL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6zM4 19h16v2H4z"/></svg>';

/**
 * The first step: the name on a new device, or a greeting with the last room when there are Recent rooms. Below it,
 * the round buttons to install the app and show its QR code.
 */
export function renderName(box: HTMLElement, ctx: StepContext) {
  const last = rooms.list()[0];
  if (last && ctx.newName === undefined) renderHello(box, ctx, last);
  else renderNameForm(box, ctx);
  addRoundButtons(box);
}

/** Asks the name: to go on to the choice step, or, after "Change name", to go back to the greeting. */
function renderNameForm(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav } = ctx;
  const changing = ctx.newName !== undefined;
  box.innerHTML = `<h2 class="step-title" tabindex="-1"><label for="nm">${L.yourName}</label></h2>
<div class="fieldset">${nameInput(ctx.newName ?? form.name)}</div>
${changing ? `<p class="field-hint">${L.changeNameHint}</p>` : ''}
<button type="button" class="primary" id="continue">${L.continue}</button>
${changing || userId.get() ? '' : `<button type="button" class="link" id="elsewhere">${L.playElsewhere}</button>`}`;

  const continueButton = findElement(box, '#continue', HTMLButtonElement);
  bindNameInput(box, continueButton, (name) => {
    // a changed name counts only after "Continue"
    if (changing) ctx.newName = name;
    else saveTypedName(form, name);
  });
  continueButton.addEventListener('click', () => {
    if (!takeName(box, form)) return;
    if (!changing) {
      nav.goTo('choice');
      return;
    }
    ctx.newName = undefined;
    ctx.redraw();
    findElement(box, '.step-title', HTMLHeadingElement).focus();
  });
  box.querySelector('#elsewhere')?.addEventListener('click', () => nav.goTo('return'));
}

function addRoundButtons(box: HTMLElement) {
  const L = t();
  box.insertAdjacentHTML(
    'beforeend',
    `<div class="fabs">
${installMode() ? `<button type="button" class="fab" id="install" aria-label="${L.install}" title="${L.install}">${ICON_INSTALL}</button>` : ''}
<button type="button" class="fab" id="siteqr" aria-label="${L.siteQrShow}" title="${L.siteQrShow}" aria-haspopup="dialog">${ICON_QR}</button>
</div>`,
  );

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
