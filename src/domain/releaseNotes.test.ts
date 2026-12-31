import { describe, expect, it } from 'vitest';
import { checkPull, parseNotes, withRelease } from './releaseNotes.ts';

const icons = ['star', 'pin'];
const body = (inside: string) => `## What changes for the user\n\nx\n\n## What will travellers notice?\n\n<!-- Title: an example -->\n${inside}\n\n## How it was checked\n\nText: not this`;
const check = (title: string, inside: string, files: string[] = []) => checkPull({ title, body: body(inside), files, icons });

describe('release notes', () => {
  it('reads one note or several, and no example left in a comment', () => {
    expect(parseNotes(body('Icon: pin\r\nTitle: A\r\nText: First line\r\nand second.\r\nTitle: B\r\nText: C'))).toEqual([
      { icon: 'pin', title: 'A', text: 'First line and second.' },
      { icon: '', title: 'B', text: 'C' },
    ]);
    expect(parseNotes(body('Icon: \nTitle: \nText: '))).toEqual([]);
    expect(parseNotes('no heading')).toEqual([]);
  });
  it('leaves no comment behind, also one inside another or never closed', () => {
    for (const inside of ['<!<!-- x -->-- Title: hidden -->', '<!--\nTitle: hidden\nText: hidden']) expect(parseNotes(body(inside)), inside).toEqual([]);
  });
  it('asks a feature for a note, and not a fix', () => {
    expect(check('feat: a map', '').errors[0]).toContain('needs a note');
    expect(check('fix: a map', '').errors).toEqual([]);
    expect(check('feat(map)!: a map', 'Title: Maps\nText: There is one.')).toMatchObject({ errors: [], notes: [{ icon: 'star' }] });
  });
  it('says what is wrong with a note', () => {
    expect(check('fix: x', 'Title: Only a title').errors[0]).toContain('both');
    expect(check('fix: x', 'Icon: cat\nTitle: A\nText: B').errors[0]).toContain('no icon "cat"');
    expect(check('fix: x', `Title: ${'a'.repeat(61)}\nText: B`).errors[0]).toContain('60');
  });
  it('warns where a change people see would not be released', () => {
    expect(check('refactor: x', '', ['src/ui/Home.tsx']).warnings).toHaveLength(1);
    expect(check('refactor: x', '', ['src/domain/deck.ts', 'src/ui/x.test.ts']).warnings).toEqual([]);
    expect(check('fix: x', '', ['src/ui/Home.tsx']).warnings).toEqual([]);
  });
  it('writes one version anew and keeps the others', () => {
    const note = { icon: 'star', title: 'A', text: 'B' };
    const old = [{ version: '1.9.0', items: [note] }];
    const next = withRelease(old, '1.10.0', [note]);
    expect(next.map((r) => r.version)).toEqual(['1.10.0', '1.9.0']);
    expect(withRelease(next, '1.10.0', [{ ...note, title: 'Corrected' }])[0].items[0].title).toBe('Corrected');
    expect(withRelease(next, '1.10.0', [])).toEqual(old);
  });
});
