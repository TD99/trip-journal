// Colour arithmetic for working out one shade from another. Plain numbers, so the tests can hold themes to a contrast.

type Rgb = [number, number, number];

export function parse(hex: string): Rgb {
  const h = hex.slice(1);
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) throw new Error(`Not a plain hex colour: ${hex}`);
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

const hex = (rgb: Rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** `a` with `share` (0 to 1) of `b` stirred in. */
export const mix = (a: string, b: string, share: number) => {
  const [x, y] = [parse(a), parse(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * share) as Rgb);
};

/** The colour let through: `opacity` from 0 to 1. */
export const fade = (colour: string, opacity: number) =>
  hex(parse(colour)) +
  Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0');

const luminance = (colour: string) => {
  const [r, g, b] = parse(colour).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast, 1 to 21. */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Whichever of the choices reads best on `ground`. */
export const readableOn = (ground: string, ...choices: string[]) => choices.reduce((best, c) => (contrast(c, ground) > contrast(best, ground) ? c : best));
