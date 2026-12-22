import { t } from '../i18n';
import { esc, findElement } from '../room/util';
import type { RoomEntry } from '../store';
import { cleanName } from './form';
import type { StepContext } from './index';
import { bindRecentRooms, forgetRoomButton, recentRooms } from './parts';

/** The name step of a device that has Recent rooms: one tap goes back to the last one. */
export function renderHello(box: HTMLElement, ctx: StepContext, last: RoomEntry) {
  const L = t();
  const { form, nav } = ctx;
  // the name may have been emptied on another step
  const name = cleanName(form.name) || last.name;
  box.innerHTML = `<h2 class="step-title" tabindex="-1">${L.hello(esc(name))}</h2>
<div class="lastroom"><button type="button" class="primary go" data-code="${last.code}" data-role="${last.role}">${L.backTo(last.code)}</button>${forgetRoomButton(last)}</div>
${recentRooms({ skipFirst: true })}
<button type="button" class="secondary" id="another">${L.anotherRoom}</button>
<button type="button" class="link" id="changename">${L.changeName}</button>`;

  bindRecentRooms(box, ctx);
  findElement(box, '#another', HTMLButtonElement).addEventListener('click', () => nav.goTo('choice'));
  findElement(box, '#changename', HTMLButtonElement).addEventListener('click', () => {
    ctx.newName = name;
    ctx.redraw();
    findElement(box, '#nm', HTMLInputElement).focus();
  });
}
