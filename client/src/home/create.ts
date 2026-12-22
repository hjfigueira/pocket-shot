import { t } from '../i18n';
import { findElement } from '../room/util';
import { narratorKeys } from '../store';
import type { StepContext } from './index';
import {
  bindNameInput,
  bindRoleChoice,
  errorLine,
  nameField,
  roleChoice,
  saveTypedName,
  showError,
  stepHead,
  takeName,
} from './parts';

/** Create a room as narrator or player. It always uses the device's own User ID, never a typed one (ADR 02.07). */
export function renderCreate(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav, signal } = ctx;
  box.innerHTML = `${stepHead(L.newRoom)}
${nameField(form)}
${roleChoice(form, L.createAs)}
<button type="button" class="primary" id="create"${ctx.waiting ? ' disabled' : ''}>${L.createRoom}</button>
${errorLine()}`;
  bindRoleChoice(box, form);

  const setWaiting = (waiting: boolean) => {
    ctx.waiting = waiting;
    // looked up each time: a language change while waiting draws a new button
    findElement(box, '#create', HTMLButtonElement).disabled = waiting;
  };
  const create = async () => {
    const name = takeName(box, form);
    if (!name) return;
    setWaiting(true);
    showError(box, '');
    const made = await requestRoom(signal);
    // the user left this step: the answer, good or bad, is no longer wanted
    if (signal.aborted) return;
    setWaiting(false);
    if (!made) {
      showError(box, t().errors.create_failed);
      return;
    }
    // the creator holds the narrator key even when joining as a player, so they can come back as narrator
    narratorKeys.save(made.code, made.gmKey);
    nav.enter(made.code, form.role, name);
  };
  const createButton = findElement(box, '#create', HTMLButtonElement);
  createButton.addEventListener('click', () => void create());
  bindNameInput(box, createButton, (name) => saveTypedName(form, name));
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
