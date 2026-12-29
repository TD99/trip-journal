// What a theme is made of. The stylesheet only ever asks for these tokens, as `var(--name)`;
// a theme answers them. Adding a token here makes every theme account for it.

/** The colours a theme has to choose for itself. Everything else can be worked out from them. */
export interface Palette {
  /** The page. */ paper: string;
  /** What lies on it. */ card: string;
  /** Text, and the ground of the strongest buttons. */ ink: string;
  /** Text that steps back. */ soft: string;
  /** Hairlines and outlines. */ line: string;
  /** No, danger. */ red: string;
  /** Maybe, highlights. */ gold: string;
  /** Yes, done. */ pine: string;
  /** Skip, focus. */ plum: string;
  /** The sky of the signed-out pages. Dark in every theme. */ night: string;
}

/** Every token of the stylesheet, grouped by what it is for. */
export const TOKENS = [
  // The palette itself, and the trip's own colour, which a trip sets when it opens.
  'paper',
  'card',
  'ink',
  'soft',
  'line',
  'red',
  'gold',
  'pine',
  'plum',
  'night',
  'accent',
  'accent-ink',
  // What the strongest buttons are made of (any CSS background), and their text.
  'face',
  'on-face',
  // Text on filled grounds.
  'on-ink',
  'on-tone',
  'on-gold',
  'on-night',
  'on-night-soft',
  // A meaning as text or icon on card and paper, where its fill colour may be too dark or too pale.
  'good-ink',
  'bad-ink',
  'warn-ink',
  'gold-deep',
  'focus',
  // Grounds: form fields, wells, tracks and the pale washes behind messages.
  'field',
  'sunken',
  'track',
  'tab-pill',
  'dash',
  'grab',
  'scrollbar',
  'skeleton',
  'shimmer',
  'code',
  'good-wash',
  'warn-wash',
  'bad-wash',
  'plum-wash',
  'notice',
  'good-fill',
  'gold-fill',
  'fill-rest',
  'pine-bright',
  'stripe-a',
  'stripe-b',
  // The must-do star.
  'must',
  'must-edge',
  'on-must',
  // How many are free, from nobody to everybody.
  'heat-0',
  'heat-1',
  'heat-2',
  'heat-3',
  'heat-4',
  'heat-5',
  'on-heat-0',
  'on-heat-1',
  'on-heat-2',
  'on-heat-3',
  'on-heat-4',
  'on-heat-5',
  // Darkness: the tint of shadows, of the shade over photos, and what dims a page under a window.
  'shadow',
  'shadow-deep',
  'shade',
  'scrim',
  // How far things stand off the page.
  'lift-panel',
  'lift-thumb',
  'lift-card',
  'lift-bar',
  'lift-deck',
  'lift-answer',
  'lift-menu',
  'lift-window',
  'lift-toast',
  'lift-fab',
  // Shape. `round` scales every other radius: 0 is square, 1 is as drawn.
  'round',
  'r-control',
  'r-card',
  'r-sheet',
  'r-pill',
  'r-round',
  'stroke',
  'stroke-strong',
  // Type. `text-size` scales the whole app, `display-size` the headings alone.
  'display',
  'body',
  'text-size',
  'display-size',
  'tracking',
  // Motion.
  'quick',
  'move',
  'ease',
] as const;

export type Token = (typeof TOKENS)[number];
export type Tokens = Record<Token, string>;

/** Colours for the phone's own status bar, which only takes plain ones. */
export interface Bars {
  page: string;
  /** With a window or sheet open. */ dimmed: string;
  /** Over a trip's photo. */ photo: string;
  photoDimmed: string;
}

export interface Theme {
  id: string;
  /** As shown in the picker. */ name: string;
  /** Tells the browser how to draw what it draws itself. */ scheme: 'light' | 'dark';
  tokens: Tokens;
  bars: Bars;
  /** Whether the cherry tree grows here. A theme with a scene of its own does without. */ blossom: boolean;
  /** The theme's dot in the picker: any CSS background. */ backdrop: string;
  /** A scroll bar of the theme's own for the page, drawn by its skin as `.scrollrail`. */ rail: boolean;
}
