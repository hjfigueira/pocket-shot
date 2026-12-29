import type { Role } from '../../../shared/protocol';
import { cancelDialog } from '../dialog';
import { t, setLang, onLang, type Lang } from '../i18n';
import type { EnterOpts } from '../main';
import { onInstallChange } from '../pwa';
import { esc, findElement } from '../room/util';
import { renderCreate } from './create';
import type { HomeBox, HomeForm } from './form';
import { renderIdentity } from './identity';
import { renderJoinBox } from './joinbox';
import { renderLink } from './link';
import { closeOverlay } from './overlay';
import { hideHomeToast, langSwitch } from './parts';
import { renderRoundButtons } from './roundbuttons';

/** A message at the top of the home screen. */
export type HomeNotice = string;

/** The ways out of the home screen. main.ts does them, because it alone writes addresses (ADR 06.03). */
export interface HomeNav {
  enter: (code: string, role: Role, name: string, opts?: EnterOpts) => void;
  /** From a room link to the full home screen. */
  goHome: () => void;
}

/** What each part of the screen gets: the same object for as long as the screen is shown, also when it is redrawn. */
export interface HomeContext {
  form: HomeForm;
  nav: HomeNav;
  /** The room code when the address is a room link. */
  linkCode?: string;
  /** Aborted when the user leaves the screen. */
  signal: AbortSignal;
  /** "Create room" was pressed and the new room has not come yet. */
  waiting: boolean;
  redraw: () => void;
}

export interface HomeView {
  notice?: HomeNotice;
  /** The room code when the address is a room link. */
  linkCode?: string;
  /** The page has just loaded, so nothing takes the focus. */
  firstLoad?: boolean;
}

/** Aborted when the home screen on show is left. */
let leaving: AbortController | undefined;

/** Leaves the home screen: drops a late answer, closes an open question, a quick notice or an overlay, and stops listening. */
export function closeHome() {
  leaving?.abort();
  cancelDialog();
  hideHomeToast();
  closeOverlay();
}

/** Shows the home screen: who I am, then "Create a room" and "Join a room", or "Join room CODE" on a room link. */
export function renderHome(root: HTMLElement, form: HomeForm, nav: HomeNav, view: HomeView = {}) {
  closeHome();
  const { notice, linkCode, firstLoad } = view;
  document.body.className = 'home';
  root.innerHTML = `<div class="home-wrap"><header class="brand"></header>
${notice ? `<div class="notice" role="alert"><p>${esc(notice)}</p></div>` : ''}
<div class="identity"></div>
<div class="rooms"></div>
<p class="rules-link"></p>
<div class="fabs"></div></div>`;
  const part = (selector: string) => findElement(root, selector, HTMLElement);

  leaving = new AbortController();
  const { signal } = leaving;
  const draw = () => {
    drawHeader(part('.brand'));
    renderIdentity(part('.identity'), ctx);
    if (linkCode) renderLink(part('.rooms'), ctx, linkCode);
    else renderBoxes(part('.rooms'), ctx);
    part('.rules-link').innerHTML = `<a href="${t().rulesPath}">${t().rules}</a>`;
    renderRoundButtons(part('.fabs'));
  };
  const ctx: HomeContext = { form, nav, linkCode, signal, waiting: false, redraw: draw };
  signal.addEventListener('abort', onLang(draw));
  // only the buttons: the offer to install can come while the user is typing in a field
  signal.addEventListener(
    'abort',
    onInstallChange(() => renderRoundButtons(part('.fabs'))),
  );
  // Enter in the name or User ID field presses the main button, if one shows
  part('.identity').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement)
      root.querySelector<HTMLButtonElement>('.rooms .primary')?.click();
  });
  draw();

  if (firstLoad) return;
  scrollTo(0, 0);
  part('.brand h1').focus({ preventScroll: true });
}

/** The two boxes; the open one is marked and has its content below them. */
function renderBoxes(box: HTMLElement, ctx: HomeContext) {
  const L = t();
  const { form } = ctx;
  const square = (name: HomeBox, label: string) =>
    `<button type="button" class="home-box" id="box-${name}" aria-expanded="${form.openBox === name}">${label}</button>`;
  box.innerHTML = `<div class="boxes">${square('create', L.createARoom)}${square('join', L.joinARoom)}</div>
${form.openBox ? `<section class="open-box" aria-labelledby="box-${form.openBox}"></section>` : ''}`;

  for (const name of ['create', 'join'] as const) {
    findElement(box, `#box-${name}`, HTMLButtonElement).addEventListener('click', () => {
      form.openBox = form.openBox === name ? undefined : name;
      renderBoxes(box, ctx);
      findElement(box, `#box-${name}`, HTMLButtonElement).focus();
    });
  }
  if (!form.openBox) return;
  const content = findElement(box, '.open-box', HTMLElement);
  if (form.openBox === 'create') renderCreate(content, ctx);
  else renderJoinBox(content, ctx);
}

function drawHeader(header: HTMLElement) {
  header.innerHTML = `<div><h1 tabindex="-1">Pocket Shot</h1><p>${t().appTag}</p></div>${langSwitch()}`;
  header
    .querySelectorAll<HTMLButtonElement>('[data-lang]')
    .forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
}
