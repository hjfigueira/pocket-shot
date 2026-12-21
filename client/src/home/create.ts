import { t } from '../i18n';
import { findElement } from '../room/util';
import { narratorKeys } from '../store';
import { cleanName } from './form';
import type { StepContext } from './index';
import { bindRoleChoice, errorLine, nameLine, roleChoice, showError, stepHead } from './parts';

/** Create a room as narrator or player. It always uses the device's own User ID, never a typed one (ADR 02.07). */
export function renderCreate(box: HTMLElement, ctx: StepContext) {
  const L = t();
  const { form, nav, signal } = ctx;
  box.innerHTML = `${stepHead(L.newRoom)}
${nameLine(form)}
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
    nav.enter(made.code, form.role, cleanName(form.name));
  };
  findElement(box, '#create', HTMLButtonElement).addEventListener('click', () => void create());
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
