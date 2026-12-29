import { describe, expect, it } from 'vitest';
import { toMarkdownText, type RichNode } from './richText.ts';

const text = (t: string): RichNode => ({ nodeType: 3, nodeName: '#text', textContent: t, childNodes: [] });
const el = (name: string, ...childNodes: RichNode[]): RichNode => ({
  nodeType: 1,
  nodeName: name,
  childNodes,
  textContent: childNodes.map((c) => c.textContent).join(''),
});

describe('toMarkdownText', () => {
  it('keeps paragraphs, emphasis and lists', () => {
    const root = el(
      'DIV',
      el('H3', text('Plan')),
      el('P', text('Arrive '), el('B', text('22 August ')), text('then rest.')),
      el('UL', el('LI', text('Northport'), el('UL', el('LI', text('Harbour')))), el('LI', text('Eastvale'))),
    );
    expect(toMarkdownText(root)).toBe('### Plan\n\nArrive **22 August** then rest.\n\n- Northport\n  - Harbour\n- Eastvale');
  });

  it('leaves typed symbols as text', () => {
    expect(toMarkdownText(el('DIV', el('P', text('- not a list')), el('DIV', text('2 * 3_4'))))).toBe('\\- not a list\n\n2 \\* 3\\_4');
  });

  it('keeps a pipe inside its table cell, also after a backslash', () => {
    const row = (...cells: string[]) => el('TR', ...cells.map((c) => el('TD', el('CODE', text(c)))));
    expect(toMarkdownText(el('DIV', el('TABLE', row('a|b', 'c\\'), row('d\\|e', 'f'))))).toBe('| `a\\|b` | `c\\` |\n| --- | --- |\n| `d\\|e` | `f` |');
  });
});
