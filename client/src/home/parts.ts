import { t, getLang, type Lang } from '../i18n';
import type { Role } from '../../../shared/protocol';
import { esc, findElement } from '../room/util';
import { rooms } from '../store';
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

export const nameLine = (form: HomeForm) => `<p class="name-line">${t().yourName}: ${esc(cleanName(form.name))}</p>`;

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

/** The rooms this device joined last, or nothing when there are none. */
export function recentRooms() {
  const L = t();
  const items = rooms
    .list()
    .slice(0, 6)
    .map(
      (r) =>
        `<li><button type="button" class="go" data-code="${r.code}" data-role="${r.role}"><b>${r.code}</b><span>${esc(r.name)} · ${r.role === 'gm' ? L.asGm : L.asPlayer}</span></button><button type="button" class="x" data-forget="${r.code}" data-role="${r.role}" aria-label="${L.forget} ${r.code}">✕</button></li>`,
    );
  return items.length ? `<section class="recent"><h2>${L.recent}</h2><ul>${items.join('')}</ul></section>` : '';
}

/** A tap on a recent room enters it, whatever the form says; ✕ removes it from the list. */
export function bindRecentRooms(box: HTMLElement, { form, nav, redraw }: StepContext) {
  box.querySelectorAll<HTMLButtonElement>('.recent .go').forEach((b) =>
    b.addEventListener('click', () => {
      const entry = rooms.get(b.dataset.code ?? '', b.dataset.role as Role);
      if (!entry) return;
      // on the name step the name may be empty, but the join step shown after the room needs one
      if (!cleanName(form.name)) {
        form.name = entry.name;
        saveProfile(form);
      }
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

export function homeToast(msg: string) {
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
