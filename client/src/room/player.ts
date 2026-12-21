import { createSheet, type SheetView, setSheetSettings } from '../sheet';
import { t } from '../i18n';
import { rooms, localSheet, settings } from '../store';
import { emptySheet, type Sheet } from '../../../shared/sheet';
import type { ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';
import { esc } from './util';
import { Dice3DOverlay } from './dice3d';

/**
 * Player: edits their own sheet (saved locally first, synced to the server) and picks attributes to roll.
 * The local copy is kept per character, so unsent edits are only ever sent as that character's sheet.
 * A character without a sheet sees "Create my character sheet" instead, and cannot roll (ADR 05.01).
 */
export class PlayerView implements RoleView {
  private sheet?: SheetView;
  private sendTimer?: number;
  private diceOverlay = new Dice3DOverlay();

  constructor(private ctx: RoomContext) {}

  /** The character the next join is for: the one this device plays now (the room joins with its saved key). */
  private joiningAs() {
    return rooms.get(this.ctx.code, 'player')?.memberId ?? this.ctx.state.me?.id;
  }

  onJoined(m: Extract<ServerMsg, { t: 'joined' }>) {
    const { code, state } = this.ctx;
    const local = localSheet.load(code, m.you.id);
    // edits made while offline win over the server copy
    if (local?.dirty) {
      state.sheets[m.you.id] = local.sheet;
      this.ctx.send({ t: 'sheet', sheet: local.sheet });
    }
    const sheet = state.sheets[m.you.id];
    if (sheet) localSheet.save(code, m.you.id, sheet, false);
  }

  onMessage(m: ServerMsg) {
    const me = this.ctx.state.me;
    if (m.t === 'sheet' && me && m.memberId === me.id) {
      localSheet.save(this.ctx.code, me.id, m.sheet, false);
      // another tab of this character may have just made the sheet
      if (this.sheet) this.sheet.set(m.sheet);
      else this.ctx.rerender();
    }
  }

  slides(): Slide[] {
    const L = t(),
      { state, code } = this.ctx;
    const s = state.me ? state.sheets[state.me.id] : localSheet.load(code, this.joiningAs())?.sheet;
    if (!s) {
      this.sheet = undefined;
      return [{ label: L.sheet, el: state.me ? this.noSheetCard() : this.connectingCard() }];
    }
    setSheetSettings(() => settings.load());
    this.sheet = createSheet(s, {
      onChange: (x) => this.changed(x),
      onRoll: (a, b) => {
        this.flush();
        if (!this.ctx.send({ t: 'roll', attrs: [a, b] })) this.ctx.toast(L.offline);
      },
      onRoll3D: (a, b) => {
        this.diceOverlay
          .show(() => {
            this.flush();
            this.ctx.send({ t: 'roll', attrs: [a, b] });
          })
          .catch(() => this.diceOverlay.hide());
      },
    });
    return [{ label: L.sheet, el: this.sheet.el }];
  }

  /** Where the sheet would be: the not-found notice when it applies (Q15) and the button that makes the sheet. */
  private noSheetCard(): HTMLElement {
    const L = t(),
      notFound = this.ctx.state.notFound;
    const card = document.createElement('article');
    card.className = 'p waiting nosheet';
    card.innerHTML = `<div>${notFound ? `<p class="nf" role="status">${esc(L.notFoundHere)}</p>` : ''}${notFound?.previous ? `<button type="button" class="secondary" data-a="previous">${esc(L.usePreviousId)}</button>` : ''}<button type="button" class="primary" data-a="create">${esc(L.createSheet)}</button></div>`;
    card.querySelector('[data-a=create]')?.addEventListener('click', () => this.createSheet());
    card.querySelector('[data-a=previous]')?.addEventListener('click', () => this.ctx.usePreviousId());
    return card;
  }

  /** Before the first 'joined' on a device without a local copy: nothing to show yet. */
  private connectingCard(): HTMLElement {
    const card = document.createElement('article');
    card.className = 'p waiting';
    card.innerHTML = `<div><p>${esc(t().connecting)}</p></div>`;
    return card;
  }

  /** An empty sheet with the character's name. Saved locally first, so a press while offline is sent on reconnect. */
  private createSheet() {
    const { state, code } = this.ctx;
    if (!state.me) return;
    const sheet = emptySheet();
    sheet.f.name = state.me.name;
    state.sheets[state.me.id] = sheet;
    localSheet.save(code, state.me.id, sheet, true);
    if (this.ctx.send({ t: 'sheet', sheet })) localSheet.save(code, state.me.id, sheet, false);
    this.ctx.rerender();
  }

  overlays() {
    return this.sheet ? [this.sheet.pickBar] : [];
  }

  menuNote() {
    return t().menuSaved;
  }

  menuItems(): Action[] {
    return [{ label: t().clearTemp, run: () => this.sheet?.clearTemporary() }];
  }

  leaveItems(): Action[] {
    return [
      {
        label: t().leaveDelete,
        confirm: true,
        run: () => {
          this.ctx.send({ t: 'leave', deleteSheet: true });
          this.ctx.forgetSaved();
          this.ctx.exit();
        },
      },
    ];
  }

  destroy() {
    clearTimeout(this.sendTimer);
    this.diceOverlay.hide();
  }

  private changed(s: Sheet) {
    const { state, code } = this.ctx;
    if (!state.me) return;
    state.sheets[state.me.id] = s;
    localSheet.save(code, state.me.id, s, true);
    clearTimeout(this.sendTimer);
    this.sendTimer = window.setTimeout(() => this.flush(), 250);
  }

  /** Sends a pending sheet edit now, so a roll right after it uses the new scores (the server handles messages in order). */
  private flush() {
    clearTimeout(this.sendTimer);
    this.sendTimer = undefined;
    const me = this.ctx.state.me;
    const local = me && localSheet.load(this.ctx.code, me.id);
    if (!me || !local?.dirty) return;
    if (this.ctx.send({ t: 'sheet', sheet: local.sheet })) localSheet.save(this.ctx.code, me.id, local.sheet, false);
  }
}
