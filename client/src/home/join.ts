import { t } from '../i18n';
import { esc, findElement } from '../room/util';
import type { RoomEntry } from '../store';
import type { StepContext } from './index';
import {
  bindCodeField,
  bindNameInput,
  bindRecentRooms,
  codeField,
  errorLine,
  lastEntry,
  nameField,
  recentRooms,
  roleFor,
  saveTypedName,
  stepHead,
  takeCode,
  takeName,
} from './parts';

/**
 * Join a room with this device's User ID. A room link has the code in the title and asks only the name; without a
 * link there are Recent rooms and a field for the code.
 */
export function renderJoin(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav, linkCode } = ctx;
  // coming back never renames, so a room this device already plays in asks no name
  const playing = linkCode ? lastEntry(linkCode) : undefined;
  box.innerHTML = `${stepHead(linkCode ? L.joinRoomCode(linkCode) : L.joinRoom)}
${linkCode ? '' : recentRooms()}
${playing ? playingLine(playing) : nameField(form)}
${linkCode ? '' : codeField(form)}
<button type="button" class="primary joinbtn" id="join">${L.join}</button>
${errorLine()}
<button type="button" class="link" id="elsewhere">${L.playElsewhere}</button>`;

  const joinButton = findElement(box, '#join', HTMLButtonElement);
  bindRecentRooms(box, ctx);
  if (!playing) bindNameInput(box, joinButton, (name) => saveTypedName(form, name));
  if (!linkCode) bindCodeField(box, form, joinButton);
  joinButton.addEventListener('click', () => {
    const name = playing ? playing.name : takeName(box, form);
    if (!name) return;
    const code = linkCode ?? takeCode(box, form);
    if (code) nav.enter(code, roleFor(code), name, { expected: !!lastEntry(code) });
  });
  findElement(box, '#elsewhere', HTMLButtonElement).addEventListener('click', () => nav.goTo('return'));
}

function playingLine({ name, role }: RoomEntry) {
  const L = t();
  return `<p class="playing">${role === 'gm' ? L.youNarrateAs(esc(name)) : L.youPlayAs(esc(name))}</p>`;
}
