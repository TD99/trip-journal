// What the "What’s new" sheet says after an update, newest first. Written for the people using the app,
// not copied from the changelog. Every x.y.0 release needs an entry, which the tests insist on;
// a fix release may have one. An entry stays hidden until its version is the one running.
import type { IconName } from './ui/bits.tsx';

export interface Release {
  version: string;
  items: { icon: IconName; title: string; text: string }[];
}

export const RELEASES: Release[] = [
  {
    version: '1.5.0',
    items: [
      {
        icon: 'shield',
        title: 'Trouble stays small',
        text: 'If something on a page goes wrong, only that part steps aside and the rest keeps working. Try again brings it back.',
      },
    ],
  },
  {
    version: '1.4.0',
    items: [
      { icon: 'people', title: 'Helpers', text: 'Someone can now run a trip without travelling: they are not asked whether they are coming and not counted. Give the role under Organize, People.' },
      {
        icon: 'gear',
        title: 'Admin center',
        text: 'Admins now manage who may use the app, under Admin center on Your trips. They no longer see trips they are not on: add yourself under Trips there.',
      },
      { icon: 'update', title: 'Updates on your say', text: 'Admins can set new versions to wait until you agree. You then see what is new, with Update and Later.' },
      { icon: 'info', title: 'Word from your admins', text: 'They can put a short message at the top of the app, and pause changes while they work on it.' },
    ],
  },
  {
    version: '1.3.0',
    items: [
      { icon: 'pin', title: 'Only where you’ll be', text: 'Ideas in places you won’t visit are no longer put in front of you, and your votes there are not counted. Your calendar decides.' },
      {
        icon: 'calendar',
        title: 'More room to arrive and leave',
        text: 'Organizers can set how many days before and after the trip the calendar shows, under Organize. Flights can be picked within them.',
      },
    ],
  },
  {
    version: '1.2.0',
    items: [{ icon: 'sun', title: 'Choose a theme', text: 'Automatic, Light, Dark, Retro or Pixel art. Open the menu under your picture and tap Theme. Each device keeps its own.' }],
  },
  {
    version: '1.1.0',
    items: [{ icon: 'star', title: 'See what’s new', text: 'After a bigger update, this sheet shows you what changed.' }],
  },
];
