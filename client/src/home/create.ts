import type { Role } from '../../../shared/protocol';
import { t } from '../i18n';
import { findElement } from '../room/util';
import { narratorKeys } from '../store';
import { complainAboutId, readId, takeName } from './identity';
import type { HomeContext } from './index';
import { homeToast } from './parts';

/** "Create a room": the role to have in it, and "Create room". */
export function renderCreate(box: HTMLElement, ctx: HomeContext) {
  const L = t();
  const { form } = ctx;
  const role = (value: Role, label: string, hint: string) =>
    `<label class="role"><input type="radio" name="role" value="${value}"${form.role === value ? ' checked' : ''}><span><b>${label}</b><small>${hint}</small></span></label>`;
  box.innerHTML = `<div class="roles" role="radiogroup" aria-label="${L.createAs}">${role('gm', L.gm, L.gmHint)}${role('player', L.player, L.playerHint)}</div>
<button type="button" class="primary" id="create"${ctx.waiting ? ' disabled' : ''}>${L.createRoom}</button>`;

  box.querySelectorAll<HTMLInputElement>('.role input').forEach((input) =>
    input.addEventListener('change', () => {
      form.role = input.value as Role;
    }),
  );
  findElement(box, '#create', HTMLButtonElement).addEventListener('click', () => void createRoom(ctx));
}

/** Creates a room and enters it, always with the device's own User ID (ADR 02.07). */
async function createRoom(ctx: HomeContext) {
  const { form, nav, signal } = ctx;
  const name = takeName(form);
  if (!name) return;
  const id = readId(form);
  if (id.t !== 'device') {
    complainAboutId(ctx, id.t === 'invalid' ? t().userIdInvalid : t().otherIdCreates);
    return;
  }

  const { role } = form;
  setWaiting(ctx, true);
  const made = await requestRoom(signal);
  // the user left the home screen: the answer, good or bad, is no longer wanted
  if (signal.aborted) return;
  setWaiting(ctx, false);
  // nor is it when they closed the box
  if (form.openBox !== 'create') return;
  if (!made) {
    homeToast(t().errors.create_failed);
    return;
  }
  // a creator who joins as a player holds the narrator key too, to invite the narrator
  narratorKeys.save(made.code, made.gmKey);
  nav.enter(made.code, role, name);
}

function setWaiting(ctx: HomeContext, waiting: boolean) {
  ctx.waiting = waiting;
  // looked up each time: the button is drawn again when the language changes, and is gone when the box is closed
  const button = document.querySelector<HTMLButtonElement>('#create');
  if (button) button.disabled = waiting;
}

/** Asks the server for a new room; undefined when it could not make one. */
async function requestRoom(signal: AbortSignal) {
  try {
    const res = await fetch('/api/rooms', { method: 'POST', signal });
    return res.ok ? ((await res.json()) as { code: string; gmKey: string }) : undefined;
  } catch {
    return undefined;
  }
}
