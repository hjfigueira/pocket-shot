import { t } from '../i18n';
import { findElement } from '../room/util';
import type { HomeContext } from './index';
import { joinRoom } from './join';

/** A room link: "Join room CODE" in place of the two boxes. */
export function renderLink(box: HTMLElement, ctx: HomeContext, code: string) {
  const L = t();
  box.innerHTML = `<button type="button" class="primary" id="joinlink">${L.joinRoomCode(code)}</button>
<button type="button" class="link" id="other">${L.otherOptions}</button>`;
  findElement(box, '#joinlink', HTMLButtonElement).addEventListener('click', () => joinRoom(ctx, code));
  findElement(box, '#other', HTMLButtonElement).addEventListener('click', ctx.nav.goHome);
}
