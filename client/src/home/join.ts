import { t } from '../i18n';
import { isRoomCode, normalizeCode, type Role } from '../../../shared/protocol';
import { confirmDialog } from '../dialog';
import { esc, findElement } from '../room/util';
import { forgetDeviceId, narratorKeys, rooms, userId } from '../store';
import { readUserIdField, refreshField } from '../userid';
import { cleanName, emptyUserIdField } from './form';
import type { StepContext } from './index';
import { bindRecentRooms, errorLine, nameLine, recentRooms, showError, stepHead } from './parts';

/**
 * The role to ask for in a room: the one this device had there last, or narrator when it holds a narrator key from a
 * narrator link. The server still answers with the role the User ID already has there.
 */
function roleFor(code: string): Role {
  const last = rooms.list().find((r) => r.code === code);
  return last?.role ?? (narratorKeys.get(code) ? 'gm' : 'player');
}

/** Join a room: a recent one with one tap, or any room with its code and, on a new device, a User ID. */
export function renderJoin(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav } = ctx;
  // the field holds the device's one User ID, whatever the code and role (ADR 02.07), unless the user changed it
  form.uid = refreshField(form.uid, userId.get());
  box.innerHTML = `${stepHead(L.joinRoom)}
${nameLine(form)}
${recentRooms()}
<label class="fieldset"><span>${L.roomCode}</span><input id="code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" placeholder="ABCD2345" value="${esc(form.code)}"></label>
<details class="uidbox"${form.uidOpen ? ' open' : ''}><summary>${L.alreadyHaveId}</summary>
<label class="fieldset uidfield"><span>${L.userId}</span><input id="uid" maxlength="100" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" aria-describedby="uid-hint" value="${esc(form.uid.value)}"></label>
<p class="uid-hint" id="uid-hint">${L.userIdHint}</p>
${userId.get() ? `<button type="button" class="uid-forget" id="forgetid">${L.forgetUserId}</button>` : ''}
</details>
<button type="button" class="primary joinbtn" id="join">${L.join}</button>
${errorLine()}`;

  bindRecentRooms(box, ctx);
  const uidBox = findElement(box, '.uidbox', HTMLDetailsElement);
  uidBox.addEventListener('toggle', () => (form.uidOpen = uidBox.open));
  const codeIn = findElement(box, '#code', HTMLInputElement);
  const uidIn = findElement(box, '#uid', HTMLInputElement);
  const joinButton = findElement(box, '#join', HTMLButtonElement);
  codeIn.addEventListener('input', () => {
    form.code = codeIn.value = normalizeCode(codeIn.value);
  });
  uidIn.addEventListener('input', () => (form.uid.value = uidIn.value));
  for (const input of [codeIn, uidIn])
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') joinButton.click();
    });

  joinButton.addEventListener('click', () => {
    const { code, uid } = form;
    if (!isRoomCode(code)) {
      showError(box, L.needCode);
      codeIn.focus();
      return;
    }
    const plan = readUserIdField(uid.value, uid.shown, userId.get(), uid.fromLink);
    if (plan.t === 'invalid') {
      showError(box, L.userIdInvalid);
      uidBox.open = true;
      uidIn.focus();
      return;
    }
    const name = cleanName(form.name);
    const role = roleFor(code);
    if (plan.t === 'typed') nav.enter(code, role, name, { typedId: plan.id, expected: true });
    else if (plan.t === 'legacy') nav.enter(code, role, name, { legacyKey: plan.key, expected: true });
    else nav.enter(code, role, name, { expected: !!rooms.get(code, role) });
  });

  const forgetId = async () => {
    if (!(await confirmDialog(L.forgetUserIdWarn, L.confirm, L.cancel))) return;
    forgetDeviceId();
    form.uid = emptyUserIdField();
    ctx.redraw();
  };
  box.querySelector('#forgetid')?.addEventListener('click', () => void forgetId());
}
