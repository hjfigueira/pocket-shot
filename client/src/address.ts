/** What an address stands for: a room link (/r/CODE), or, without a code, the home screen. */
export interface Address {
  code?: string;
  /** The narrator key of a narrator link (`#gm=KEY`). */
  gmKey?: string;
  /** The key of an old recovery link (`#k=KEY`), from before User IDs. */
  oldKey?: string;
  /** From a rules page (`/#create&lang=pt`): open "Create a room". */
  create?: boolean;
  /** The language of that rules page. */
  lang?: 'pt' | 'en';
}

const ROOM_PATH = /^\/r\/([A-Za-z0-9]{6}|[A-Za-z0-9]{8})$/;

export const HOME_PATH = '/';
export const roomPath = (code: string) => `/r/${code}`;

/** The path of an address, without the fragment and so without any key. */
export const cleanPath = ({ code }: Address) => (code ? roomPath(code) : HOME_PATH);

/** Reads an address of the app; an unknown one stands for the home screen. */
export function readAddress(pathname: string, hash = ''): Address {
  const code = ROOM_PATH.exec(pathname)?.[1]?.toUpperCase();
  const fragment = new URLSearchParams(hash.slice(1));
  if (!code) {
    if (!fragment.has('create')) return {};
    const lang = fragment.get('lang');
    return { create: true, lang: lang === 'pt' || lang === 'en' ? lang : undefined };
  }
  return {
    code,
    gmKey: fragment.get('gm') || undefined,
    oldKey: fragment.get('k') || undefined,
  };
}
