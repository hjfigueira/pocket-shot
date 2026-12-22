import { createSheet, type SheetView } from '../sheet';
import { t, formatDate, formatDateTime } from '../i18n';
import { esc, initials } from './util';
import { narratorUrl, qrSvg, roomUrl } from './qr';
import { narratorKeys } from '../store';
import type { AccessInfo, Member, Role, ServerMsg } from '../../../shared/protocol';
import type { RoleView, RoomContext, Slide, Action } from './view';

/**
 * Narrator: sees every player's sheet live (read-only) and manages the room.
 * Narrator tools belong here, or in modules under room/narrator/ that this view wires in through
 * slides(), menuItems(), memberActions() and onMessage().
 */
export class NarratorView implements RoleView {
  /** Read-only sheet per player, rebuilt on every render. */
  private views = new Map<string, SheetView>();
  /** Key and presence details of each player character, from the server's 'access' message. */
  private access: Record<string, AccessInfo> = {};
  /** Players that have a slide (a sheet, or "No sheet yet"), for "View sheet". */
  private slideIds = new Set<string>();

  constructor(private ctx: RoomContext) {}

  joinFields() {
    return { gmKey: narratorKeys.get(this.ctx.code) };
  }

  onMessage(m: ServerMsg) {
    if (m.t === 'gmInvite') {
      const L = t();
      this.ctx.share(narratorUrl(this.ctx.code, m.key), L.gmInviteText, L.gmInviteCopied);
    }
    if (m.t === 'sheet') {
      const v = this.views.get(m.memberId);
      if (v) v.set(m.sheet);
      else this.ctx.rerender();
    }
    if (m.t === 'sheetRemoved') this.ctx.rerender();
    if (m.t === 'access') {
      this.access = m.members;
      this.ctx.redrawMembers();
    }
    // a player who joins or leaves adds or removes a "No sheet yet" slide
    if (m.t === 'presence' && this.playerIds().join() !== [...this.slideIds].join()) this.ctx.rerender();
  }

  private playerIds() {
    return this.ctx.state.members.filter((m) => m.role === 'player').map((m) => m.id);
  }

  slides(): Slide[] {
    const L = t(),
      { state, code } = this.ctx;
    this.views.clear();
    const players = state.members.filter((m) => m.role === 'player');
    this.slideIds = new Set(players.map((p) => p.id));
    if (!players.length) {
      const w = document.createElement('article');
      w.className = 'p waiting';
      w.innerHTML = `<div><h2 class="w-title">${L.waiting}</h2><p>${L.waitingHint}</p><p class="bigcode">${code}</p><div class="w-qr">${qrSvg(roomUrl(code), `${L.roomQr}: ${roomUrl(code)}`)}<p>${L.scanToJoin}</p></div></div>`;
      return [{ label: L.sheet, el: w }];
    }
    return players.map((p) => {
      const sheet = state.sheets[p.id];
      if (!sheet) return { label: initials(p.name), el: this.noSheetSlide(p.name), memberId: p.id };
      const view = createSheet(sheet, { readOnly: true });
      this.views.set(p.id, view);
      return { label: initials(p.name), el: view.el, memberId: p.id };
    });
  }

  /** A player who has no sheet yet (ADR 05.02). */
  private noSheetSlide(name: string): HTMLElement {
    const w = document.createElement('article');
    w.className = 'p waiting nosheet';
    w.innerHTML = `<div><h2 class="w-title">${esc(name)}</h2><p>${esc(t().noSheetYet)}</p></div>`;
    return w;
  }

  menuItems(): Action[] {
    return [{ label: t().gmInvite, confirm: true, run: () => this.ctx.send({ t: 'gmInvite' }) }];
  }

  /** Players: sheet, role and access actions. Other narrators: role and removal, never for the room's creator. Myself: nothing. */
  memberActions(m: Member): Action[] {
    const L = t(),
      out: Action[] = [];
    if (m.id === this.ctx.state.me?.id) return out;
    if (m.role === 'gm')
      return m.creator
        ? []
        : [
            this.roleAction(m, 'player'),
            { label: L.removeNarrator, confirm: true, run: () => this.ctx.send({ t: 'kick', memberId: m.id }) },
          ];
    if (this.slideIds.has(m.id)) out.push({ label: L.viewSheet, run: () => this.ctx.showMember(m.id) });
    if (this.access[m.id]?.revoked)
      out.push({
        label: L.restoreAccess,
        confirm: true,
        run: () => this.ctx.send({ t: 'restoreKey', memberId: m.id }),
      });
    else
      out.push(this.roleAction(m, 'gm'), {
        label: L.revokeAccess,
        confirm: true,
        run: () => this.ctx.send({ t: 'revokeKey', memberId: m.id }),
      });
    out.push({ label: L.deleteCharacter, confirm: true, run: () => this.ctx.send({ t: 'kick', memberId: m.id }) });
    return out;
  }

  /** "Make narrator" or "Make player" (ADR 03.10). */
  private roleAction(m: Member, role: Role): Action {
    return {
      label: role === 'gm' ? t().makeNarrator : t().makePlayer,
      confirm: true,
      run: () => this.ctx.send({ t: 'setRole', memberId: m.id, role }),
    };
  }

  /** Access details of a player character: join date, last online, open connections, "no access" (ADR 03.09). */
  memberInfo(m: Member): string {
    const L = t(),
      a = this.access[m.id];
    if (m.role !== 'player' || !a) return '';
    return [
      a.revoked ? `<span class="no-access">${esc(L.noAccess)}</span>` : '',
      esc(L.joinedOn(formatDate(a.joinedAt))),
      esc(L.lastOnline(formatDateTime(a.lastSeenAt))),
      a.connections ? esc(L.connectionsOnline(a.connections)) : '',
    ]
      .filter(Boolean)
      .join('<br>');
  }
}
