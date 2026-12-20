import { createSheet, type SheetView, setSheetSettings } from '../sheet';
import { t } from '../i18n';
import { rooms, localSheet, settings } from '../store';
import { emptySheet, type Sheet } from '../../../shared/sheet';
import type { ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';
import { Dice3DOverlay } from './dice3d';

/**
 * Player: edits their own sheet (saved locally first, synced to the server) and picks attributes to roll.
 * The local copy is kept per character, so unsent edits are only ever sent as that character's sheet.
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

  joinFields() {
    return { sheet: localSheet.load(this.ctx.code, this.joiningAs())?.sheet ?? emptySheet() };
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
      this.sheet?.set(m.sheet);
      localSheet.save(this.ctx.code, me.id, m.sheet, false);
    }
  }

  slides(): Slide[] {
    const L = t(),
      { state, code } = this.ctx;
    const s = state.me ? state.sheets[state.me.id] : localSheet.load(code, this.joiningAs())?.sheet;
    setSheetSettings(() => settings.load());
    this.sheet = createSheet(s ?? emptySheet(), {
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
