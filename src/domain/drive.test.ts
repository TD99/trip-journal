import { describe, expect, it } from 'vitest';
import { driveFolder } from './drive.ts';

describe('driveFolder', () => {
  it('reads the id from the links Drive hands out', () => {
    for (const link of [
      'https://drive.google.com/drive/folders/1AbC_def-GhIjKlMn?usp=sharing',
      'https://drive.google.com/drive/u/2/folders/1AbC_def-GhIjKlMn',
      'https://drive.google.com/open?id=1AbC_def-GhIjKlMn',
    ])
      expect(driveFolder(link)).toBe('1AbC_def-GhIjKlMn');
  });
  it('refuses anything else', () => {
    for (const link of ['', null, 'https://evil.test/drive/folders/1AbC_def-GhIjKlMn', 'https://docs.google.com/document/d/1AbC_def-GhIjKlMn/edit']) expect(driveFolder(link)).toBeNull();
  });
});
