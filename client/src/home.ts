import { t, getLang, setLang, onLang, type Lang } from './i18n';
import { profile, rooms, narratorKeys, userId, forgetDeviceId } from './store';
import { confirmDialog } from './dialog';
import { qrSvg } from './room/qr';
import { installMode, onInstallChange, promptInstall } from './pwa';
import { isRoomCode, normalizeCode, type Role } from '../../shared/protocol';
import { esc, findElement } from './room/util';
import { readUserIdField } from './userid';
import type { EnterOpts } from './main';
export const langSwitch = () =>
  `<div class="lang" role="group" aria-label="${t().language}">${(['pt', 'en'] as Lang[])
    .map((l) => `<button type="button" data-lang="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`)
    .join('')}</div>`;

let off: (() => void) | undefined;
let closeOverlay: (() => void) | undefined;

const ICON_QR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h3v3h-3zm3-3h2v3h-2zm-6 6h3v2h-3zm6 0h2v2h-2z"/></svg>';
const ICON_INSTALL =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6zM4 19h16v2H4z"/></svg>';

/** Full-screen overlay; a tap anywhere or Escape closes it and gives focus back to `opener`. */
function openOverlay(opener: HTMLElement, label: string, body: string) {
  closeOverlay?.();
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', label);
  ov.innerHTML = `<button type="button" class="fab ov-close" aria-label="${t().close}">✕</button><div class="ov-body">${body}</div>`;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeOverlay?.();
  };
  closeOverlay = () => {
    ov.remove();
    removeEventListener('keydown', onKey);
    closeOverlay = undefined;
    opener.focus();
  };
  ov.addEventListener('click', () => closeOverlay?.());
  addEventListener('keydown', onKey);
  document.body.append(ov);
  findElement(ov, '.ov-close', HTMLButtonElement).focus();
}

/** A message at the top of the home screen. */
export type HomeNotice = string;

type Enter = (code: string, role: Role, name: string, opts?: EnterOpts) => void;

/** What the home screen opens with: a room code (from /r/CODE) and the key of an old #k= link. */
export interface HomePrefill {
  code?: string;
  linkKey?: string;
}

/** Role choice comes first, then create or join. */
export function renderHome(root: HTMLElement, enter: Enter, notice?: HomeNotice, prefill: HomePrefill = {}) {
  document.body.className = 'home';
  off?.();
  const p = profile.load();
  let code = prefill.code ?? '';

  // The User ID field holds the device's one User ID, whatever the code and role (ADR 02.07), or the key of an old
  // #k= link. `shown` is what it was filled with, so a value left as it was means "the device's ID" even if another
  // tab changed the ID meanwhile.
  const fromLink = !!prefill.linkKey && isRoomCode(code);
  const shown = (fromLink ? prefill.linkKey : undefined) ?? userId.get() ?? '';
  let uid = shown;
  const draw = () => {
    const L = t();
    const recent = rooms.list().slice(0, 6);
    root.innerHTML = `<div class="home-wrap">
<header class="brand"><div><h1>Pocket Shot</h1><p>${L.appTag}</p></div>${langSwitch()}</header>
${notice ? `<div class="notice" role="alert"><p>${esc(notice)}</p></div>` : ''}
<label class="fieldset"><span>${L.yourName}</span><input id="nm" maxlength="40" autocomplete="nickname" placeholder="${L.yourNamePh}" value="${esc(p.name)}"></label>
<fieldset class="roles"><legend>${L.iAm}</legend>
${(['player', 'gm'] as Role[]).map((r) => `<label class="role"><input type="radio" name="role" value="${r}"${p.role === r ? ' checked' : ''}><span><b>${r === 'gm' ? L.gm : L.player}</b><small>${r === 'gm' ? L.gmHint : L.playerHint}</small></span></label>`).join('')}
</fieldset>
<button type="button" class="primary" id="create">${L.createRoom}</button>
<div class="sep"><span>${L.or}</span></div>
<label class="fieldset"><span>${L.roomCode}</span><input id="code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" placeholder="ABCD2345" value="${esc(code)}"></label>
<label class="fieldset uidfield"><span>${L.userId}</span><input id="uid" maxlength="100" autocomplete="off" spellcheck="false" autocapitalize="none" autocorrect="off" aria-describedby="uid-hint" value="${esc(uid)}"></label>
<p class="uid-hint" id="uid-hint">${L.userIdHint}</p>
${userId.get() ? `<button type="button" class="uid-forget" id="forgetid">${L.forgetUserId}</button>` : ''}
<button type="button" class="primary joinbtn" id="join">${L.join}</button>
<p class="err" id="err" role="alert"></p>
<div class="fabs">
${installMode() ? `<button type="button" class="fab" id="install" aria-label="${L.install}" title="${L.install}">${ICON_INSTALL}</button>` : ''}
<button type="button" class="fab" id="siteqr" aria-label="${L.siteQrShow}" title="${L.siteQrShow}" aria-haspopup="dialog">${ICON_QR}</button>
</div>
${recent.length ? `<section class="recent"><h2>${L.recent}</h2><ul>${recent.map((r) => `<li><button type="button" class="go" data-code="${r.code}" data-role="${r.role}"><b>${r.code}</b><span>${esc(r.name)} · ${r.role === 'gm' ? L.asGm : L.asPlayer}</span></button><button type="button" class="x" data-forget="${r.code}" data-role="${r.role}" aria-label="${L.forget} ${r.code}">✕</button></li>`).join('')}</ul></section>` : ''}
</div>`;
    const nameIn = findElement(root, '#nm', HTMLInputElement);
    const codeIn = findElement(root, '#code', HTMLInputElement);
    const uidIn = findElement(root, '#uid', HTMLInputElement);
    const selectedRole = () => (root.querySelector('input[name=role]:checked') as HTMLInputElement).value as Role;
    const joinButton = findElement(root, '#join', HTMLButtonElement);
    const err = (m: string) => (findElement(root, '#err', HTMLParagraphElement).textContent = m);
    /** Saves name and role. A name is always needed: on a return the room keeps its stored name (step 4). */
    const read = () => {
      const name = nameIn.value.replace(/\s+/g, ' ').trim();
      const role = selectedRole();
      p.name = name;
      p.role = role;
      profile.save(p);
      if (name) return { name, role };
      err(L.needName);
      nameIn.focus();
      return null;
    };
    root
      .querySelectorAll<HTMLButtonElement>('[data-lang]')
      .forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
    nameIn.addEventListener('input', () => {
      p.name = nameIn.value;
      profile.save(p);
    });
    root.querySelectorAll<HTMLInputElement>('input[name=role]').forEach((r) =>
      r.addEventListener('change', () => {
        p.role = r.value as Role;
        profile.save(p);
      }),
    );
    codeIn.addEventListener('input', () => {
      code = codeIn.value = normalizeCode(codeIn.value);
    });
    uidIn.addEventListener('input', () => (uid = uidIn.value));
    for (const input of [codeIn, uidIn])
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') joinButton.click();
      });
    const create = async () => {
      const v = read();
      if (!v) return;
      try {
        const res = await fetch('/api/rooms', { method: 'POST' });
        if (!res.ok) throw new Error(String(res.status));
        const { code: created, gmKey } = (await res.json()) as { code: string; gmKey: string };
        // the creator holds the narrator key even when joining as a player, so they can come back as narrator.
        // A new room always uses the device's own User ID, never a typed one (ADR 02.07).
        narratorKeys.save(created, gmKey);
        enter(created, v.role, v.name);
      } catch {
        err(L.errors.create_failed);
      }
    };
    findElement(root, '#create', HTMLButtonElement).addEventListener('click', () => void create());
    const join = () => {
      if (!isRoomCode(code)) {
        err(L.needCode);
        codeIn.focus();
        return;
      }
      const v = read();
      if (!v) return;
      const plan = readUserIdField(uidIn.value, shown, userId.get(), fromLink);
      if (plan.t === 'invalid') {
        err(L.userIdInvalid);
        uidIn.focus();
        return;
      }
      if (plan.t === 'typed') enter(code, v.role, v.name, { typedId: plan.id, expected: true });
      else if (plan.t === 'legacy') enter(code, v.role, v.name, { legacyKey: plan.key, expected: true });
      else enter(code, v.role, v.name, { expected: !!rooms.get(code, v.role) });
    };
    joinButton.addEventListener('click', join);
    const forgetId = async () => {
      if (!(await confirmDialog(L.forgetUserIdWarn, L.confirm, L.cancel))) return;
      forgetDeviceId();
      renderHome(root, enter, undefined, { code });
    };
    root.querySelector('#forgetid')?.addEventListener('click', () => void forgetId());
    root.querySelectorAll<HTMLButtonElement>('.recent .go').forEach((b) =>
      b.addEventListener('click', () => {
        const e = rooms.get(b.dataset.code ?? '', b.dataset.role as Role);
        if (e) enter(e.code, e.role, e.name, { expected: true });
      }),
    );
    root.querySelector('#install')?.addEventListener('click', (e) => {
      // iOS has no install prompt: explain the Share > Add to Home Screen steps instead
      if (installMode() === 'ios')
        openOverlay(e.currentTarget as HTMLElement, L.install, `<p class="ov-text">${L.installIos}</p>`);
      else void promptInstall();
    });
    findElement(root, '#siteqr', HTMLButtonElement).addEventListener('click', (e) =>
      openOverlay(
        e.currentTarget as HTMLElement,
        L.siteQr,
        `${qrSvg(location.origin + '/', `${L.siteQr}: ${location.host}`)}<p class="ov-text"><b>${esc(location.host)}</b><br>${L.scanToOpen}</p>`,
      ),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-forget]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.forget) rooms.forget(b.dataset.forget, b.dataset.role as Role);
        draw();
      }),
    );
  };
  const offLang = onLang(draw),
    offInstall = onInstallChange(draw);
  off = () => {
    offLang();
    offInstall();
    closeOverlay?.();
  };
  draw();
}
