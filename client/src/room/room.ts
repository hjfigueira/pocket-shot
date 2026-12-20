import { Connection } from '../net';
import { t, setLang, onLang, rulePanels, ruleLabels, errorText, type Lang } from '../i18n';
import { langSwitch, type HomeNotice } from '../home';
import { rooms, profile, settings } from '../store';
import { confirmDialog } from '../dialog';
import type { ClientMsg, Member, Role, ServerMsg } from '../../../shared/protocol';
import type { EnterOpts } from '../main';
import { esc, findElement, initials, omitKey } from './util';
import { showRollCard, openRollHistory } from './rolls';
import { qrSvg, roomUrl } from './qr';
import { openKeyScreen } from './keyscreen';
import { installMode, onInstallChange, promptInstall } from '../pwa';
import type { Action, RoleView, RoleViewFactory, RoomContext, RoomState, Slide } from './view';

/**
 * The room screen shared by every role: connection, slide track and nav, presence, menu frame, rolls, toasts.
 * Role-specific UI comes from a RoleView (see view.ts); nothing here should check the role beyond
 * the join handshake and the saved-room bookkeeping.
 */
export class Room {
  /** Undefined only during the first render, which runs before the connection is opened. */
  private conn?: Connection;
  private state: RoomState = { members: [], sheets: {}, rolls: [] };
  private view: RoleView;
  private cur = 0;
  private slides: Slide[] = [];
  private offLang: () => void;
  private offInstall = onInstallChange(() => this.drawMenu());
  private toastTimer?: number;
  /** The key the last 'join' carried; none means a first join on this device. */
  private sentToken?: string;
  /**
   * True between 'joined' and the next (re)connect. Until then the views' messages are not sent: after a reconnect
   * the server may answer as another character (see join()), and an edit queued for the old one must not reach it.
   */
  private confirmed = false;
  /** Opened by recovering with a typed User ID: the first join asks for a new key (ADR 02.04); cleared once joined. */
  private recoverPending: boolean;
  private closeKeyScreen?: () => void;

  constructor(
    private root: HTMLElement,
    private code: string,
    private role: Role,
    private name: string,
    private exit: (notice?: HomeNotice) => void,
    makeView: RoleViewFactory,
    opts: EnterOpts = {},
  ) {
    this.recoverPending = !!opts.recover;
    document.body.className = 'in-room';
    this.view = makeView(this.context());
    this.offLang = onLang(() => this.render());
    this.render();
    this.conn = new Connection(
      (m) => this.onMsg(m),
      () => this.join(),
      (on) => this.status(on),
    );
    addEventListener('resize', this.fit);
    addEventListener('keydown', this.keys);
  }

  destroy() {
    this.conn?.close();
    this.offLang();
    this.offInstall();
    removeEventListener('resize', this.fit);
    removeEventListener('keydown', this.keys);
    this.closeKeyScreen?.();
    this.view.destroy?.();
  }

  private context(): RoomContext {
    return {
      code: this.code,
      state: this.state,
      send: (m: ClientMsg) => this.confirmed && (this.conn?.send(m) ?? false),
      toast: (msg) => this.toast(msg),
      rerender: () => this.render(),
      redrawMembers: () => {
        this.drawAvatars();
        this.drawNav();
        this.refreshPop();
      },
      share: (url, text, copied) => void this.share(url, text, copied),
      forgetSaved: () => rooms.forgetKey(this.code, this.role, this.sentToken),
      showMember: (id) => {
        const i = this.slides.findIndex((s) => s.memberId === id);
        if (i >= 0) this.go(i);
      },
      exit: (notice) => this.exit(notice),
    };
  }

  // ---------- networking ----------
  /**
   * Joins with the key this device holds for the room. On a reconnect the tab follows the saved character, with the
   * name stored for it: another tab may have switched this device to someone else, and this tab's old name must not
   * rename them. If the saved key is gone, a tab that already joined keeps its own key, so a key that stopped
   * working is reported instead of silently making a new character.
   */
  private join() {
    this.confirmed = false;
    const saved = rooms.get(this.code, this.role);
    if (this.state.me) {
      if (saved?.token) this.name = saved.name;
      this.sentToken = saved?.token ?? this.sentToken;
    } else {
      this.sentToken = saved?.token;
    }
    this.conn?.send({
      t: 'join',
      code: this.code,
      role: this.role,
      name: this.name,
      token: this.sentToken,
      ...(this.recoverPending ? { recover: true as const } : {}),
      ...this.view.joinFields?.(),
    });
  }

  private onMsg(m: ServerMsg) {
    const L = t(),
      s = this.state;
    switch (m.t) {
      case 'joined': {
        // a join without a saved key made a new member, and a recovery made a new key: show it (reconnects and returns send the key).
        // A recovery with the creator's key keeps the key (ADR 02.03), so nothing new to show then.
        const recovered = this.recoverPending && m.token !== this.sentToken,
          showKey = !this.sentToken || recovered;
        this.recoverPending = false;
        this.confirmed = true;
        s.me = m.you;
        s.members = m.members;
        s.sheets = m.sheets;
        s.rolls = m.rolls;
        this.name = m.you.name;
        rooms.saveIfMine(
          {
            code: m.code,
            role: this.role,
            name: m.you.name,
            token: m.token,
            memberId: m.you.id,
            keyCreatedAt: m.keyCreatedAt,
            lastAt: Date.now(),
          },
          this.sentToken,
        );
        this.sentToken = m.token;
        this.view.onJoined?.(m);
        this.render();
        if (showKey) this.showKey(m.you.name, m.token, m.keyCreatedAt, recovered);
        break;
      }
      case 'presence':
        s.members = m.members;
        this.drawAvatars();
        this.drawNav();
        this.refreshPop();
        break;
      case 'newKey':
        if (!s.me || m.memberId !== s.me.id) break; // a key a narrator gave a player: the narrator view shows it
        rooms.saveIfMine(
          {
            code: this.code,
            role: this.role,
            name: s.me.name,
            token: m.token,
            memberId: s.me.id,
            keyCreatedAt: m.keyCreatedAt,
            lastAt: Date.now(),
          },
          this.sentToken,
        );
        this.sentToken = m.token;
        this.showKey(s.me.name, m.token, m.keyCreatedAt);
        break;
      case 'sheet':
        s.sheets[m.memberId] = m.sheet;
        break;
      case 'sheetRemoved':
        s.sheets = omitKey(s.sheets, m.memberId);
        break;
      case 'roll':
        s.rolls.push(m.roll);
        s.rolls = s.rolls.slice(-50);
        this.showRoll(m.roll);
        break;
      case 'kicked':
        rooms.forgetKey(this.code, this.role, this.sentToken, { narratorKey: true });
        this.exit(L.kicked);
        return;
      case 'error':
        if (m.code === 'key_invalid') {
          rooms.forgetKey(this.code, this.role, this.sentToken);
          // "Join as a new character" on the home screen joins with the same role
          profile.save({ ...profile.load(), role: this.role });
          this.exit({ text: L.errors.key_invalid, joinNew: { code: this.code } });
          return;
        }
        if (m.code === 'room_not_found' || m.code === 'room_full' || m.code === 'narrator_key') {
          if (m.code === 'room_not_found') rooms.forget(this.code, this.role);
          this.exit(L.errors[m.code]);
          return;
        }
        this.toast(errorText(m.code));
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
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      this.slides.push({ label: ruleLabels()[i] ?? '', el: tmp.firstElementChild as HTMLElement });
    });

    this.root.innerHTML = `<div class="topbar"><button type="button" class="codechip" aria-label="${L.roomQr}" aria-haspopup="dialog"><small>${L.code}</small>${this.code}</button><div class="avatars"></div></div>
<p class="conn" role="status">${L.offline}</p>
<div class="track" role="region" aria-label="${esc(L.sheet)}"></div>
<div class="rollcards" aria-live="polite"></div>
<nav aria-label="${L.sheet}"><div class="dots"></div><button type="button" class="more" aria-label="Menu" aria-expanded="false" data-a="menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button></nav>
<div class="menu" role="menu"></div><div class="pop" hidden></div><div class="toast" role="status"></div><div class="modal" hidden></div>`;
    const track = findElement(this.root, '.track', HTMLDivElement);
    for (const s of this.slides) {
      const sec = document.createElement('section');
      sec.className = 'slide';
      sec.append(s.el);
      track.append(sec);
    }
    this.root.append(...(this.view.overlays?.() ?? []));
    this.status(this.conn?.online ?? true);
    this.drawAvatars();
    this.drawNav();
    this.drawMenu();

    track.addEventListener(
      'scroll',
      () => {
        clearTimeout((track as HTMLDivElement & { _t?: number })._t);
        (track as HTMLDivElement & { _t?: number })._t = window.setTimeout(() => {
          this.cur = Math.round(track.scrollLeft / track.clientWidth);
          this.markNav();
        }, 60);
      },
      { passive: true },
    );
    const chip = findElement(this.root, '.codechip', HTMLButtonElement);
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openCodePanel(chip);
    });
    const more = findElement(this.root, '.more', HTMLButtonElement),
      menu = findElement(this.root, '.menu', HTMLDivElement);
    more.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const o = !menu.classList.contains('open');
      this.drawMenu();
      menu.classList.toggle('open', o);
      more.setAttribute('aria-expanded', String(o));
    });

    const idx = typeof keep === 'string' ? this.slides.findIndex((s) => s.memberId === keep) : keep;
    this.cur = Math.max(0, Math.min(this.slides.length - 1, idx < 0 ? 0 : idx));
    this.fit();
  }

  private keys = (e: KeyboardEvent) => {
    if (e.target instanceof Element && e.target.matches('input,textarea')) return;
    if (e.key === 'ArrowRight') this.go(this.cur + 1);
    if (e.key === 'ArrowLeft') this.go(this.cur - 1);
  };

  private fit = () => {
    const nav = this.root.querySelector<HTMLElement>('nav')?.offsetHeight ?? 46;
    const top = this.root.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 44;
    const W = innerWidth,
      H = innerHeight - nav - top,
      pad = Math.min(10, W * 0.02);
    let s = Math.min((W - 2 * pad) / 374.17, (H - 2 * pad) / 793.7);
    if (s < 0.8) s = Math.min((W - 2 * pad) / 374.17, 1.6);
    const r = document.documentElement.style;
    r.setProperty('--s', s.toFixed(4));
    r.setProperty('--pad', `${pad}px`);
    r.setProperty('--top', `${top}px`);
    this.go(this.cur, false);
  };

  private go(i: number, smooth = true) {
    const track = this.root.querySelector<HTMLElement>('.track');
    if (!track) return;
    this.cur = Math.max(0, Math.min(this.slides.length - 1, i));
    track.scrollTo({ left: this.cur * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    this.markNav();
  }

  private drawNav() {
    const dots = this.root.querySelector('.dots');
    if (!dots) return;
    dots.innerHTML = this.slides
      .map((s, i) => {
        const m = s.memberId ? this.state.members.find((x) => x.id === s.memberId) : undefined;
        return `<button type="button" data-i="${i}" class="${m ? 'who' + (m.online ? '' : ' off') : ''}" title="${esc(m?.name ?? s.label)}">${esc(s.label)}</button>`;
      })
      .join('');
    dots
      .querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) => b.addEventListener('click', () => this.go(Number(b.dataset.i))));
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
    b.type = 'button';
    b.textContent = a.label;
    b.addEventListener('click', () => {
      if (a.confirm && !b.classList.contains('warn')) {
        b.classList.add('warn');
        b.textContent = t().tapAgain;
        return;
      }
      done();
      a.run();
    });
    return b;
  }

  // ---------- presence ----------
  private drawAvatars() {
    const L = t(),
      box = this.root.querySelector('.avatars');
    if (!box) return;
    const list = [...this.state.members].sort((a, b) => Number(b.online) - Number(a.online));
    box.innerHTML = list
      .map(
        (m) =>
          `<button type="button" class="av${m.online ? '' : ' off'}${m.role === 'gm' ? ' gm' : ''}${m.id === this.state.me?.id ? ' me' : ''}" data-id="${esc(m.id)}" aria-label="${esc(m.name)} (${m.role === 'gm' ? L.gm : L.player}, ${m.online ? L.online : L.offlineNow})">${esc(initials(m.name))}</button>`,
      )
      .join('');
    box.querySelectorAll<HTMLButtonElement>('.av').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openPop(b);
      }),
    );
  }

  /** The shared popover, below `anchor`; `fill` builds its content. A tap outside closes it. */
  private popClose?: (e: Event) => void;
  private showPop(anchor: HTMLElement, cls: string, fill: (pop: HTMLElement, close: () => void) => void) {
    const pop = this.root.querySelector('.pop') as HTMLElement;
    if (this.popClose) removeEventListener('click', this.popClose, true);
    const close = () => {
      pop.hidden = true;
      if (this.popClose) removeEventListener('click', this.popClose, true);
      this.popClose = undefined;
    };
    pop.className = 'pop ' + cls;
    delete pop.dataset.member;
    pop.removeAttribute('role');
    pop.removeAttribute('aria-label');
    pop.innerHTML = '';
    fill(pop, close);
    pop.hidden = false;
    const r = anchor.getBoundingClientRect(),
      w = pop.offsetWidth;
    pop.style.top = `${r.bottom + 6}px`;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left - 10))}px`;
    this.popClose = (e: Event) => {
      if (!pop.contains(e.target as Node)) close();
    };
    setTimeout(() => this.popClose && addEventListener('click', this.popClose, true));
  }

  /** Member card: name, role, presence, the role's details and its actions on that member. */
  private openPop(anchor: HTMLElement) {
    const m = this.state.members.find((x) => x.id === anchor.dataset.id);
    if (!m) return;
    this.showPop(anchor, '', (pop, close) => {
      pop.dataset.member = m.id;
      pop.innerHTML = `<p class="mhead"></p><div class="minfo"></div>`;
      this.fillMemberText(pop, m);
      pop.append(...(this.view.memberActions?.(m) ?? []).map((a) => this.actionButton(a, close)));
    });
  }

  private fillMemberText(pop: HTMLElement, m: Member) {
    const L = t();
    (pop.querySelector('.mhead') as HTMLElement).innerHTML =
      `<b>${esc(m.name)}</b>${m.id === this.state.me?.id ? ` (${L.you})` : ''}<br><small>${m.role === 'gm' ? L.gm : L.player} · ${m.online ? L.online : L.offlineNow}</small>`;
    const info = pop.querySelector('.minfo') as HTMLElement;
    info.innerHTML = this.view.memberInfo?.(m) ?? '';
    info.hidden = !info.innerHTML;
  }

  /**
   * Updates the open member card's texts after presence or details changed. The buttons stay as they are,
   * so a pending "tap again" is not lost; a member who left the room closes the card.
   */
  private refreshPop() {
    const pop = this.root.querySelector<HTMLElement>('.pop');
    if (!pop || pop.hidden || !pop.dataset.member) return;
    const m = this.state.members.find((x) => x.id === pop.dataset.member);
    if (!m) {
      pop.hidden = true;
      return;
    }
    this.fillMemberText(pop, m);
  }

  /** Room code panel: a QR code linking to the room, the code, and Share. */
  private openCodePanel(anchor: HTMLElement) {
    const L = t(),
      url = roomUrl(this.code);
    this.showPop(anchor, 'codepop', (pop, close) => {
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', L.roomQr);
      pop.innerHTML = `${qrSvg(url, `${L.roomQr}: ${url}`)}<p class="pcode">${esc(this.code)}</p><small>${L.scanToJoin}</small>`;
      pop.append(
        this.actionButton(
          { label: L.share, run: () => void this.share(url, `${L.code} ${this.code}`, `${L.copied}: ${this.code}`) },
          close,
        ),
      );
    });
  }

  // ---------- menu ----------
  private drawMenu() {
    const L = t(),
      menu = this.root.querySelector<HTMLElement>('.menu');
    if (!menu) return;
    const close = () => menu.classList.remove('open');
    const threeD = settings.load().threeDdice;
    menu.innerHTML = `<p>${this.view.menuNote?.() ?? ''}</p>${langSwitch()}
<div class="dice3d-toggle"><label><input type="checkbox" data-a="3ddice" aria-checked="${threeD}"${threeD ? ' checked' : ''}> ${L.threeDDice}<small>${L.threeDDiceHint}</small></label></div>`;
    menu
      .querySelectorAll<HTMLButtonElement>('[data-lang]')
      .forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang as Lang)));
    const toggle = menu.querySelector<HTMLInputElement>('[data-a="3ddice"]');
    if (toggle) {
      toggle.addEventListener('change', () => {
        settings.save({ threeDdice: toggle.checked });
      });
    }
    const items: Action[] = [
      {
        label: `${L.share} · ${this.code}`,
        run: () => void this.share(roomUrl(this.code), `${L.code} ${this.code}`, `${L.copied}: ${this.code}`),
      },
      {
        label: L.rolls,
        run: () => openRollHistory(this.root.querySelector('.modal') as HTMLElement, this.state.rolls),
      },
      ...(this.view.menuItems?.() ?? []),
      { label: L.recoveryKey, run: () => this.showSavedKey() },
      { label: L.newKey, run: () => void this.askNewKey() },
      ...(installMode()
        ? [
            {
              label: `⤓ ${L.install}`,
              run: () => (installMode() === 'ios' ? this.toast(L.installIos) : void promptInstall()),
            },
          ]
        : []),
      {
        label: L.leave,
        run: () => {
          this.conn?.send({ t: 'leave', deleteSheet: false });
          this.exit();
        },
      },
      ...(this.view.leaveItems?.() ?? []),
    ];
    menu.append(...items.map((a) => this.actionButton(a, close)));
  }

  // ---------- recovery key ----------
  /** The recovery key of the character this device plays now (it may differ from this tab's until it reconnects). */
  private showSavedKey() {
    const saved = rooms.get(this.code, this.role);
    if (saved?.token) this.showKey(saved.name, saved.token, saved.keyCreatedAt);
  }

  /** `recovered`: the key was just made by recovering with a typed User ID, so the old one no longer works. */
  private showKey(name: string, token: string, createdAt: number | undefined, recovered = false) {
    this.closeKeyScreen?.();
    this.closeKeyScreen = openKeyScreen({ code: this.code, name, token, createdAt, recovered });
  }

  private async askNewKey() {
    const L = t();
    if (!(await confirmDialog(L.newKeyWarn, L.confirm, L.cancel))) return;
    if (!this.conn?.send({ t: 'renewKey' })) this.toast(L.offline);
  }

  private async share(url: string, text: string, copied: string) {
    try {
      // not every browser can share (desktop Firefox); those copy the link instead
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Pocket Shot', text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      this.toast(copied);
    } catch {
      /* user cancelled */
    }
  }

  private toast(msg: string) {
    const el = this.root.querySelector<HTMLElement>('.toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 3500);
  }

  private showRoll(r: Parameters<typeof showRollCard>[1]) {
    const box = this.root.querySelector('.rollcards');
    if (box) showRollCard(box, r);
  }
}
