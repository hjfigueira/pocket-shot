import { describe, expect, it } from 'vitest';
import { canonicalKey, isUserId, parseUserId } from '../../shared/protocol.js';
import { afterIdChanged, joinRequest, newUserId, readUserIdField, refreshField } from '../../client/src/userid.js';

const ID = '3f2a9c1e-7b4d-4e8a-9f0c-2d6b1a5e8c47';
const OTHER = '0b1c2d3e-4f50-4617-8899-aabbccddeeff';
const OLD_KEY = 'aB3_dE6-gH9iJ2kL5mN8oP1qR4sT7uVw'; // 24 random bytes in base64url, as keys were before UUIDs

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

describe('canonicalKey and isUserId (home-user-id: the device keeps the User ID in its standard form)', () => {
  it('lowercases a UUID', () => expect(canonicalKey(ID.toUpperCase())).toBe(ID));
  it('leaves an older key alone', () => expect(canonicalKey(OLD_KEY)).toBe(OLD_KEY));
  it('only a lowercase hyphenated UUID is a User ID', () => {
    expect(isUserId(ID)).toBe(true);
    for (const value of [ID.toUpperCase(), ID.replace(/-/g, ''), OLD_KEY, `${ID}x`, 42, undefined])
      expect(isUserId(value)).toBe(false);
  });
});

describe('newUserId (recovery-key: new User IDs share one readable form)', () => {
  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('is a lowercase UUID v4, whatever the random bytes', () => {
    for (const fill of [0x00, 0xff, 0xab]) {
      const id = newUserId((b) => b.fill(fill));
      expect(id).toHaveLength(36);
      expect(id).toMatch(UUID_V4);
      expect(isUserId(id)).toBe(true);
    }
  });

  it('uses the random source it is given', () =>
    expect(newUserId((b) => b.map((_, i) => i))).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f'));

  it('uses the browser random source by default', () => expect(newUserId()).toMatch(UUID_V4));
});

describe('readUserIdField (home-user-id, account-recovery)', () => {
  it("joining with an empty field uses this device's User ID", () =>
    expect(readUserIdField('  ', ID, ID, false)).toEqual({ t: 'device' }));

  it('the first join on a new device, with an empty field', () =>
    expect(readUserIdField('', '', undefined, false)).toEqual({ t: 'device' }));

  it('a home page left open while another tab changed the User ID joins with the device ID', () =>
    expect(readUserIdField(ID, ID, OTHER, false)).toEqual({ t: 'device' }));

  it('entering my own User ID typed differently changes nothing', () =>
    expect(readUserIdField(` ${ID.toUpperCase().replace(/-/g, '')} `, '', ID, false)).toEqual({ t: 'device' }));

  it("typing another person's User ID switches who this device is", () =>
    expect(readUserIdField(OTHER.toUpperCase(), ID, ID, false)).toEqual({ t: 'typed', id: OTHER }));

  it('a User ID typed on a device that has none is another person', () =>
    expect(readUserIdField(OTHER, '', undefined, false)).toEqual({ t: 'typed', id: OTHER }));

  it('an old per-room key typed in the home field moves that room', () =>
    expect(readUserIdField(OLD_KEY, ID, ID, false)).toEqual({ t: 'legacy', key: OLD_KEY }));

  it('the key an old recovery link filled in moves its room, even when it is a UUID', () =>
    expect(readUserIdField(OTHER, OTHER, ID, true)).toEqual({ t: 'legacy', key: OTHER }));

  it('a link key replaced by hand counts as typed', () =>
    expect(readUserIdField(ID, OTHER, undefined, true)).toEqual({ t: 'typed', id: ID }));

  it('a malformed User ID is caught on the device', () =>
    expect(readUserIdField('ana', ID, ID, false)).toEqual({ t: 'invalid' }));
});

describe('joinRequest (one-user-id: which keys a join carries)', () => {
  const deviceId = () => ID;
  const noDeviceId = () => {
    throw new Error('the device ID was not needed');
  };

  it('a typed User ID wins and never makes a device ID', () =>
    expect(joinRequest({ typedId: OTHER, saved: { token: OLD_KEY }, deviceId: noDeviceId })).toEqual({
      userId: OTHER,
    }));

  it('a room without a saved entry joins with the device ID', () =>
    expect(joinRequest({ deviceId })).toEqual({ userId: ID }));

  it('a room that already uses the device ID joins with it', () =>
    expect(joinRequest({ saved: { token: ID, usesDeviceId: true }, deviceId })).toEqual({ userId: ID }));

  it('an entry an older tab rewrote with the device ID, without the flag, joins with it', () =>
    expect(joinRequest({ saved: { token: ID }, deviceId })).toEqual({ userId: ID }));

  it('saved per-room keys move one room at a time', () =>
    expect(joinRequest({ saved: { token: OLD_KEY }, deviceId })).toEqual({ token: OLD_KEY, adopt: ID }));

  it('an old key from the home field or a #k= link moves its room', () =>
    expect(joinRequest({ legacyKey: OLD_KEY, saved: { token: ID, usesDeviceId: true }, deviceId })).toEqual({
      token: OLD_KEY,
      adopt: ID,
    }));
});

describe('refreshField (home-user-id: another tab changed the User ID; home-steps: what I typed is kept)', () => {
  const field = (value: string, shown: string, fromLink = false) => ({ value, shown, fromLink });

  it('a field the user left alone follows the device ID, and still means the device', () => {
    const refreshed = refreshField(field(ID, ID), OTHER);
    expect(refreshed).toEqual(field(OTHER, OTHER));
    expect(readUserIdField(refreshed.value, refreshed.shown, OTHER, refreshed.fromLink)).toEqual({ t: 'device' });
  });
  it('is empty once the device forgot its ID', () =>
    expect(refreshField(field(ID, ID), undefined)).toEqual(field('', '')));
  it.each([
    ['typed', field(OTHER, ID)],
    ['cleared', field('', ID)],
    ['from an old link', field(OLD_KEY, OLD_KEY, true)],
  ])('a value that was %s stays', (_how, kept) => expect(refreshField(kept, OTHER)).toEqual(kept));
});

describe('afterIdChanged (recovery-key: other tabs follow, other devices go home)', () => {
  const now = 1_000_000;

  it('another tab of this device already stored the new ID: join again', () =>
    expect(afterIdChanged(ID, OTHER, undefined, now)).toBe('rejoin'));

  it('this device asked for the change a moment ago: wait for the new ID', () =>
    expect(afterIdChanged(ID, ID, { from: ID, at: now - 2_000 }, now)).toBe('wait'));

  it('an old marker is ignored', () =>
    expect(afterIdChanged(ID, ID, { from: ID, at: now - 60_000 }, now)).toBe('elsewhere'));

  it('a marker for another ID is ignored', () =>
    expect(afterIdChanged(ID, ID, { from: OTHER, at: now }, now)).toBe('elsewhere'));

  it('no marker: the change came from another device', () =>
    expect(afterIdChanged(ID, ID, undefined, now)).toBe('elsewhere'));

  it('no stored ID: another device', () => expect(afterIdChanged(ID, undefined, undefined, now)).toBe('elsewhere'));
});
