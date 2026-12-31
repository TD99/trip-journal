import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bootScript } from './boot.ts';
import { contrast, fade, mix, readableOn } from './color.ts';
import { TOKENS, type Token } from './contract.ts';
import { AUTO, resolve, THEMES } from './registry.ts';

const here = new URL('.', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, here), 'utf8');
const used = (css: string) => new Set([...css.matchAll(/var\(--([\w-]+)/g)].map((m) => m[1]));

describe('colour arithmetic', () => {
  it('mixes, fades and measures', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(fade('#fff', 0.5)).toBe('#ffffff80');
    expect(contrast('#000', '#fff')).toBeCloseTo(21);
    expect(readableOn('#ffee00', '#ffffff', '#101010')).toBe('#101010');
    expect(() => mix('red', '#fff', 0.5)).toThrow();
  });
});

describe('which theme a device gets', () => {
  it('follows the choice, the device, or falls back', () => {
    expect(resolve('pixel', true).id).toBe('pixel');
    expect(resolve(AUTO, true).id).toBe('dark');
    expect(resolve(AUTO, false).id).toBe('light');
    expect(resolve(null, true).id).toBe('dark');
    expect(resolve('no-longer-there', false).id).toBe('light');
  });

  it('is the same before the app has loaded', () => {
    const boot = (stored: string | null, dark: boolean) => {
      const root = { dataset: {} as Record<string, string>, style: { setProperty() {} } };
      const document = { documentElement: root, querySelector: () => ({}) };
      new Function('localStorage', 'document', 'matchMedia', bootScript())({ getItem: () => stored }, document, () => ({ matches: dark }));
      return root.dataset.theme;
    };
    for (const stored of [null, AUTO, 'nonsense', 'toString', ...THEMES.map((t) => t.id)]) for (const dark of [true, false]) expect(boot(stored, dark)).toBe(resolve(stored, dark).id);
  });
});

describe('the stylesheet and the tokens', () => {
  // The stylesheet with its parts put in, or the checks would cover only the list of them.
  const css = read('../styles.css').replace(/@import '\.\/(.+?)';/g, (_, part: string) => read(`../${part}`));

  it('uses every token, or a theme can set something that does nothing', () => {
    const everywhere = used(
      [css, read('picker.css'), JSON.stringify(THEMES), ...['../ui/Calendar.tsx', '../ui/CalendarParts.tsx', '../ui/CalendarMine.tsx', '../ui/CalendarEveryone.tsx', 'define.ts'].map(read)].join('\n'),
    );
    // Whole colours a theme reads elsewhere, or that only its skin may want.
    expect(TOKENS.filter((t) => !everywhere.has(t))).toEqual([]);
  });

  it('asks for nothing no theme answers', () => {
    // Set by the stylesheet or by a component for one element, not by a theme.
    const local = new Set([...css.matchAll(/(?:^|[\s{;])--([\w-]+):/g)].map((m) => m[1]));
    const fromCode = ['p', 'tile', 'on-tile', 'names', 'stop', 'on-stop', 'point', 'full', 'from', 'a', 'thumb-x', 'thumb-y', 'thumb-w', 'thumb-h'];
    expect([...used(css)].filter((v) => !TOKENS.includes(v as Token) && !local.has(v) && !fromCode.includes(v))).toEqual([]);
  });
});

describe.each(THEMES.map((t) => [t.name, t] as const))('%s', (_, theme) => {
  const t = theme.tokens;
  const plain = (name: Token) => {
    expect(t[name], name).toMatch(/^#[\da-f]{6}$/i);
    return t[name];
  };

  it('is complete', () => {
    expect(Object.keys(t).sort()).toEqual([...TOKENS].sort());
    expect(theme.name).toBeTruthy();
    for (const bar of Object.values(theme.bars)) expect(bar).toMatch(/^#[\da-f]{6}$/i);
  });

  it('can be read: text at 4.5 to 1', () => {
    const pairs: [Token, Token][] = [
      ['ink', 'paper'],
      ['ink', 'card'],
      ['ink', 'field'],
      ['ink', 'sunken'],
      ['soft', 'paper'],
      ['soft', 'card'],
      ['on-ink', 'ink'],
      ['on-tone', 'pine'],
      ['on-tone', 'red'],
      ['on-tone', 'plum'],
      ['on-gold', 'gold'],
      ['on-gold', 'must-edge'],
      ['on-night', 'night'],
      ['on-night-soft', 'night'],
      ['good-ink', 'card'],
      ['bad-ink', 'card'],
      ['warn-ink', 'stripe-b'],
      ['ink', 'good-wash'],
      ['ink', 'warn-wash'],
      ['ink', 'bad-wash'],
      ['ink', 'notice'],
    ];
    const poor = pairs.map(([a, b]) => `${a} on ${b}: ${contrast(plain(a), plain(b)).toFixed(2)}`).filter((s) => parseFloat(s.split(': ')[1]) < 4.5);
    expect(poor).toEqual([]);
  });

  it('can be made out: marks, large figures and focus at 3 to 1', () => {
    const pairs: [Token, Token][] = [['focus', 'paper'], ['focus', 'card'], ['bad-ink', 'bad-wash'], ...[0, 1, 2, 3, 4, 5].map((i) => [`on-heat-${i}`, `heat-${i}`] as [Token, Token])];
    const poor = pairs.map(([a, b]) => `${a} on ${b}: ${contrast(plain(a), plain(b)).toFixed(2)}`).filter((s) => parseFloat(s.split(': ')[1]) < 3);
    expect(poor).toEqual([]);
  });

  it('keeps its skin to itself', () => {
    const file = new URL(`../themes/${theme.id}/skin.css`, here);
    if (!existsSync(file)) return;
    // Outside imports, keyframes and comments there is one block, scoped to this theme.
    const rest = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@import[^;]+;/g, '');
    const top: string[] = [];
    let depth = 0,
      head = '';
    for (const c of rest) {
      if (c === '{') {
        if (!depth++) top.push(head.trim());
      } else if (c === '}') {
        depth--;
        head = '';
      } else if (!depth) head += c;
    }
    expect(depth).toBe(0);
    expect(top.filter((h) => !h.startsWith('@keyframes'))).toEqual([`:root[data-theme='${theme.id}']`]);
  });
});

it('has a folder for every theme and a theme for every folder', () => {
  expect(readdirSync(new URL('../themes', here)).sort()).toEqual(THEMES.map((t) => t.id).sort());
});
