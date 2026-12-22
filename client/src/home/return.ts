import { t } from '../i18n';
import { confirmDialog } from '../dialog';
import { esc, findElement } from '../room/util';
import { forgetDeviceId, userId } from '../store';
import { readUserIdField, refreshField } from '../userid';
import { cleanName, emptyUserIdField } from './form';
import type { StepContext } from './index';
import {
  bindCodeField,
  codeField,
  errorLine,
  lastEntry,
  pressOnEnter,
  roleFor,
  showError,
  stepHead,
  takeCode,
} from './parts';

/** "I play on another device": back into a room with a User ID and the room code. */
export function renderReturn(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav } = ctx;
  // the field holds the device's one User ID, whatever the code and role (ADR 02.07), unless the user changed it
  form.uid = refreshField(form.uid, userId.get());
  box.innerHTML = `${stepHead(L.playElsewhere)}
<label class="fieldset"><span>${L.userId}</span><input id="uid" maxlength="100" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" aria-describedby="uid-hint" value="${esc(form.uid.value)}"></label>
<p class="field-hint" id="uid-hint">${L.userIdHint}</p>
${codeField(form)}
<button type="button" class="primary joinbtn" id="join">${L.join}</button>
${errorLine()}
${userId.get() ? `<button type="button" class="link" id="forgetid">${L.forgetUserId}</button>` : ''}`;

  const uidIn = findElement(box, '#uid', HTMLInputElement);
  const joinButton = findElement(box, '#join', HTMLButtonElement);
  uidIn.addEventListener('input', () => (form.uid.value = uidIn.value));
  pressOnEnter(uidIn, joinButton);
  bindCodeField(box, form, joinButton);

  joinButton.addEventListener('click', () => {
    const { uid } = form;
    const plan = readUserIdField(uid.value, uid.shown, userId.get(), uid.fromLink);
    if (!uid.value.trim() || plan.t === 'invalid') {
      showError(box, L.userIdInvalid);
      uidIn.focus();
      return;
    }
    const code = takeCode(box, form);
    if (!code) return;
    // the server needs a name; a character that is found keeps its own, which the device then takes (see room.ts)
    const name = cleanName(form.name) || L.player;
    const role = roleFor(code);
    if (plan.t === 'typed') nav.enter(code, role, name, { typedId: plan.id, expected: true });
    else if (plan.t === 'legacy') nav.enter(code, role, name, { legacyKey: plan.key, expected: true });
    else nav.enter(code, role, name, { expected: !!lastEntry(code) });
  });

  const forgetId = async () => {
    if (!(await confirmDialog(L.forgetUserIdWarn, L.confirm, L.cancel))) return;
    forgetDeviceId();
    form.uid = emptyUserIdField();
    ctx.redraw();
  };
  box.querySelector('#forgetid')?.addEventListener('click', () => void forgetId());
}
