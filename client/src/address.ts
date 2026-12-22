/**
 * The steps of the home screen: the name, join or create, and then what that choice needs. `return` gets a player of
 * another device back in with their User ID.
 */
export type Step = 'name' | 'choice' | 'join' | 'create' | 'return';

/** What an address stands for. The code and the keys come only with a room address (/r/CODE). */
export interface Address {
  step: Step;
  code?: string;
  /** The narrator key of a narrator link (`#gm=KEY`). */
  gmKey?: string;
  /** The key of an old recovery link (`#k=KEY`), from before User IDs. */
  oldKey?: string;
}

const STEP_PATHS: Record<Step, string> = {
  name: '/',
  choice: '/start',
  join: '/join',
  create: '/new',
  return: '/return',
};
const STEPS: Step[] = ['name', 'choice', 'join', 'create', 'return'];
const ROOM_PATH = /^\/r\/([A-Za-z0-9]{6}|[A-Za-z0-9]{8})$/;

export const stepPath = (step: Step) => STEP_PATHS[step];
export const roomPath = (code: string) => `/r/${code}`;

/** The path of an address, without the fragment and so without any key. */
export const cleanPath = (address: Address) =>
  address.step === 'join' && address.code ? roomPath(address.code) : stepPath(address.step);

/** Reads an address of the app; an unknown one stands for the name step. */
export function readAddress(pathname: string, hash = ''): Address {
  const code = ROOM_PATH.exec(pathname)?.[1]?.toUpperCase();
  if (!code) return { step: STEPS.find((step) => stepPath(step) === pathname) ?? 'name' };
  const fragment = new URLSearchParams(hash.slice(1));
  const oldKey = fragment.get('k') || undefined;
  return {
    step: oldKey ? 'return' : 'join',
    code,
    gmKey: fragment.get('gm') || undefined,
    oldKey,
  };
}

/** The step the on-screen "Back" goes to; from `return` only when no other step opened it. */
export function stepBefore(step: Step): Step {
  return step === 'join' || step === 'create' ? 'choice' : 'name';
}
