import { describe, expect, it } from 'vitest';
import { canonicalKey, parseUserId } from '../../shared/protocol.js';
import { joinPlan } from '../../client/src/userid.js';

const ID = '3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47';
const OLD_KEY = 'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw'; // 24 random bytes in base64url, as keys were before UUIDs
const ana = { token: ID, name: 'Ana' };

describe('parseUserId (home-user-id: the User ID is accepted however it is typed)', () => {
  it.each(['ana', '3f2a9c1e-7b4d', '3f2a9c1e-7b4d-4e8a-9f0c-zz', '', '   '])(
    'a malformed User ID "%s" is caught on the device',
    (value) => expect(parseUserId(value)).toBeNull(),
  );

  it('in capital letters', () => expect(parseUserId(ID.toUpperCase())).toBe(ID));
  it('with spaces before and after it', () => expect(parseUserId(`  ${ID} \t`)).toBe(ID));
  it('without hyphens', () => expect(parseUserId('3F2A9C1E7B4D4E8A9F0C2D6B1A5E8C47')).toBe(ID));
  it('an older key is taken as it is, case kept', () => expect(parseUserId(` ${OLD_KEY} `)).toBe(OLD_KEY));
});

describe('canonicalKey (recovery-key: new User IDs share one readable form)', () => {
  it('lowercases a UUID', () => expect(canonicalKey(ID.toUpperCase())).toBe(ID));
  it('leaves an older key alone', () => expect(canonicalKey(OLD_KEY)).toBe(OLD_KEY));
});

describe('joinPlan (home-user-id)', () => {
  it('joining with the prefilled User ID returns as that character', () =>
    expect(joinPlan(ID, ana)).toEqual({ t: 'saved' }));

  it('entering my own User ID typed differently is still an ordinary join', () =>
    expect(joinPlan(` ${ID.toUpperCase().replace(/-/g, '')} `, ana)).toEqual({ t: 'saved' }));

  it('an empty field on a device without a character joins as new without asking', () =>
    expect(joinPlan('  ')).toEqual({ t: 'new' }));

  it('emptying the field when the device already plays someone asks first', () =>
    expect(joinPlan('', ana)).toEqual({ t: 'new', ask: 'Ana' }));

  it('a malformed User ID is caught on the device', () => expect(joinPlan('ana', ana)).toEqual({ t: 'invalid' }));

  it('another User ID recovers the character it belongs to', () => {
    const other = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';
    expect(joinPlan(other.toUpperCase(), ana)).toEqual({ t: 'recover', key: other });
    expect(joinPlan(other)).toEqual({ t: 'recover', key: other });
  });
});
