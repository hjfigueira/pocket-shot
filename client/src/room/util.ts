const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => HTML_ESCAPES[c] ?? c);

export const initials = (n: string) => {
  const words = n.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '?';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
};

/**
 * The element matching `selector` inside `root`, checked to be a `type` (e.g. HTMLButtonElement). Throws when it is
 * missing or of another kind: the markup is built by this app, so that is a bug, not a state to handle.
 */
export function findElement<T extends Element>(root: ParentNode, selector: string, type: new () => T): T {
  const el = root.querySelector(selector);
  if (!(el instanceof type)) throw new Error(`Missing element: ${selector}`);
  return el;
}

/** A copy of `record` without `key`. */
export function omitKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}

/**
 * Copies `text`; false when the browser cannot. The clipboard exists only on secure pages (not plain http on a LAN),
 * and the browser may refuse it.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!isSecureContext) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
