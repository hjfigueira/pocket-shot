import { current, type Sheet } from './sheet.js';

export type D6 = () => number;
export const cryptoD6: D6 = () => {
  const b = new Uint8Array(1);
  // rejection sampling keeps the die fair
  for (;;) {
    globalThis.crypto.getRandomValues(b);
    const byte = b[0] ?? 255; // the array always has one byte; 255 would just be rejected and rolled again
    if (byte < 252) return (byte % 6) + 1;
  }
};

interface AttrRoll {
  attr: number;
  score: number;
  dice: number[];
  hits: number;
}
export interface LuckyRoll {
  dice: number[];
  hits: number;
}
export interface RollResult {
  attrs: [AttrRoll, AttrRoll];
  lucky: LuckyRoll;
  total: number;
}

/** The faces that landed up on a player's 3D dice: per attribute, and every value of the luck die in order. */
export interface RollFaces {
  attrs: [number[], number[]];
  lucky: number[];
}

/** Most values of the luck die in one roll. Honest dice never get there, a made-up roll must not go on for ever. */
const MAX_LUCKY_DICE = 20;

/** Lucky die: 1 = +2 and roll again (repeats on every 1); 2-3 = +1; 4-5 = 0; 6 = -2, but a 6 after an explosion counts 0. */
export function rollLucky(d6: D6): LuckyRoll {
  const dice: number[] = [];
  let hits = 0;
  for (;;) {
    const r = d6();
    dice.push(r);
    if (r === 1) {
      hits += 2;
      continue;
    }
    if (r <= 3) hits += 1;
    else if (r === 6 && dice.length === 1) hits -= 2;
    return { dice, hits };
  }
}

/** Two dice per attribute; a score of 0 rolls no dice. */
export const attrDiceCount = (score: number) => (score > 0 ? 2 : 0);

/** Each die at or below the current score is a hit. */
function rollAttr(sheet: Sheet, attr: number, d6: D6): AttrRoll {
  const score = current(sheet, attr);
  const dice = Array.from({ length: attrDiceCount(score) }, d6);
  return { attr, score, dice, hits: dice.filter((d) => d <= score).length };
}

export function rollTest(sheet: Sheet, a: number, b: number, d6: D6 = cryptoD6): RollResult {
  const attrs: [AttrRoll, AttrRoll] = [rollAttr(sheet, a, d6), rollAttr(sheet, b, d6)];
  const lucky = rollLucky(d6);
  return { attrs, lucky, total: attrs[0].hits + attrs[1].hits + lucky.hits };
}

const isDice = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((d) => Number.isInteger(d) && Number(d) >= 1 && Number(d) <= 6);

/** The luck die is thrown again after every 1, and only then. */
const isLuckySequence = (dice: number[]) =>
  dice.length > 0 && dice.length <= MAX_LUCKY_DICE && dice.every((d, i) => (d === 1) === i < dice.length - 1);

/**
 * The result of a roll made with 3D dice (ADR 07.01). `faces` comes from a device, so it can be anything: undefined
 * when these dice cannot be a roll of attributes `a` and `b` on this sheet.
 */
export function rollFromFaces(sheet: Sheet, a: number, b: number, faces: unknown): RollResult | undefined {
  if (typeof faces !== 'object' || faces === null) return undefined;
  const { attrs, lucky } = faces as Record<string, unknown>;
  if (!Array.isArray(attrs) || attrs.length !== 2) return undefined;
  const [first, second] = attrs as unknown[];
  if (!isDice(first) || first.length !== attrDiceCount(current(sheet, a))) return undefined;
  if (!isDice(second) || second.length !== attrDiceCount(current(sheet, b))) return undefined;
  if (!isDice(lucky) || !isLuckySequence(lucky)) return undefined;
  const dice = [...first, ...second, ...lucky].values();
  return rollTest(sheet, a, b, () => Number(dice.next().value));
}
