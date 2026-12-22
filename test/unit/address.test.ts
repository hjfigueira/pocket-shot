import { describe, expect, it } from 'vitest';
import { cleanPath, readAddress, stepBefore, stepPath } from '../../client/src/address.js';

describe('readAddress (home-steps: each step has its own address)', () => {
  it.each([
    ['/', 'name'],
    ['/start', 'choice'],
    ['/join', 'join'],
    ['/new', 'create'],
    ['/return', 'return'],
    ['/unknown', 'name'],
    ['/join/', 'name'],
    ['/r/ABCD23456', 'name'],
    ['/r/AB', 'name'],
  ])('%s is the %s step, without a code', (path, step) => expect(readAddress(path)).toEqual({ step }));

  it.each([
    ['/r/ABCD2345', 'ABCD2345'],
    ['/r/abcd2345', 'ABCD2345'],
    ['/r/ABC234', 'ABC234'],
  ])('%s is the join step with code %s', (path, code) =>
    expect(readAddress(path)).toEqual({ step: 'join', code, gmKey: undefined, oldKey: undefined }),
  );

  it('reads the key of a narrator link and of an old recovery link', () => {
    expect(readAddress('/r/ABCD2345', '#gm=KEY')).toMatchObject({ gmKey: 'KEY', oldKey: undefined });
    expect(readAddress('/r/ABCD2345', '#k=KEY')).toMatchObject({
      step: 'return',
      code: 'ABCD2345',
      gmKey: undefined,
      oldKey: 'KEY',
    });
  });

  it('reads no key without a room code', () => expect(readAddress('/join', '#gm=KEY')).toEqual({ step: 'join' }));
});

describe('paths and the step before', () => {
  it('a step path reads back as that step', () => {
    for (const step of ['name', 'choice', 'join', 'create', 'return'] as const)
      expect(readAddress(stepPath(step))).toEqual({ step });
  });

  it('the clean path has the code but no key', () => {
    expect(cleanPath(readAddress('/r/abcd2345', '#gm=KEY'))).toBe('/r/ABCD2345');
    expect(cleanPath(readAddress('/r/ABCD2345', '#k=KEY'))).toBe('/return');
    expect(cleanPath(readAddress('//unknown'))).toBe('/');
  });

  it('"Back" goes from join and create to the choice, and from there to the name', () => {
    expect(stepBefore('join')).toBe('choice');
    expect(stepBefore('create')).toBe('choice');
    expect(stepBefore('choice')).toBe('name');
    expect(stepBefore('return')).toBe('name');
  });
});
