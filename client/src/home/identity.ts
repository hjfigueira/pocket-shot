import { confirmDialog } from '../dialog';
import { t } from '../i18n';
import { copyText, esc, findElement } from '../room/util';
import { forgetDeviceId, userId } from '../store';
import { readUserIdField, refreshField, type FieldPlan } from '../userid';
import { cleanName, deviceIdField, saveName, type HomeForm } from './form';
import type { HomeContext } from './index';
import { homeToast } from './parts';

/** The top of the home screen: who I am. My name, and my User ID in one line that opens. */
export function renderIdentity(box: HTMLElement, ctx: HomeContext) {
  const L = t();
  const { form } = ctx;
  // the field holds the device's one User ID (ADR 02.07), unless the user changed it
  form.uid = refreshField(form.uid, userId.ensure());
  box.innerHTML = `<label class="fieldset"><span>${L.yourName}</span><input id="nm" maxlength="40" autocomplete="nickname" placeholder="${L.yourNamePh}" value="${esc(form.name)}"></label>
<div class="id-row"><button type="button" class="id-line" id="idline" aria-expanded="${form.idOpen}">${L.userId} <span>${esc(shortId(form))}</span></button>
<button type="button" class="tip-button" id="idtip" aria-label="${L.whatIsThis}" aria-describedby="idtip-text" aria-expanded="false"><span>?</span></button>
<p class="tip" id="idtip-text" role="tooltip">${L.keyWarn}</p></div>
${form.idOpen ? idDetails(form) : ''}`;

  const nameInput = findElement(box, '#nm', HTMLInputElement);
  nameInput.addEventListener('input', () => (form.name = nameInput.value));
  const line = findElement(box, '#idline', HTMLButtonElement);
  line.addEventListener('click', () => {
    form.idOpen = !form.idOpen;
    renderIdentity(box, ctx);
    findElement(box, '#idline', HTMLButtonElement).focus();
  });
  bindTip(findElement(box, '#idtip', HTMLButtonElement));
  if (!form.idOpen) return;

  const uidInput = findElement(box, '#uid', HTMLInputElement);
  uidInput.addEventListener('input', () => {
    form.uid.value = uidInput.value;
    findElement(line, 'span', HTMLSpanElement).textContent = shortId(form);
  });
  findElement(box, '#copyid', HTMLButtonElement).addEventListener('click', () => void copyId(form, uidInput));
  findElement(box, '#forgetid', HTMLButtonElement).addEventListener('click', () => void forgetId(ctx));
}

/** A mouse shows the tip by pointing at it (see style.css). A finger cannot point, so a tap opens it and the next closes it. */
function bindTip(button: HTMLButtonElement) {
  const close = () => button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-expanded') === 'true') return;
    button.setAttribute('aria-expanded', 'true');
    // later, so that the tap that opens it does not close it
    setTimeout(() => document.addEventListener('click', close, { once: true }));
  });
  button.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

/** The ID in the field; an empty field stands for the device's own (ADR 02.07). */
const currentId = (form: HomeForm) => form.uid.value.trim() || userId.ensure();

function shortId(form: HomeForm) {
  const id = currentId(form);
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}

function idDetails(form: HomeForm) {
  const L = t();
  return `<div class="fieldset"><input id="uid" aria-label="${L.userId}" maxlength="100" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" value="${esc(form.uid.value)}">
<div class="id-actions"><button type="button" class="link" id="copyid">${L.copy}</button><button type="button" class="link" id="forgetid">${L.forgetUserId}</button></div></div>`;
}

/** The typed name, saved on the device; without one, asks for it and returns undefined. */
export function takeName(form: HomeForm): string | undefined {
  const name = cleanName(form.name);
  if (!name) {
    homeToast(t().needName);
    findElement(document, '#nm', HTMLInputElement).focus();
    return undefined;
  }
  saveName(name);
  return name;
}

/** What the User ID field stands for. */
export function readId(form: HomeForm): FieldPlan {
  const deviceId = userId.ensure();
  // another tab may have changed the device's ID since the field was drawn
  form.uid = refreshField(form.uid, deviceId);
  const { value, shown, fromLink } = form.uid;
  return readUserIdField(value, shown, deviceId, fromLink);
}

/** Says what is wrong with the User ID and goes to its field. */
export function complainAboutId(ctx: HomeContext, text: string) {
  homeToast(text);
  if (!ctx.form.idOpen) {
    ctx.form.idOpen = true;
    ctx.redraw();
  }
  findElement(document, '#uid', HTMLInputElement).focus();
}

async function copyId(form: HomeForm, input: HTMLInputElement) {
  if (await copyText(currentId(form))) homeToast(t().idCopied);
  // selected, so that the user can copy it by hand
  else input.select();
}

/** The device gets a new User ID at once, and has no recent rooms any more (ADR 02.09). */
async function forgetId({ form, redraw }: HomeContext) {
  const L = t();
  if (!(await confirmDialog(L.forgetUserIdWarn, L.confirm, L.cancel))) return;
  forgetDeviceId();
  form.uid = deviceIdField();
  redraw();
  findElement(document, '#idline', HTMLButtonElement).focus();
}
