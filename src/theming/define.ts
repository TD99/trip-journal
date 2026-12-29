import { fade, mix, readableOn } from './color.ts';
import type { Bars, Palette, Theme, Tokens } from './contract.ts';

const DISPLAY = "'Bricolage Grotesque Variable', system-ui, sans-serif";
const BODY = "'Atkinson Hyperlegible Next Variable', system-ui, sans-serif";

/** Every token, worked out from the palette. A theme replaces whichever it wants different. */
export function derive(p: Palette, scheme: Theme['scheme']): Tokens {
  const dark = scheme === 'dark';
  const white = '#ffffff';
  const shadow = dark ? '#000000' : mix(p.ink, '#000000', 0.1);
  /** A tint of `colour` lying on the card. */
  const wash = (colour: string, share = dark ? 0.26 : 0.16) => mix(p.card, colour, share);
  /** `colour` pushed towards the text colour until it reads as text. */
  const asText = (colour: string) => mix(colour, dark ? white : p.ink, dark ? 0.45 : 0.1);
  // Rising heat always moves away from the page: darker by day, brighter by night.
  const heat = dark
    ? [mix(p.card, p.line, 0.5), mix(p.card, p.gold, 0.25), mix(p.card, p.gold, 0.5), mix(p.red, p.gold, 0.35), mix(p.gold, p.red, 0.25), mix(p.gold, white, 0.4)]
    : [mix(p.paper, p.line, 0.5), mix(p.gold, white, 0.55), mix(p.gold, p.red, 0.2), mix(p.red, p.gold, 0.1), mix(p.red, p.plum, 0.55), mix(p.plum, p.night, 0.6)];
  const onHeat = heat.map((h) => readableOn(h, p.ink, white, p.night));
  return {
    ...p,
    accent: p.red,
    'accent-ink': dark ? 'color-mix(in srgb, var(--accent) 50%, #fff)' : 'var(--accent)',
    face: 'var(--ink)',
    'on-face': 'var(--on-ink)',
    'on-ink': readableOn(p.ink, p.card, white),
    'on-tone': white,
    'on-gold': readableOn(p.gold, p.ink, p.night),
    'on-night': white,
    'on-night-soft': mix(white, p.night, 0.15),
    'good-ink': asText(p.pine),
    'bad-ink': asText(p.red),
    'warn-ink': dark ? mix(p.gold, white, 0.2) : mix(p.gold, '#3a2000', 0.65),
    'gold-deep': mix(p.gold, '#3a2000', 0.45),
    focus: dark ? p.gold : p.plum,
    field: dark ? mix(p.card, p.paper, 0.45) : white,
    sunken: dark ? mix(p.paper, '#000000', 0.3) : mix(p.paper, p.line, 0.5),
    track: dark ? p.line : mix(p.paper, p.line, 0.6),
    'tab-pill': mix(p.card, p.line, 0.6),
    dash: mix(p.line, p.soft, 0.3),
    grab: mix(p.line, p.soft, 0.4),
    scrollbar: mix(p.line, p.soft, 0.25),
    skeleton: mix(p.paper, p.line, 0.6),
    shimmer: dark ? fade(p.ink, 0.12) : fade(white, 0.6),
    code: fade(p.line, 0.5),
    'good-wash': wash(p.pine),
    'warn-wash': wash(p.gold, dark ? 0.22 : 0.3),
    'bad-wash': wash(p.red),
    'plum-wash': wash(p.plum),
    notice: wash(p.gold, dark ? 0.16 : 0.2),
    'good-fill': wash(p.pine, dark ? 0.5 : 0.28),
    'gold-fill': wash(p.gold, dark ? 0.35 : 0.5),
    'fill-rest': mix(p.card, p.line, 0.4),
    'pine-bright': mix(p.pine, white, 0.18),
    'stripe-a': wash(p.gold, dark ? 0.32 : 0.4),
    'stripe-b': wash(p.gold, 0.18),
    must: `linear-gradient(160deg, ${mix(p.gold, white, 0.2)}, ${mix(p.gold, p.red, 0.18)})`,
    'must-edge': mix(p.gold, p.red, 0.18),
    'on-must': readableOn(p.gold, p.ink, p.night),
    'heat-0': heat[0],
    'heat-1': heat[1],
    'heat-2': heat[2],
    'heat-3': heat[3],
    'heat-4': heat[4],
    'heat-5': heat[5],
    'on-heat-0': onHeat[0],
    'on-heat-1': onHeat[1],
    'on-heat-2': onHeat[2],
    'on-heat-3': onHeat[3],
    'on-heat-4': onHeat[4],
    'on-heat-5': onHeat[5],
    shadow,
    'shadow-deep': mix(shadow, '#000000', 0.5),
    shade: mix(p.night, '#000000', 0.4),
    scrim: fade(mix(p.night, '#000000', dark ? 0.7 : 0.4), 0.66),
    'lift-panel': 'none',
    'lift-thumb': `0 1px 4px ${fade(shadow, dark ? 0.5 : 0.15)}`,
    'lift-card': `0 10px 30px ${fade(shadow, dark ? 0.4 : 0.12)}`,
    'lift-bar': `0 10px 24px -8px ${fade(shadow, dark ? 0.7 : 0.25)}`,
    'lift-deck': `0 10px 28px ${fade(shadow, dark ? 0.45 : 0.17)}`,
    'lift-answer': `0 1px 2px ${fade(shadow, 0.1)}, 0 12px 28px -8px ${fade(shadow, dark ? 0.6 : 0.22)}`,
    'lift-menu': `0 0 0 1px ${dark ? p.line : fade(shadow, 0.08)}, 0 18px 44px -8px ${fade(shadow, dark ? 0.7 : 0.24)}`,
    'lift-window': `0 24px 60px ${fade(shadow, dark ? 0.6 : 0.4)}`,
    'lift-toast': `0 12px 32px -12px ${fade(shadow, dark ? 0.8 : 0.35)}`,
    'lift-fab': `0 8px 20px -6px ${fade(shadow, dark ? 0.8 : 0.5)}`,
    round: '1',
    'r-control': '12px',
    'r-card': '20px',
    'r-sheet': '26px',
    'r-pill': '999px',
    'r-round': '50%',
    stroke: '1.5px',
    'stroke-strong': '2px',
    display: DISPLAY,
    body: BODY,
    'text-size': '100%',
    'display-size': '1',
    tracking: '-0.02em',
    quick: '0.16s',
    move: '0.26s',
    ease: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
  };
}

export interface Recipe extends Omit<Theme, 'tokens' | 'bars' | 'blossom' | 'backdrop' | 'rail'> {
  palette: Palette;
  tokens?: Partial<Tokens>;
  bars?: Partial<Bars>;
  blossom?: boolean;
  backdrop?: string;
  rail?: boolean;
}

/** A finished theme from its palette and whatever it wants to say beyond that. */
export function defineTheme({ palette, tokens, bars, blossom = false, backdrop = palette.paper, rail = false, ...rest }: Recipe): Theme {
  const under = mix(palette.night, '#000000', 0.4);
  return {
    ...rest,
    blossom,
    backdrop,
    rail,
    tokens: { ...derive(palette, rest.scheme), ...tokens },
    bars: { page: palette.paper, dimmed: mix(palette.paper, under, 0.66), photo: mix(palette.night, '#ffffff', 0.08), photoDimmed: mix(palette.night, '#000000', 0.25), ...bars },
  };
}
