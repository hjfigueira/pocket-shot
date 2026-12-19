import { t, getLang, setLang, onLang, type Lang } from './i18n';
import { profile, rooms, narratorKeys } from './store';
import { qrSvg } from './room/qr';
import { installMode, onInstallChange, promptInstall } from './pwa';
import { isRoomCode, normalizeCode, type Role } from '../../shared/protocol';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const langSwitch = () => `<div class="lang" role="group" aria-label="${t().language}">${(['pt', 'en'] as Lang[])
  .map((l) => `<button type="button" data-lang="${l}" aria-pressed="${getLang() === l}">${l.toUpperCase()}</button>`).join('')}</div>`;

let off: (() => void) | undefined;

/** Role choice comes first, then create or join. */
export function renderHome(root: HTMLElement, enter: (code: string, role: Role, name: string) => void, notice?: string, prefill?: string) {
  document.body.className = 'home';
  off?.();
  const p = profile.load();
  let code = prefill ?? '';
  let showQr = false;
  const draw = () => {
    const L = t();
    const recent = rooms.list().slice(0, 6);
    root.innerHTML = `<div class="home-wrap">
<header class="brand"><div><h1>Pocket Shot</h1><p>${L.appTag}</p></div>${langSwitch()}</header>
${notice ? `<p class="notice" role="alert">${esc(notice)}</p>` : ''}
<label class="fieldset"><span>${L.yourName}</span><input id="nm" maxlength="40" autocomplete="nickname" placeholder="${L.yourNamePh}" value="${esc(p.name)}"></label>
<fieldset class="roles"><legend>${L.iAm}</legend>
${(['player', 'gm'] as Role[]).map((r) => `<label class="role"><input type="radio" name="role" value="${r}"${p.role === r ? ' checked' : ''}><span><b>${r === 'gm' ? L.gm : L.player}</b><small>${r === 'gm' ? L.gmHint : L.playerHint}</small></span></label>`).join('')}
</fieldset>
<button type="button" class="primary" id="create">${L.createRoom}</button>
<div class="sep"><span>${L.or}</span></div>
<div class="joinrow"><label class="fieldset grow"><span>${L.roomCode}</span><input id="code" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text" placeholder="ABCD2345" value="${esc(code)}"></label><button type="button" class="primary" id="join">${L.join}</button></div>
<p class="err" id="err" role="alert"></p>
${installMode() ? `<div class="install"><button type="button" class="secondary" id="install">⤓ ${L.install}</button><p class="hint" id="install-hint" hidden>${L.installIos}</p></div>` : ''}
<div class="siteqr"><button type="button" class="secondary" id="siteqr" aria-expanded="${showQr}" aria-controls="siteqr-box">${showQr ? L.siteQrHide : L.siteQrShow}</button><div id="siteqr-box"${showQr ? '' : ' hidden'}>${showQr ? `${qrSvg(location.origin + '/', `${L.siteQr}: ${location.host}`)}<p><b>${esc(location.host)}</b><br>${L.scanToOpen}</p>` : ''}</div></div>
${recent.length ? `<section class="recent"><h2>${L.recent}</h2><ul>${recent.map((r) => `<li><button type="button" class="go" data-code="${r.code}" data-role="${r.role}"><b>${r.code}</b><span>${esc(r.name)} · ${r.role === 'gm' ? L.asGm : L.asPlayer}</span></button><button type="button" class="x" data-forget="${r.code}" data-role="${r.role}" aria-label="${L.forget} ${r.code}">✕</button></li>`).join('')}</ul></section>` : ''}
</div>`;
    const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
    const err = (m: string) => ($('#err').textContent = m);
    const read = () => {
      const name = $<HTMLInputElement>('#nm').value.replace(/\s+/g, ' ').trim();
      const role = (root.querySelector('input[name=role]:checked') as HTMLInputElement).value as Role;
      p.name = name; p.role = role; profile.save(p);
      if (!name) { err(L.needName); $('#nm').focus(); return null; }
      return { name, role };
    };
    root.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
    $<HTMLInputElement>('#nm').addEventListener('input', (e) => { p.name = (e.target as HTMLInputElement).value; profile.save(p); });
    root.querySelectorAll<HTMLInputElement>('input[name=role]').forEach((r) => r.addEventListener('change', () => { p.role = r.value as Role; profile.save(p); }));
    const codeIn = $<HTMLInputElement>('#code');
    codeIn.addEventListener('input', () => { code = codeIn.value = normalizeCode(codeIn.value); });
    codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#join').click(); });
    $('#create').addEventListener('click', async () => {
      const v = read(); if (!v) return;
      try {
        const res = await fetch('/api/rooms', { method: 'POST' });
        if (!res.ok) throw new Error(String(res.status));
        const { code: created, gmKey } = await res.json();
        // the creator holds the narrator key even when joining as a player, so they can come back as narrator
        narratorKeys.save(created, gmKey);
        enter(created, v.role, v.name);
      } catch { err(L.errors.create_failed); }
    });
    $('#join').addEventListener('click', () => {
      const v = read(); if (!v) return;
      if (!isRoomCode(code)) { err(L.needCode); codeIn.focus(); return; }
      enter(code, v.role, v.name);
    });
    root.querySelectorAll<HTMLButtonElement>('.recent .go').forEach((b) => b.addEventListener('click', () => {
      const e = rooms.get(b.dataset.code!, b.dataset.role as Role);
      if (e) enter(e.code, e.role, p.name.trim() || e.name);
    }));
    root.querySelector('#install')?.addEventListener('click', () => {
      if (installMode() === 'ios') { ($('#install-hint') as HTMLElement).hidden = false; return; }
      void promptInstall();
    });
    $('#siteqr').addEventListener('click', () => { showQr = !showQr; draw(); $('#siteqr').focus(); });
    root.querySelectorAll<HTMLButtonElement>('[data-forget]').forEach((b) => b.addEventListener('click', () => { rooms.forget(b.dataset.forget!, b.dataset.role as Role); draw(); }));
  };
  const offLang = onLang(draw), offInstall = onInstallChange(draw);
  off = () => { offLang(); offInstall(); };
  draw();
}
