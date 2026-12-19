import { Connection } from '../net';
import { t, setLang, onLang, rulePanels, ruleLabels, type Lang } from '../i18n';
import { langSwitch } from '../home';
import { rooms } from '../store';
import type { ClientMsg, Role, ServerMsg } from '../../../shared/protocol';
import { esc, initials } from './util';
import { showRollCard, openRollHistory } from './rolls';
import { qrSvg, roomUrl } from './qr';
import { installMode, onInstallChange, promptInstall } from '../pwa';
import type { Action, RoleView, RoleViewFactory, RoomContext, RoomState, Slide } from './view';

/**
 * The room screen shared by every role: connection, slide track and nav, presence, menu frame, rolls, toasts.
 * Role-specific UI comes from a RoleView (see view.ts); nothing here should check the role beyond
 * the join handshake and the saved-room bookkeeping.
 */
export class Room {
  private conn: Connection;
  private state: RoomState = { members: [], sheets: {}, rolls: [] };
  private view: RoleView;
  private cur = 0;
  private slides: Slide[] = [];
  private offLang: () => void;
  private offInstall = onInstallChange(() => this.drawMenu());
  private toastTimer?: number;

  constructor(private root: HTMLElement, private code: string, private role: Role, private name: string, private exit: (notice?: string) => void, makeView: RoleViewFactory) {
    document.body.className = 'in-room';
    this.view = makeView(this.context());
    this.offLang = onLang(() => this.render());
    this.render();
    this.conn = new Connection((m) => this.onMsg(m), () => this.join(), (on) => this.status(on));
    addEventListener('resize', this.fit);
    addEventListener('keydown', this.keys);
  }

  destroy() {
    this.conn.close();
    this.offLang();
    this.offInstall();
    removeEventListener('resize', this.fit);
    removeEventListener('keydown', this.keys);
    this.view.destroy?.();
  }

  private context(): RoomContext {
    return {
      code: this.code,
      state: this.state,
      send: (m: ClientMsg) => this.conn?.send(m) ?? false,
      toast: (msg) => this.toast(msg),
      rerender: () => this.render(),
      share: (url, text, copied) => void this.share(url, text, copied),
      showMember: (id) => { const i = this.slides.findIndex((s) => s.memberId === id); if (i >= 0) this.go(i); },
      exit: (notice) => this.exit(notice),
    };
  }

  // ---------- networking ----------
  private join() {
    const saved = rooms.get(this.code, this.role);
    this.conn.send({ t: 'join', code: this.code, role: this.role, name: this.name, token: saved?.token, ...this.view.joinFields?.() });
  }

  private onMsg(m: ServerMsg) {
    const L = t(), s = this.state;
    switch (m.t) {
      case 'joined':
        s.me = m.you; s.members = m.members; s.sheets = m.sheets; s.rolls = m.rolls;
        rooms.save({ code: m.code, role: this.role, name: this.name, token: m.token, lastAt: Date.now() });
        this.view.onJoined?.(m);
        this.render();
        break;
      case 'presence': s.members = m.members; this.drawAvatars(); this.drawNav(); break;
      case 'sheet': s.sheets[m.memberId] = m.sheet; break;
      case 'sheetRemoved': delete s.sheets[m.memberId]; break;
      case 'roll': s.rolls.push(m.roll); s.rolls = s.rolls.slice(-50); this.showRoll(m.roll); break;
      case 'kicked': rooms.forget(this.code, this.role); this.exit(L.kicked); return;
      case 'error':
        if (m.code === 'room_not_found' || m.code === 'room_full' || m.code === 'narrator_key') {
          if (m.code === 'room_not_found') rooms.forget(this.code, this.role);
          this.exit(L.errors[m.code]);
          return;
        }
        this.toast(L.errors[m.code] ?? L.errors.bad_request);
        break;
    }
    this.view.onMessage?.(m);
  }

  private status(online: boolean) {
    this.root.querySelector('.conn')?.classList.toggle('show', !online);
  }

  // ---------- layout ----------
  private render() {
    const L = t();
    const keep = this.slides[this.cur]?.memberId ?? this.cur;
    this.slides = [...this.view.slides()];
    rulePanels().forEach((html, i) => {
      const tmp = document.createElement('div'); tmp.innerHTML = html;
      this.slides.push({ label: ruleLabels()[i], el: tmp.firstElementChild as HTMLElement });
    });

    this.root.innerHTML = `<div class="topbar"><button type="button" class="codechip" aria-label="${L.roomQr}" aria-haspopup="dialog"><small>${L.code}</small>${this.code}</button><div class="avatars"></div></div>
<p class="conn" role="status">${L.offline}</p>
<div class="track" role="region" aria-label="${esc(L.sheet)}"></div>
<div class="rollcards" aria-live="polite"></div>
<nav aria-label="${L.sheet}"><div class="dots"></div><button type="button" class="more" aria-label="Menu" aria-expanded="false">⋯</button></nav>
<div class="menu" role="menu"></div><div class="pop" hidden></div><div class="toast" role="status"></div><div class="modal" hidden></div>`;
    const track = this.root.querySelector('.track')!;
    for (const s of this.slides) { const sec = document.createElement('section'); sec.className = 'slide'; sec.append(s.el); track.append(sec); }
    this.root.append(...(this.view.overlays?.() ?? []));
    this.status(this.conn?.online ?? true);
    this.drawAvatars(); this.drawNav(); this.drawMenu();

    track.addEventListener('scroll', () => {
      clearTimeout((track as HTMLElement & { _t?: number })._t);
      (track as HTMLElement & { _t?: number })._t = window.setTimeout(() => { this.cur = Math.round(track.scrollLeft / track.clientWidth); this.markNav(); }, 60);
    }, { passive: true });
    const chip = this.root.querySelector('.codechip') as HTMLElement;
    chip.addEventListener('click', (e) => { e.stopPropagation(); this.openCodePanel(chip); });
    const more = this.root.querySelector('.more') as HTMLButtonElement, menu = this.root.querySelector('.menu')!;
    more.addEventListener('click', () => { const o = !menu.classList.contains('open'); this.drawMenu(); menu.classList.toggle('open', o); more.setAttribute('aria-expanded', String(o)); });

    const idx = typeof keep === 'string' ? this.slides.findIndex((s) => s.memberId === keep) : keep;
    this.cur = Math.max(0, Math.min(this.slides.length - 1, idx < 0 ? 0 : idx));
    this.fit();
  }

  private keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).matches?.('input,textarea')) return;
    if (e.key === 'ArrowRight') this.go(this.cur + 1);
    if (e.key === 'ArrowLeft') this.go(this.cur - 1);
  };

  private fit = () => {
    const nav = (this.root.querySelector('nav') as HTMLElement)?.offsetHeight ?? 46;
    const top = (this.root.querySelector('.topbar') as HTMLElement)?.offsetHeight ?? 44;
    const W = innerWidth, H = innerHeight - nav - top, pad = Math.min(10, W * 0.02);
    let s = Math.min((W - 2 * pad) / 374.17, (H - 2 * pad) / 793.7);
    if (s < 0.8) s = Math.min((W - 2 * pad) / 374.17, 1.6);
    const r = document.documentElement.style;
    r.setProperty('--s', s.toFixed(4)); r.setProperty('--pad', pad + 'px'); r.setProperty('--top', top + 'px');
    this.go(this.cur, false);
  };

  private go(i: number, smooth = true) {
    const track = this.root.querySelector('.track') as HTMLElement | null;
    if (!track) return;
    this.cur = Math.max(0, Math.min(this.slides.length - 1, i));
    track.scrollTo({ left: this.cur * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    this.markNav();
  }

  private drawNav() {
    const dots = this.root.querySelector('.dots');
    if (!dots) return;
    dots.innerHTML = this.slides.map((s, i) => {
      const m = s.memberId ? this.state.members.find((x) => x.id === s.memberId) : undefined;
      return `<button type="button" data-i="${i}" class="${m ? 'who' + (m.online ? '' : ' off') : ''}" title="${esc(m?.name ?? s.label)}">${esc(s.label)}</button>`;
    }).join('');
    dots.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => this.go(Number(b.dataset.i))));
    this.markNav();
  }
  private markNav() {
    this.root.querySelectorAll('.dots button').forEach((b, j) => {
      b.setAttribute('aria-current', String(j === this.cur));
      if (j === this.cur) (b as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  /** A button for an Action; confirm actions ask for a second tap. `done` runs after the action. */
  private actionButton(a: Action, done: () => void) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = a.label;
    b.addEventListener('click', () => {
      if (a.confirm && !b.classList.contains('warn')) { b.classList.add('warn'); b.textContent = t().tapAgain; return; }
      done(); a.run();
    });
    return b;
  }

  // ---------- presence ----------
  private drawAvatars() {
    const L = t(), box = this.root.querySelector('.avatars');
    if (!box) return;
    const list = [...this.state.members].sort((a, b) => Number(b.online) - Number(a.online));
    box.innerHTML = list.map((m) => `<button type="button" class="av${m.online ? '' : ' off'}${m.role === 'gm' ? ' gm' : ''}${m.id === this.state.me?.id ? ' me' : ''}" data-id="${esc(m.id)}" aria-label="${esc(m.name)} (${m.role === 'gm' ? L.gm : L.player}, ${m.online ? L.online : L.offlineNow})">${esc(initials(m.name))}</button>`).join('');
    box.querySelectorAll<HTMLButtonElement>('.av').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.openPop(b); }));
  }

  /** The shared popover, below `anchor`; `fill` builds its content. A tap outside closes it. */
  private popClose?: (e: Event) => void;
  private showPop(anchor: HTMLElement, cls: string, fill: (pop: HTMLElement, close: () => void) => void) {
    const pop = this.root.querySelector('.pop') as HTMLElement;
    if (this.popClose) removeEventListener('click', this.popClose, true);
    const close = () => { pop.hidden = true; if (this.popClose) removeEventListener('click', this.popClose, true); this.popClose = undefined; };
    pop.className = 'pop ' + cls;
    pop.removeAttribute('role'); pop.removeAttribute('aria-label');
    pop.innerHTML = '';
    fill(pop, close);
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.top = r.bottom + 6 + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left - 10)) + 'px';
    this.popClose = (e: Event) => { if (!pop.contains(e.target as Node)) close(); };
    setTimeout(() => this.popClose && addEventListener('click', this.popClose, true));
  }

  /** Member card: name, role, presence and the role's actions on that member. */
  private openPop(anchor: HTMLElement) {
    const L = t(), m = this.state.members.find((x) => x.id === anchor.dataset.id);
    if (!m) return;
    this.showPop(anchor, '', (pop, close) => {
      pop.innerHTML = `<p><b>${esc(m.name)}</b>${m.id === this.state.me?.id ? ` (${L.you})` : ''}<br><small>${m.role === 'gm' ? L.gm : L.player} · ${m.online ? L.online : L.offlineNow}</small></p>`;
      pop.append(...(this.view.memberActions?.(m) ?? []).map((a) => this.actionButton(a, close)));
    });
  }

  /** Room code panel: a QR code linking to the room, the code, and Share. */
  private openCodePanel(anchor: HTMLElement) {
    const L = t(), url = roomUrl(this.code);
    this.showPop(anchor, 'codepop', (pop, close) => {
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', L.roomQr);
      pop.innerHTML = `${qrSvg(url, `${L.roomQr}: ${url}`)}<p class="pcode">${esc(this.code)}</p><small>${L.scanToJoin}</small>`;
      pop.append(this.actionButton({ label: L.share, run: () => this.share(url, `${L.code} ${this.code}`, `${L.copied}: ${this.code}`) }, close));
    });
  }

  // ---------- menu ----------
  private drawMenu() {
    const L = t(), menu = this.root.querySelector('.menu') as HTMLElement;
    if (!menu) return;
    const close = () => menu.classList.remove('open');
    menu.innerHTML = `<p>${this.view.menuNote?.() ?? ''}</p>${langSwitch()}`;
    menu.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
    const items: Action[] = [
      { label: `${L.share} · ${this.code}`, run: () => this.share(roomUrl(this.code), `${L.code} ${this.code}`, `${L.copied}: ${this.code}`) },
      { label: L.rolls, run: () => openRollHistory(this.root.querySelector('.modal') as HTMLElement, this.state.rolls) },
      ...(this.view.menuItems?.() ?? []),
      ...(installMode() ? [{ label: `⤓ ${L.install}`, run: () => (installMode() === 'ios' ? this.toast(L.installIos) : void promptInstall()) }] : []),
      { label: L.leave, run: () => { this.conn.send({ t: 'leave', deleteSheet: false }); this.exit(); } },
      ...(this.view.leaveItems?.() ?? []),
    ];
    menu.append(...items.map((a) => this.actionButton(a, close)));
  }

  private async share(url: string, text: string, copied: string) {
    try {
      if (navigator.share) { await navigator.share({ title: 'Pocket Shot', text, url }); return; }
      await navigator.clipboard.writeText(url); this.toast(copied);
    } catch { /* user cancelled */ }
  }

  private toast(msg: string) {
    const el = this.root.querySelector('.toast') as HTMLElement;
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 3500);
  }

  private showRoll(r: Parameters<typeof showRollCard>[1]) {
    const box = this.root.querySelector('.rollcards');
    if (box) showRollCard(box, r);
  }
}
