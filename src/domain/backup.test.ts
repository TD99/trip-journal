import { describe, expect, it } from 'vitest';
import { decode, encode, onlyTrip, open, seal, type Kinds } from '../../scripts/backup-format.ts';

class Time {
  constructor(
    public seconds: number,
    public nanoseconds: number,
  ) {}
}
const is: Kinds = {
  isTimestamp: (v): v is Time => v instanceof Time,
  isPoint: (_v): _v is { latitude: number; longitude: number } => false,
  isRef: (_v): _v is { path: string } => false,
  timestamp: (s, n) => new Time(s, n),
  point: (latitude, longitude) => ({ latitude, longitude }),
  ref: (path) => ({ path }),
};
const passphrase = 'a passphrase that is long enough';
const backup = { project: 'p', at: '2027-01-01T00:00:00Z', documents: [{ path: 'trips/a', data: { name: 'Secret trip' } }] };

describe('backup', () => {
  it('opens with its passphrase and no other, and shows nothing without it', () => {
    const file = seal(backup, passphrase);
    expect(open(file, passphrase)).toEqual(backup);
    expect(file.includes('Secret trip')).toBe(false);
    expect(() => open(file, `${passphrase}!`)).toThrow('Wrong passphrase');
    expect(() => seal(backup, 'short')).toThrow('at least 20');
    file[file.length - 1] ^= 1;
    expect(() => open(file, passphrase)).toThrow('damaged');
  });
  it('keeps what JSON cannot hold', () => {
    const value = { at: new Time(5, 6), list: [{ n: Infinity }], bytes: Buffer.from('x'), plain: 'y' };
    expect(decode(JSON.parse(JSON.stringify(encode(value, is))), is)).toEqual(value);
  });
  it('can pick one trip', () => {
    const docs = ['trips/a', 'trips/a/ideas/x', 'trips/ab', 'admins/y'].map((path) => ({ path, data: {} }));
    expect(onlyTrip(docs, 'a').map((d) => d.path)).toEqual(['trips/a', 'trips/a/ideas/x']);
    expect(onlyTrip(docs)).toHaveLength(4);
  });
});
