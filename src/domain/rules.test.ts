import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assembled } from '../../scripts/build-rules.ts';

describe('the database rules', () => {
  it('are the parts in rules/, put together', () => {
    expect(readFileSync('firestore.rules', 'utf8').replace(/\r\n/g, '\n'), 'Run npm run build:rules').toBe(assembled());
  });
  it('leave no part out', () => {
    for (const file of readdirSync('rules', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.rules')))
      expect(assembled(), file).toContain(readFileSync(`rules/${file}`, 'utf8').replace(/\r\n/g, '\n'));
  });
});
