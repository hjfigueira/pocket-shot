import type { Role } from '../../../shared/protocol';
import type { Step } from '../address';
import { cancelDialog } from '../dialog';
import { t, setLang, onLang, type Lang } from '../i18n';
import type { EnterOpts } from '../main';
import { onInstallChange } from '../pwa';
import { esc, findElement } from '../room/util';
import { renderChoice } from './choice';
import { renderCreate } from './create';
import type { HomeForm } from './form';
import { renderJoin } from './join';
import { renderName } from './name';
import { closeOverlay } from './overlay';
import { hideHomeToast, langSwitch } from './parts';
import { renderReturn } from './return';

/** A message at the top of the home screen. */
export type HomeNotice = string;

/** How the steps move on. main.ts does it, because it alone writes addresses (ADR 06.01). */
export interface HomeNav {
  goTo: (step: Step) => void;
  goBack: () => void;
  enter: (code: string, role: Role, name: string, opts?: EnterOpts) => void;
}

/** What a step's render function gets: the same object for as long as the step is shown, also when it is redrawn. */
export interface StepContext {
  form: HomeForm;
  nav: HomeNav;
  /** The room code when the address is a room link. */
  linkCode?: string;
  /** What is typed after "Change name" on the name step; undefined while the name is not being changed. */
  newName?: string;
  /** Aborted when the user leaves this step. */
  signal: AbortSignal;
  /** "Create room" was pressed and the answer has not come yet. */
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

const RENDER: Record<Step, (box: HTMLElement, ctx: StepContext) => void> = {
  name: renderName,
  choice: renderChoice,
  join: renderJoin,
  create: renderCreate,
  return: renderReturn,
};

/** Aborted when the step on screen is left. */
let leaving: AbortController | undefined;

/** Stops waiting for the answer to "Create room". */
export const dropAnswer = () => leaving?.abort();

/** Leaves the step on screen: drops a late answer, closes an open question, a quick notice or an overlay, and stops listening. */
export function closeHome() {
  dropAnswer();
  cancelDialog();
  hideHomeToast();
  closeOverlay();
}

/** Shows one step of the home screen: app name and language switch, the notice if there is one, and the step. */
export function renderHome(root: HTMLElement, step: Step, form: HomeForm, nav: HomeNav, view: HomeView = {}) {
  closeHome();
  document.body.className = 'home';
  root.innerHTML = `<div class="home-wrap"><header class="brand"></header>
${view.notice ? `<div class="notice" role="alert"><p>${esc(view.notice)}</p></div>` : ''}
<div class="step"></div></div>`;
  const header = findElement(root, '.brand', HTMLElement);
  const box = findElement(root, '.step', HTMLDivElement);

  leaving = new AbortController();
  const { signal } = leaving;
  const draw = () => {
    header.innerHTML = `<div><h1>Pocket Shot</h1><p>${t().appTag}</p></div>${langSwitch()}`;
    header
      .querySelectorAll<HTMLButtonElement>('[data-lang]')
      .forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
    RENDER[step](box, ctx);
    box.querySelector('.back')?.addEventListener('click', nav.goBack);
  };
  const ctx: StepContext = { form, nav, linkCode: view.linkCode, signal, waiting: false, redraw: draw };
  signal.addEventListener('abort', onLang(draw));
  // only the name step has the install button
  if (step === 'name') signal.addEventListener('abort', onInstallChange(draw));
  draw();

  if (view.firstLoad) return;
  scrollTo(0, 0);
  findElement(box, '.step-title', HTMLHeadingElement).focus({ preventScroll: true });
}
