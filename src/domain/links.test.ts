import { describe, expect, it } from 'vitest';
import { cleanLink, linkProblem, LINK_LIMIT, tidyLink } from './links.ts';

const url = 'https://example.com/photo.jpg';

describe('links', () => {
  it('tidies what people paste', () => {
    for (const pasted of [
      'Https://example.com/photo.jpg',
      '  https://example.com/photo.jpg ',
      'example.com/photo.jpg',
      'Look at this: https://example.com/photo.jpg.',
      'Photo (https://example.com/photo.jpg)',
    ])
      expect(cleanLink(pasted).url, pasted).toBe(url);
  });

  it('keeps a bracket that belongs to the name', () => {
    expect(cleanLink('https://example.com/Tower_(2).jpg').url).toBe('https://example.com/Tower_(2).jpg');
  });

  it('accepts a long encoded link', () => {
    const name = encodeURIComponent('東'.repeat(70));
    expect(cleanLink(`https://example.com/thumb/${name}.jpg/1280px-${name}.jpg`).url).toBeTruthy();
  });

  it('says what is wrong, naming the field', () => {
    expect(linkProblem('just words', 'photo link')).toBe('The photo link is not a link.');
    expect(linkProblem('http://example.com/a.jpg', 'cover link')).toContain('The cover link is not secure');
    expect(linkProblem(`https://example.com/${'a'.repeat(LINK_LIMIT)}`, 'photo link')).toContain('too long');
    expect(linkProblem('', 'photo link')).toBeNull();
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'photo.jpg']) expect(cleanLink(bad).problem, bad).toBe('none');
    expect(tidyLink('just words')).toBe('just words');
  });
});
