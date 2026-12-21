import type { Role } from '../../../shared/protocol';
import type { HomeNotice } from '../home';
import type { EnterOpts } from '../main';
import { Room } from './room';
import { PlayerView } from './player';
import { NarratorView } from './narrator';
import type { RoleViewFactory } from './view';

/** Which view each role gets. A new role, or a variant of one, is a new entry here. */
const VIEWS: Record<Role, RoleViewFactory> = {
  player: (ctx) => new PlayerView(ctx),
  gm: (ctx) => new NarratorView(ctx),
};

export type { Room };

export function openRoom(
  root: HTMLElement,
  code: string,
  role: Role,
  name: string,
  exit: (notice?: HomeNotice) => void,
  opts: EnterOpts,
  reopen: (role: Role, opts: EnterOpts) => void,
) {
  return new Room(root, code, role, name, exit, VIEWS[role], opts, reopen);
}
