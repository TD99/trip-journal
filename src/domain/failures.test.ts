import { describe, expect, it } from 'vitest';
import { AGAIN, clean, HELD, reason, report, startWithoutSaved, triesSoFar } from './failures.ts';

describe('failures', () => {
  it('counts tries in a row, and starts over once one has held', () => {
    expect(triesSoFar(2, 1000, 1000 + HELD - 1)).toBe(2);
    expect(triesSoFar(2, 1000, 1000 + HELD)).toBe(0);
  });

  it('passes over the saved copy only when restarting just did not help, and online', () => {
    expect(startWithoutSaved(0, AGAIN, true)).toBe(false);
    expect(startWithoutSaved(1000, 2000, true)).toBe(true);
    expect(startWithoutSaved(1000, 2000, false)).toBe(false);
  });

  it('names whatever was thrown', () => {
    expect(reason(new TypeError('x is  not\na function'))).toBe('TypeError: x is not a function');
    expect(reason('plain')).toBe('plain');
    expect(reason(null)).toBe('Unknown');
    expect(reason(Object.create(null))).toBe('Unknown');
    expect(reason(new Error('a'.repeat(500)))).toHaveLength(160);
  });

  it('leaves out who and which trip', () => {
    expect(clean('no access for ana.b+x@example.com here')).toBe('no access for (email) here');
    expect(clean('trips/t1/access/ana%40example.com')).toBe('trips/t1/access/(email)');
    expect(clean('/t/abc123/idea/xyz/edit')).toBe('/t/(trip)/idea/(idea)/edit');
    expect(clean('/t/abc123/idea/new')).toBe('/t/(trip)/idea/new');
    expect(clean('/t/abc/calendar?view=group&sheet=day.2030-01-01')).toBe('/t/(trip)/calendar');
  });

  it('keeps where in the code it was', () => {
    const error = new Error('broken for ana@example.com');
    error.stack = 'Error: broken for ana@example.com\n    at Route (https://trips.example/assets/index-1.js?v=2:10:5)';
    const text = report({ error, part: 'the route', where: '\n    at Route\n    at Home', path: '/t/abc', version: '1.0.0', browser: 'Test' });
    expect(text).toContain('at Route (https://trips.example/assets/index-1.js:10:5)');
    expect(text).toContain('Part: the route');
    expect(text).toContain('In:\nat Route\nat Home');
    expect(text).not.toMatch(/ana|abc/);
  });
});
