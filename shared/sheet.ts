/** A character sheet. Attribute order: 0-3 MIND (Recollection, Acuity, Volition, Authority), 4-7 BODY (Vigilance, Kinesthesia, Fortitude, Might). */
export interface Sheet {
  /** Text fields. */
  f: { name?: string; desc?: string; theme?: string; items?: string; notes?: string };
  /** Full attribute scores, 0-5. */
  v: number[];
  /** Temporary boxes crossed out per attribute (0..v). */
  t: number[];
  /** Boxes marked in the CND row. */
  h: number;
}

const TEXT_FIELDS = ['name', 'desc', 'theme', 'items', 'notes'] as const;
const TEXT_LIMITS: Record<(typeof TEXT_FIELDS)[number], number> = {
  name: 60,
  desc: 400,
  theme: 400,
  items: 600,
  notes: 600,
};

export const emptySheet = (): Sheet => ({ f: {}, v: [0, 0, 0, 0, 0, 0, 0, 0], t: [0, 0, 0, 0, 0, 0, 0, 0], h: 0 });

const int = (x: unknown, lo: number, hi: number) => {
  const n = Math.trunc(Number(x));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
};

/** The value at position i of a score list; a missing entry counts as 0. */
const at = (list: number[], i: number) => list[i] ?? 0;

/** Half of the full BODY score, rounded up, capped at the 10 boxes on the sheet. */
export const cnd = (s: Sheet) => Math.min(10, Math.ceil((at(s.v, 4) + at(s.v, 5) + at(s.v, 6) + at(s.v, 7)) / 2));

/** Coerces untrusted input into a valid sheet (clamps numbers, trims text). */
export function normalizeSheet(input: unknown): Sheet {
  const src = (input && typeof input === 'object' ? input : {}) as Partial<Sheet>;
  const s = emptySheet();
  const f = (src.f && typeof src.f === 'object' ? src.f : {}) as Record<string, unknown>;
  for (const k of TEXT_FIELDS) if (typeof f[k] === 'string' && f[k]) s.f[k] = f[k].slice(0, TEXT_LIMITS[k]);
  for (let i = 0; i < 8; i++) {
    const full = int(Array.isArray(src.v) ? src.v[i] : 0, 0, 5);
    s.v[i] = full;
    s.t[i] = int(Array.isArray(src.t) ? src.t[i] : 0, 0, full);
  }
  s.h = int(src.h, 0, cnd(s));
  return s;
}

/** Score used for rolling: full score minus temporary boxes crossed out. */
export const current = (s: Sheet, i: number) => Math.max(0, at(s.v, i) - at(s.t, i));
