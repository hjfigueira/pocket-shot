import { t } from '../i18n';
import { findElement } from '../room/util';
import type { StepContext } from './index';
import { stepHead } from './parts';

/** The second step: join a room or create one. */
export function renderChoice(box: HTMLElement, { nav }: StepContext) {
  const L = t();
  box.innerHTML = `${stepHead(L.whatToDo)}
<button type="button" class="choice" id="tojoin"><b>${L.joinRoom}</b> <small>${L.joinRoomHint}</small></button>
<button type="button" class="choice" id="tocreate"><b>${L.newRoom}</b> <small>${L.newRoomHint}</small></button>`;
  findElement(box, '#tojoin', HTMLButtonElement).addEventListener('click', () => nav.goTo('join'));
  findElement(box, '#tocreate', HTMLButtonElement).addEventListener('click', () => nav.goTo('create'));
}
