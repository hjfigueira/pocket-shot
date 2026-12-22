import { normalizeCode, type Role } from '../../../shared/protocol';
import { t } from '../i18n';
import { esc, findElement } from '../room/util';
import { rooms, type RoomEntry } from '../store';
import type { HomeContext } from './index';
import { joinRoom } from './join';

const MAX_ROOMS = 6;

/** "Join a room": a room code with "Join", and the rooms this device joined last, one tap each. */
export function renderJoinBox(box: HTMLElement, ctx: HomeContext) {
  const L = t();
  const { form } = ctx;
  const recent = rooms.list().slice(0, MAX_ROOMS);
  box.innerHTML = `<div class="code-row"><label class="fieldset"><span>${L.roomCode}</span><input class="code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" placeholder="ABCD2345" value="${esc(form.code)}"></label><button type="button" class="primary">${L.join}</button></div>
${recent.length ? `<h2 class="list-title">${L.recentRooms}</h2><ul class="recent">${recent.map(roomItem).join('')}</ul>` : ''}`;

  const codeInput = findElement(box, '.code', HTMLInputElement);
  const joinButton = findElement(box, '.primary', HTMLButtonElement);
  codeInput.addEventListener('input', () => {
    codeInput.value = normalizeCode(codeInput.value);
    form.code = codeInput.value;
  });
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinButton.click();
  });
  joinButton.addEventListener('click', () => joinRoom(ctx, form.code, codeInput));
  bindRecentRooms(box, ctx);
}

function roomItem({ code, name, role }: RoomEntry) {
  const L = t();
  const data = `data-code="${code}" data-role="${role}"`;
  return `<li><button type="button" class="go" ${data}><b>${code}</b><span>${esc(name)} · ${role === 'gm' ? L.asGm : L.asPlayer}</span></button><button type="button" class="x" ${data} aria-label="${L.forget} ${code}">✕</button></li>`;
}

/** A tap on a recent room enters it, whatever the form says (ADR 02.07); ✕ removes it from the list. */
function bindRecentRooms(box: HTMLElement, ctx: HomeContext) {
  box.querySelectorAll<HTMLButtonElement>('.go').forEach((b) =>
    b.addEventListener('click', () => {
      const entry = rooms.get(b.dataset.code ?? '', b.dataset.role as Role);
      if (entry) ctx.nav.enter(entry.code, entry.role, entry.name, { expected: true });
    }),
  );
  box.querySelectorAll<HTMLButtonElement>('.x').forEach((b) =>
    b.addEventListener('click', () => {
      rooms.forget(b.dataset.code ?? '', b.dataset.role as Role);
      renderJoinBox(box, ctx);
    }),
  );
}
