import { Connection } from '../net';
import { t, setLang, onLang, rulePanels, ruleLabels, errorText, type Lang } from '../i18n';
import type { HomeNotice } from '../home';
import { cleanName } from '../home/form';
import { langSwitch } from '../home/parts';
import { rooms, narratorKeys, profile, settings, userId, idChange, forgetCount, USER_ID_STORAGE_KEY } from '../store';
import { cancelDialog, confirmDialog } from '../dialog';
import type { ClientMsg, ErrorCode, Member, Role, ServerMsg } from '../../../shared/protocol';
import type { EnterOpts } from '../main';
import { afterIdChanged, joinRequest, type JoinKeys } from '../userid';
import { esc, findElement, initials, omitKey } from './util';
import { showRollCard, openRollHistory } from './rolls';
import { qrSvg, roomUrl } from './qr';
import { openKeyScreen } from './keyscreen';
import { installMode, onInstallChange, promptInstall } from '../pwa';
import type { Action, RoleView, RoleViewFactory, RoomContext, RoomState, Slide } from './view';

/** How long to wait for the server before saying so. */
const ENTER_WAIT_MS = 2500;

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
  /** The keys the last 'join' carried. */
  private sent?: JoinKeys;
  /**
   * True between 'joined' and the next (re)connect. Until then the views' messages are not sent: after a reconnect
   * the server may answer as another character (see join()), and an edit queued for the old one must not reach it.
   */
  private confirmed = false;
  /** Another person's User ID typed on the home screen; it becomes the device's ID only once it finds a character (S2-1). */
  private typedId?: string;
  /** An old per-room key typed on the home screen or from an old `#k=` link, used for the first join only (01.08). */
  private legacyKey?: string;
  /** The device expected its own character here (Recent rooms or a typed ID): a new one gets the Q15 notice. */
  private expected: boolean;
  /** This device's narrator key was refused before this join; the player is told once. */
  private linkRefused: boolean;
  /** The saved per-room key got key_invalid: from then on this tab joins with the device's User ID (01.08). */
  private savedKeyFailed = false;
  /** The member this tab plays: known before 'joined' when the room was opened again in another role. */
  private memberId?: string;
  /** Undefined when the device had already forgotten its ID before this room was opened again in another role. */
  private forgetsAtStart?: number = forgetCount();
  /** Waiting for another tab of this device to store the new User ID after a change (see afterIdChanged). */
  private holding = false;
  private holdTimer?: number;
  private closeKeyScreen?: () => void;
  /** The server has not let us in within ENTER_WAIT_MS, so the phone may be offline (see render). */
  private slow = false;
  private slowTimer = window.setTimeout(() => this.onSlow(), ENTER_WAIT_MS);

  constructor(
    private root: HTMLElement,
    private code: string,
    private role: Role,
    private name: string,
    private exit: (notice?: HomeNotice) => void,
    makeView: RoleViewFactory,
    opts: EnterOpts = {},
    /** Opens the room again in the role this User ID already has there (Q14), or as a player (see onError). */
    private reopen: (role: Role, opts: EnterOpts) => void = () => undefined,
  ) {
    this.typedId = opts.typedId;
    this.legacyKey = opts.legacyKey;
    this.expected = !!opts.expected;
    this.linkRefused = !!opts.linkRefused;
    this.memberId = opts.memberId;
    if (opts.forgottenKeys) {
      this.sent = opts.forgottenKeys;
      this.forgetsAtStart = undefined;
    }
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
    addEventListener('storage', this.onStorage);
  }

  /**
   * Sends an edit that still waits, for a user who is leaving. Not part of destroy(): once the server ended the access
   * it refuses the edit, but this device would already have marked it as saved.
   */
  sendPending() {
    this.view.sendPending?.();
  }

  destroy() {
    cancelDialog();
    clearTimeout(this.slowTimer);
    this.conn?.close();
    this.offLang();
    this.offInstall();
    clearTimeout(this.holdTimer);
    removeEventListener('resize', this.fit);
    removeEventListener('keydown', this.keys);
    removeEventListener('storage', this.onStorage);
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
      forgetSaved: () => rooms.forgetKey(this.code, this.role, this.sentKey()),
      showMember: (id) => {
        const i = this.slides.findIndex((s) => s.memberId === id);
        if (i >= 0) this.go(i);
      },
      usePreviousId: () => {
        this.typedId = undefined;
        this.sent = undefined;
        this.state.notFound = undefined;
        this.join();
      },
      exit: (notice) => this.exit(notice),
    };
  }

  // ---------- networking ----------
  /** The key the last join carried, as the saved entry holds it. */
  private sentKey() {
    return this.sent?.userId ?? this.sent?.token;
  }

  /** True once another tab made the device forget the ID this tab plays with (ADR 02.09). */
  private deviceForgot() {
    return forgetCount() !== this.forgetsAtStart;
  }

  /** The device's User ID; undefined once the device forgot the one this tab plays with, although it has a new one. */
  private deviceId() {
    return this.deviceForgot() ? undefined : userId.get();
  }

  /** True when this tab plays with the device's User ID, so "My User ID" and "Change my User ID" apply to it. */
  private playsDeviceId() {
    return this.confirmed && !!this.sent?.userId && this.sent.userId === this.deviceId();
  }

  /**
   * Joins with the device's User ID, a typed one, or a saved per-room key that moves to the device's ID (see
   * joinRequest). Every reconnect reads storage again, so a tab follows another tab that switched or changed the ID.
   * When another tab made the device forget its ID, this one keeps playing with the keys it has (ADR 02.09).
   */
  private join() {
    this.confirmed = false;
    if (this.holding) return;
    if (!this.sent || this.deviceId()) {
      this.sent = joinRequest({
        typedId: this.typedId,
        legacyKey: this.legacyKey,
        saved: this.savedKeyFailed ? undefined : rooms.get(this.code, this.role),
        deviceId: () => userId.ensure(),
      });
    }
    this.conn?.send({
      t: 'join',
      code: this.code,
      role: this.role,
      name: this.name,
      ...this.sent,
      ...this.view.joinFields?.(),
    });
  }

  private onMsg(m: ServerMsg) {
    const L = t(),
      s = this.state;
    switch (m.t) {
      case 'joined':
        if (!this.onJoined(m)) return;
        break;
      case 'presence':
        s.members = m.members;
        this.drawAvatars();
        this.drawNav();
        this.refreshPop();
        break;
      case 'newKey':
        if (!s.me || m.memberId !== s.me.id) break;
        // the reply to this tab's own "Change my User ID": every room of this device now uses the new ID. Without the
        // marker the device was made to forget its ID meanwhile (ADR 02.09), so the new one is only shown.
        if (idChange.read()) {
          userId.save(m.token);
          idChange.end();
        }
        this.sent = { userId: m.token };
        this.saveEntry(m.token, m.keyCreatedAt);
        this.showKey(m.token);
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
        rooms.forgetKey(this.code, this.role, this.sentKey(), { narratorKey: true });
        this.exit(L.kicked);
        return;
      case 'error':
        if (this.onError(m.code)) return;
        break;
    }
    this.view.onMessage?.(m);
  }

  /** Handles 'joined'; false when this room is gone (it reopened in another role). */
  private onJoined(m: Extract<ServerMsg, { t: 'joined' }>): boolean {
    const s = this.state;
    const moved = !!this.sent?.adopt && m.token === this.sent.adopt;
    // a typed ID that found its character becomes the device's ID; one that made a new character does not (S2-1), also
    // when the tab reconnects and finds the character it made itself
    const reconnected = this.memberId === m.you.id;
    if (this.typedId && !m.created && !reconnected) {
      userId.save(this.typedId);
      this.typedId = undefined;
    }
    // the role this User ID already has in the room wins over the one asked for (Q14); a narrator may also have
    // changed it while this tab was in the room (ADR 03.10). An old per-room key that still works is used again
    if (m.you.role !== this.role) {
      this.reopen(m.you.role, {
        expected: true,
        typedId: this.typedId,
        memberId: this.memberId,
        legacyKey: moved ? undefined : this.sent?.token,
        forgottenKeys: this.deviceForgot() ? this.sent : undefined,
      });
      return false;
    }
    // the home screen may send a stand-in name, so a device without a name takes the one of the character it found.
    // A character with the very name sent is one that this device made itself, with the stand-in name
    const saved = profile.load();
    if (!m.created && m.you.name !== this.name && !cleanName(saved.name)) profile.save({ ...saved, name: m.you.name });
    // an ID this device made but never used has no character to go back to
    const previous = this.typedId !== undefined && this.deviceId() !== undefined && userId.shown();
    if (m.created && m.you.role === 'player' && (this.expected || this.typedId)) s.notFound = { previous };
    else if (s.me?.id !== m.you.id) s.notFound = undefined;
    this.legacyKey = undefined;
    this.expected = true;
    this.confirmed = true;
    s.me = m.you;
    this.memberId = m.you.id;
    s.members = m.members;
    s.sheets = m.sheets;
    s.rolls = m.rolls;
    this.name = m.you.name;
    // a typed ID that found no character is not this device's: Recent rooms keep the device's own character
    if (!this.typedId) this.saveEntry(m.token, m.keyCreatedAt);
    // the old key is used up: from now on this tab plays with the device's ID
    if (moved) this.sent = { userId: m.token };
    this.view.onJoined?.(m);
    this.render();
    if (moved && !userId.movedShown()) {
      userId.markMovedShown();
      this.showKey(m.token, { moved: true, entering: true });
    } else if (m.token === this.deviceId() && !userId.shown()) {
      userId.markShown();
      this.showKey(m.token, { entering: true });
    } else {
      this.tellLinkRefused();
    }
    return true;
  }

  /** Says once that the narrator link did not work; the User ID screen would cover it, so it waits until that closes. */
  private tellLinkRefused() {
    if (!this.linkRefused) return;
    this.linkRefused = false;
    this.toast(t().errors.narrator_key);
  }

  /**
   * Saves this room in Recent rooms with the key it plays with, unless another tab saved someone else meanwhile or
   * made the device forget its ID (ADR 02.09).
   */
  private saveEntry(token: string, keyCreatedAt: number) {
    const me = this.state.me;
    if (!me || !this.deviceId()) return;
    rooms.saveIfMine(
      {
        code: this.code,
        role: this.role,
        name: me.name,
        token,
        ...(token === this.deviceId() ? { usesDeviceId: true as const } : {}),
        memberId: me.id,
        keyCreatedAt,
        lastAt: Date.now(),
      },
      this.sentKey(),
    );
  }

  /** Handles an error from the server; true when the room screen is left. */
  private onError(code: ErrorCode): boolean {
    const L = t();
    if (code === 'key_invalid') {
      // a saved per-room key that no longer works: drop it and come in with the device's ID (01.08), if it has one
      if (this.sent?.token && !this.legacyKey && this.deviceId()) {
        rooms.forgetKey(this.code, this.role, this.sent.token);
        this.savedKeyFailed = true;
        this.expected = true;
        this.join();
        return false;
      }
      this.exit(L.errors.key_invalid);
      return true;
    }
    if (code === 'access_revoked') {
      this.exit(L.errors.access_revoked);
      return true;
    }
    if (code === 'id_changed') return this.onIdChanged();
    // the narrator key was replaced: come in as a player, so nobody is locked out. A player join needs no key, so
    // this happens only once.
    if (code === 'narrator_key' && this.role === 'gm') {
      narratorKeys.forget(this.code);
      const { typedId, legacyKey, expected } = this;
      this.reopen('player', { typedId, legacyKey, expected, linkRefused: true });
      return true;
    }
    // in the room it is the answer to a change of role
    if (code === 'room_full' && this.confirmed) {
      this.toast(L.roleFull);
      return false;
    }
    if (code === 'room_not_found' || code === 'room_full') {
      if (code === 'room_not_found') rooms.forget(this.code, this.role);
      this.exit(L.errors[code]);
      return true;
    }
    // not in the room yet: there is nothing to stay for
    if (!this.state.me) {
      this.exit(errorText(code));
      return true;
    }
    this.toast(errorText(code));
    return false;
  }

  /**
   * The User ID this tab played with was changed. Another tab of this device follows by itself; another device
   * forgets the old ID and goes home. The server closes this connection; its reconnect joins again (see join()).
   */
  private onIdChanged(): boolean {
    const mine = this.sent?.userId;
    // a typed ID the device never took, or an old per-room key: the device's own ID is not the one that changed
    if (!mine || this.typedId) {
      this.exit(t().errors.id_changed);
      return true;
    }
    const next = afterIdChanged(mine, this.deviceId(), idChange.read(), Date.now());
    if (next === 'rejoin') return false;
    if (next === 'wait') {
      this.holding = true;
      this.holdTimer = window.setTimeout(() => this.stopHolding(), 10_000);
      return false;
    }
    userId.clearIf(mine);
    this.exit(t().errors.id_changed);
    return true;
  }

  /** Another tab stored a User ID: a tab waiting for it joins with it (see onIdChanged). */
  private onStorage = (e: StorageEvent) => {
    if (this.holding && e.key === USER_ID_STORAGE_KEY && this.deviceId()) this.stopHolding();
  };

  /** Stops waiting for the new User ID: joins with it, or, if it never came, goes home as for another device. */
  private stopHolding() {
    clearTimeout(this.holdTimer);
    this.holding = false;
    const mine = this.sent?.userId;
    const stored = this.deviceId();
    if (mine && (!stored || stored === mine)) {
      userId.clearIf(mine);
      this.exit(t().errors.id_changed);
      return;
    }
    this.join();
  }

  private status(online: boolean) {
    this.root.querySelector('.conn')?.classList.toggle('show', !online);
  }

  // ---------- layout ----------
  /**
   * The room is drawn once the server let us in, so it never shows half loaded: first "Entering", then "Your User ID"
   * on a device's first join, then the room. Only a player without a connection gets the sheet saved on the phone.
   */
  private render() {
    if (this.state.me || (this.slow && this.view.hasSavedSheet?.())) this.renderRoom();
    else this.renderEntering();
  }

  private onSlow() {
    if (this.state.me) return;
    this.slow = true;
    this.render();
  }

  private renderEntering() {
    const L = t();
    this.root.innerHTML = `<div class="entering${this.slow ? ' slow' : ''}"><p role="status">${L.entering(this.code)}</p>
${this.slow ? `<p>${L.enteringSlow}</p>` : ''}
<button type="button" class="link" id="exit">${L.leave}</button></div>`;
    findElement(this.root, '#exit', HTMLButtonElement).addEventListener('click', () => this.leave());
  }

  private leave() {
    this.sendPending();
    if (this.confirmed) this.conn?.send({ t: 'leave', deleteSheet: false });
    this.exit();
  }

  private renderRoom() {
    const L = t();
    const keep = this.slides[this.cur]?.memberId ?? this.cur;
    this.slides = [...this.view.slides()];
    rulePanels().forEach((html, i) => {
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      this.slides.push({ label: ruleLabels()[i] ?? '', el: tmp.firstElementChild as HTMLElement });
    });

    this.root.innerHTML = `<div class="topbar"><button type="button" class="codechip" aria-label="${L.roomQr}" aria-haspopup="dialog"><small>${L.code}</small>${this.code}</button><div class="avatars"></div><button type="button" class="exit" id="exit" aria-label="${L.leave}">${L.leaveShort}</button></div>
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
    findElement(this.root, '#exit', HTMLButtonElement).addEventListener('click', () => this.leave());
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
    const diceToggle = `<div class="dice3d-toggle"><label><input type="checkbox" data-a="3ddice" aria-checked="${threeD}"${threeD ? ' checked' : ''}> ${L.threeDDice}<small>${L.threeDDiceHint}</small></label></div>`;
    menu.innerHTML = `<p>${this.view.menuNote?.() ?? ''}</p>${langSwitch()}${this.view.rollsDice ? diceToggle : ''}`;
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
      ...(installMode()
        ? [
            {
              label: `⤓ ${L.install}`,
              run: () => (installMode() === 'ios' ? this.toast(L.installIos) : void promptInstall()),
            },
          ]
        : []),
    ];
    menu.append(...items.map((a) => this.actionButton(a, close)));

    const account: Action[] = [
      // only where this tab plays with the device's ID: a change must never replace it with another key (step 4)
      ...(this.playsDeviceId()
        ? [
            { label: L.myUserId, run: () => this.showMyId() },
            { label: L.changeUserId, run: () => void this.askChangeId() },
          ]
        : []),
      ...(this.view.accountItems?.() ?? []),
    ];
    if (!account.length) return;
    const group = document.createElement('div');
    group.className = 'menu-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', L.myAccount);
    group.innerHTML = `<p>${L.myAccount}</p>`;
    group.append(...account.map((a) => this.actionButton(a, close)));
    menu.append(group);
  }

  // ---------- User ID ----------
  private showMyId() {
    const id = this.deviceId();
    if (id) this.showKey(id);
  }

  private showKey(token: string, on: { moved?: boolean; entering?: boolean } = {}) {
    this.closeKeyScreen?.();
    this.closeKeyScreen = openKeyScreen({ token, ...on, onClose: () => this.tellLinkRefused() });
  }

  /**
   * Asks the server for a new User ID. The marker tells this device's other tabs, which the server disconnects, that
   * the new ID is on its way to storage (see onIdChanged).
   */
  private async askChangeId() {
    const L = t();
    if (!(await confirmDialog(L.changeUserIdWarn, L.confirm, L.cancel))) return;
    const current = this.sent?.userId;
    if (!current || !this.confirmed) {
      this.toast(L.keyOffline);
      return;
    }
    // another tab may have made the device forget or switch its ID while the question was open
    if (!this.playsDeviceId()) return;
    idChange.begin(current);
    if (!this.conn?.send({ t: 'changeId' })) {
      idChange.end();
      this.toast(L.keyOffline);
    }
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
