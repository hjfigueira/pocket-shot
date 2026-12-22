import type { Sheet } from '../../../shared/sheet';
import type { ClientMsg, Member, RollEntry, ServerMsg } from '../../../shared/protocol';
import type { HomeNotice } from '../home';

/**
 * The contract between the room shell and a role.
 *
 * The shell (room.ts) owns everything both roles share: connection, slide track and nav, presence avatars,
 * the menu frame, roll cards and history, toasts. A RoleView (player.ts, narrator.ts) adds what only its
 * role has. New role-only features go in the role's view (or a module it uses), never in the shell.
 */

/** One page of the horizontal track. memberId ties it to a player, so nav and "view sheet" can find it. */
export interface Slide {
  label: string;
  el: HTMLElement;
  memberId?: string;
}

/** A menu entry or member action. confirm = needs a second tap ("tap again") before running. */
export interface Action {
  label: string;
  run: () => void;
  confirm?: boolean;
}

/** Room data kept by the shell from server messages. Views read it; only the shell replaces it. */
export interface RoomState {
  me?: Member;
  members: Member[];
  sheets: Record<string, Sheet>;
  rolls: RollEntry[];
  /**
   * Set when this join made a new player character although the device expected its own (Q15). `previous`: the
   * device has another User ID to go back to (a typed ID found no character, S2-1).
   */
  notFound?: { previous: boolean };
}

/** What the shell offers a view. */
export interface RoomContext {
  readonly code: string;
  readonly state: RoomState;
  send(m: ClientMsg): boolean;
  toast(msg: string): void;
  /** Rebuild the slides (e.g. a player joined or left). */
  rerender(): void;
  /** Redraw the avatars and the open member card (e.g. a view's details about members changed). */
  redrawMembers(): void;
  /** Scroll to the slide of this member, if there is one. */
  showMember(memberId: string): void;
  /** Share a link with the system share sheet, or copy it and show `copied`. */
  share(url: string, text: string, copied: string): void;
  /** Forget the saved key, but only if it is still the one this tab joined with (another tab may play someone else now). */
  forgetSaved(): void;
  /** Join again with the device's own User ID instead of the typed one that found no character (S2-1). */
  usePreviousId(): void;
  /** Leave the room screen, optionally with a notice on the home screen. */
  exit(notice?: HomeNotice): void;
}

export interface RoleView {
  /** The role rolls dice, so its menu has the 3D dice setting. */
  readonly rollsDice?: boolean;
  /** Extra fields for 'join': new narrators bring the narrator key. */
  joinFields?(): { gmKey?: string };
  /** After the shell stored a 'joined' message, before it renders. */
  onJoined?(m: Extract<ServerMsg, { t: 'joined' }>): void;
  /** Every server message, after the shell updated its state. */
  onMessage?(m: ServerMsg): void;
  /** The role's own slides; the shell appends the rules after them. */
  slides(): Slide[];
  /** Fixed elements placed over the room (e.g. the player's roll picker). */
  overlays?(): HTMLElement[];
  /** This device has a copy of the sheet to show while the server cannot be reached. */
  hasSavedSheet?(): boolean;
  /** Short text at the top of the menu. */
  menuNote?(): string;
  /** Menu entries after "Share" and "Rolls". */
  menuItems?(): Action[];
  /** Menu entries at the end of "My account". */
  accountItems?(): Action[];
  /** Buttons in a member's popover. */
  memberActions?(m: Member): Action[];
  /** Extra HTML in a member's popover, under the role line (already escaped). */
  memberInfo?(m: Member): string;
  /** Sends an edit still waiting to be sent, because the user is leaving the room. */
  sendPending?(): void;
  destroy?(): void;
}

export type RoleViewFactory = (ctx: RoomContext) => RoleView;
