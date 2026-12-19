import { createSheet, type SheetView } from '../sheet';
import { t, formatDate, formatDateTime } from '../i18n';
import { esc, initials } from './util';
import { qrSvg, roomUrl } from './qr';
import { openKeyScreen } from './keyscreen';
import { narratorKeys } from '../store';
import type { AccessInfo, Member, ServerMsg } from '../../../shared/protocol';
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
  private closeIssuedKey?: () => void;

  constructor(private ctx: RoomContext) {}

  joinFields() {
    return { gmKey: narratorKeys.get(this.ctx.code) };
  }

  onMessage(m: ServerMsg) {
    if (m.t === 'gmInvite') {
      const L = t();
      this.ctx.share(
        `${location.origin}/r/${this.ctx.code}#gm=${encodeURIComponent(m.key)}`,
        L.gmInviteText,
        L.gmInviteCopied,
      );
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
    if (m.t === 'newKey' && m.memberId !== this.ctx.state.me?.id)
      this.showIssuedKey(m.memberId, m.token, m.keyCreatedAt);
  }

  /** A key this narrator just gave a player: shown once, never saved on this device. */
  private showIssuedKey(memberId: string, token: string, createdAt: number) {
    const L = t(),
      name = this.ctx.state.members.find((x) => x.id === memberId)?.name ?? '';
    this.closeIssuedKey?.();
    this.closeIssuedKey = openKeyScreen({
      code: this.ctx.code,
      name,
      token,
      createdAt,
      issued: true,
      onShare: (url) => this.ctx.share(url, L.shareKeyText(name), L.keyCopied),
    });
  }

  slides(): Slide[] {
    const L = t(),
      { state, code } = this.ctx;
    this.views.clear();
    const players = state.members.flatMap((m) => {
      const sheet = state.sheets[m.id];
      return m.role === 'player' && sheet ? [{ member: m, sheet }] : [];
    });
    if (!players.length) {
      const w = document.createElement('article');
      w.className = 'p waiting';
      w.innerHTML = `<div><h2 class="w-title">${L.waiting}</h2><p>${L.waitingHint}</p><p class="bigcode">${code}</p><div class="w-qr">${qrSvg(roomUrl(code), `${L.roomQr}: ${roomUrl(code)}`)}<p>${L.scanToJoin}</p></div></div>`;
      return [{ label: L.sheet, el: w }];
    }
    return players.map(({ member: p, sheet }) => {
      const view = createSheet(sheet, { readOnly: true });
      this.views.set(p.id, view);
      return { label: initials(p.name), el: view.el, memberId: p.id };
    });
  }

  menuItems(): Action[] {
    return [{ label: t().gmInvite, confirm: true, run: () => this.ctx.send({ t: 'gmInvite' }) }];
  }

  /** Players: sheet and key actions. Other narrators: only "Remove narrator", never for the room's creator. Myself: nothing. */
  memberActions(m: Member): Action[] {
    const L = t(),
      out: Action[] = [];
    if (m.id === this.ctx.state.me?.id) return out;
    if (m.role === 'gm')
      return m.creator
        ? []
        : [{ label: L.removeNarrator, confirm: true, run: () => this.ctx.send({ t: 'kick', memberId: m.id }) }];
    if (this.views.has(m.id)) out.push({ label: L.viewSheet, run: () => this.ctx.showMember(m.id) });
    if (!this.access[m.id]?.revoked)
      out.push({ label: L.revokeAccess, confirm: true, run: () => this.ctx.send({ t: 'revokeKey', memberId: m.id }) });
    out.push({ label: L.newKey, confirm: true, run: () => this.ctx.send({ t: 'issueKey', memberId: m.id }) });
    out.push({ label: L.deleteCharacter, confirm: true, run: () => this.ctx.send({ t: 'kick', memberId: m.id }) });
    return out;
  }

  /** Access details of a player character: key date, last online, open connections, "no access". */
  memberInfo(m: Member): string {
    const L = t(),
      a = this.access[m.id];
    if (m.role !== 'player' || !a) return '';
    return [
      a.revoked ? `<span class="no-access">${esc(L.noAccess)}</span>` : '',
      esc(L.keyCreated(formatDate(a.keyCreatedAt))),
      esc(L.lastOnline(formatDateTime(a.lastSeenAt))),
      a.connections ? esc(L.connectionsOnline(a.connections)) : '',
    ]
      .filter(Boolean)
      .join('<br>');
  }

  destroy() {
    this.closeIssuedKey?.();
  }
}
