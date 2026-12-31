// What the "What’s new" sheet says, newest first. releases.json is written by the release workflow
// from the notes in the pull requests (CONTRIBUTING.md, "Releasing"); nobody edits it for a release.
// An entry stays hidden until its version is the one running.
import releases from './releases.json' with { type: 'json' };
import type { IconName } from './ui/bits.tsx';

export interface Release {
  version: string;
  items: { icon: IconName; title: string; text: string }[];
}

export const RELEASES = releases as Release[];
