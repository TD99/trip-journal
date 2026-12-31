// The rules are not code this project can call, so what has to hold for every one of them is read from them.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** Each rule that writes, with the collection it sits in. */
const writing = [...rules.matchAll(/allow (?:create|update|delete|write)[^:]*: if ([^;]*);/g)].map((m) => ({
  where: [...rules.slice(0, m.index).matchAll(/match \/([\w]+)\//g)].at(-1)![1],
  condition: m[1],
}));

describe('maintenance', () => {
  it('stops every write but those of the settings and their log', () => {
    expect(writing.length).toBeGreaterThan(20);
    // These stay writable, so that a maintenance can be ended. The log checks what it is asked to record.
    const open = writing.filter((w) => !['settings', 'appHead', 'accessLog'].includes(w.where));
    expect(open.filter((w) => !w.condition.startsWith('open() && ')).map((w) => w.where)).toEqual([]);
    expect(writing.find((w) => w.where === 'accessLog')!.condition).toContain('open()');
  });
});
