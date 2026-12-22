import { t, getLang, type Lang } from '../i18n';
import { isRoomCode, normalizeCode, type Role } from '../../../shared/protocol';
import { esc, findElement } from '../room/util';
import { narratorKeys, rooms, type RoomEntry } from '../store';
import { cleanName, saveProfile, type HomeForm } from './form';
import type { StepContext } from './index';

/** Pieces that more than one step (or the room menu) uses. */

export const langSwitch = () =>
  `<div class="lang" role="group" aria-label="${t().language}">${(['pt', 'en'] as Lang[])
    .map((l) => `<button type="button" data-lang="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`)
    .join('')}</div>`;

/** "Back" and the step's title. The title can take the focus, so a screen reader announces the new step. */
export const stepHead = (title: string) =>
  `<button type="button" class="back">${t().back}</button><h2 class="step-title" tabindex="-1">${title}</h2>`;

export const nameInput = (value: string) =>
  `<input id="nm" maxlength="40" autocomplete="nickname" placeholder="${t().yourNamePh}" value="${esc(value)}">`;

/** The name on a step that asks more than the name. */
export const nameField = (form: HomeForm) =>
  `<label class="fieldset"><span>${t().yourName}</span>${nameInput(form.name)}</label>`;

export function saveTypedName(form: HomeForm, name: string) {
  form.name = name;
  saveProfile(form);
}

/** Passes on what is typed as the name; Enter presses the step's main button. */
export function bindNameInput(box: HTMLElement, mainButton: HTMLButtonElement, onType: (name: string) => void) {
  const input = findElement(box, '#nm', HTMLInputElement);
  input.addEventListener('input', () => onType(input.value));
  pressOnEnter(input, mainButton);
}

/** The typed name, saved on the device; without one, asks for it and returns undefined. */
export function takeName(box: HTMLElement, form: HomeForm): string | undefined {
  const input = findElement(box, '#nm', HTMLInputElement);
  const name = cleanName(input.value);
  if (!name) {
    homeToast(t().needName);
    input.focus();
    return undefined;
  }
  saveTypedName(form, name);
  return name;
}

export const codeField = (form: HomeForm) =>
  `<label class="fieldset"><span>${t().roomCode}</span><input id="code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" placeholder="ABCD2345" value="${esc(form.code)}"></label>`;

export function bindCodeField(box: HTMLElement, form: HomeForm, mainButton: HTMLButtonElement) {
  const input = findElement(box, '#code', HTMLInputElement);
  input.addEventListener('input', () => {
    form.code = input.value = normalizeCode(input.value);
  });
  pressOnEnter(input, mainButton);
}

/** The typed room code; when it is not complete, says so and returns undefined. */
export function takeCode(box: HTMLElement, form: HomeForm): string | undefined {
  if (isRoomCode(form.code)) return form.code;
  showError(box, t().needCode);
  findElement(box, '#code', HTMLInputElement).focus();
  return undefined;
}

export function pressOnEnter(input: HTMLInputElement, button: HTMLButtonElement) {
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') button.click();
  });
}

/**
 * The role to ask for in a room: the one this device had there last, or narrator when it holds a narrator key from a
 * narrator link. The server still answers with the role the User ID already has there.
 */
export const roleFor = (code: string): Role => lastEntry(code)?.role ?? (narratorKeys.get(code) ? 'gm' : 'player');

/** This device's newest entry for a room, if it plays there. */
export const lastEntry = (code: string) => rooms.list().find((r) => r.code === code);

/** Narrator or player, with the role chosen last selected. */
export function roleChoice(form: HomeForm, legend: string) {
  const L = t();
  const option = (role: Role, label: string, hint: string) =>
    `<label class="role"><input type="radio" name="role" value="${role}"${form.role === role ? ' checked' : ''}><span><b>${label}</b><small>${hint}</small></span></label>`;
  return `<fieldset class="roles"><legend>${legend}</legend>
${option('gm', L.gm, L.gmHint)}
${option('player', L.player, L.playerHint)}
</fieldset>`;
}

export function bindRoleChoice(box: HTMLElement, form: HomeForm) {
  box.querySelectorAll<HTMLInputElement>('input[name=role]').forEach((input) =>
    input.addEventListener('change', () => {
      form.role = input.value as Role;
      saveProfile(form);
    }),
  );
}

export const forgetRoomButton = (r: RoomEntry) =>
  `<button type="button" class="x" data-forget="${r.code}" data-role="${r.role}" aria-label="${t().forget} ${r.code}">✕</button>`;

/** The rooms this device joined last, or nothing when there are none; `skipFirst` leaves out the last one. */
export function recentRooms({ skipFirst = false } = {}) {
  const L = t();
  const items = rooms
    .list()
    .slice(skipFirst ? 1 : 0, 6)
    .map(
      (r) =>
        `<li><button type="button" class="go" data-code="${r.code}" data-role="${r.role}"><b>${r.code}</b><span>${esc(r.name)} · ${r.role === 'gm' ? L.asGm : L.asPlayer}</span></button>${forgetRoomButton(r)}</li>`,
    );
  return items.length ? `<section class="recent"><h2>${L.recent}</h2><ul>${items.join('')}</ul></section>` : '';
}

/** A tap on a recent room enters it, whatever the form says; ✕ removes it from the list. */
export function bindRecentRooms(box: HTMLElement, { nav, redraw }: StepContext) {
  box.querySelectorAll<HTMLButtonElement>('.go').forEach((b) =>
    b.addEventListener('click', () => {
      const entry = rooms.get(b.dataset.code ?? '', b.dataset.role as Role);
      if (!entry) return;
      nav.enter(entry.code, entry.role, entry.name, { expected: true });
    }),
  );
  box.querySelectorAll<HTMLButtonElement>('[data-forget]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.forget) rooms.forget(b.dataset.forget, b.dataset.role as Role);
      redraw();
    }),
  );
}

/** Where a step shows its error, under its main button. */
export const errorLine = () => '<p class="err" role="alert"></p>';

export function showError(box: HTMLElement, text: string) {
  findElement(box, '.err', HTMLParagraphElement).textContent = text;
}

/** A quick notice on top of the screen: black background, gone by itself. */
let toastTimer: number | undefined;

function homeToast(msg: string) {
  let el = document.querySelector<HTMLElement>('.home-toast');
  if (!el) {
    el = document.createElement('p');
    el.className = 'home-toast';
    el.setAttribute('role', 'alert');
    document.body.append(el);
  }
  const toast = el;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3500);
}

/** Stops a quick notice: a step change or entering a room ends it. */
export function hideHomeToast() {
  clearTimeout(toastTimer);
  document.querySelector('.home-toast')?.classList.remove('show');
}
