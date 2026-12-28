import { useLayoutEffect, type RefObject } from 'react';

/** A trip's cover flies between its card in the list and the top of the trip, both ways. */
let flight: { id: string; ghost: HTMLElement; words: { el: HTMLElement; from: Words | null }[]; timer: number; frame?: number } | null = null;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = { duration: 380, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)', fill: 'forwards' } as const;

function drop() {
  if (!flight) return;
  clearTimeout(flight.timer);
  flight.ghost.remove();
  flight = null;
}

const place = (r: { left: number; top: number; width: number; height: number }, radius: string) => ({
  left: `${r.left}px`,
  top: `${r.top}px`,
  width: `${r.width}px`,
  height: `${r.height}px`,
  borderRadius: radius,
});

type Words = NonNullable<ReturnType<typeof words>[number]>;

/** The name and dates on a cover: what they say and where they sit, measured from its bottom left corner. */
function words(cover: HTMLElement) {
  const box = cover.getBoundingClientRect();
  return [cover.querySelector<HTMLElement>('h1, h2'), cover.querySelector<HTMLElement>('p')].map((el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const size = parseFloat(css.fontSize);
    return {
      text: el.textContent ?? '',
      size,
      left: r.left - box.left,
      bottom: box.bottom - r.bottom,
      style: {
        fontFamily: css.fontFamily,
        fontWeight: css.fontWeight,
        fontStretch: css.fontStretch,
        fontSize: css.fontSize,
        letterSpacing: css.letterSpacing,
        lineHeight: css.lineHeight,
        // One line stays one line all the way, however narrow the box is in between.
        whiteSpace: r.height > parseFloat(css.lineHeight) * 1.5 ? 'normal' : 'nowrap',
        // A pixel to spare, so rounding never breaks a line.
        width: `${r.width + 1}px`,
        left: `${r.left - box.left}px`,
        bottom: `${box.bottom - r.bottom}px`,
      },
    };
  });
}

/** How words set as `set` must be moved and sized to stand where `at` has them. */
const stand = (set: Words, at: Words) => `translate(${at.left - set.left}px, ${set.bottom - at.bottom}px) scale(${at.size / set.size})`;

/** The darkening over a cover, which the card and the top of the trip each do their own way. */
const shade = (cover: HTMLElement) => getComputedStyle(cover, '::after').backgroundImage;
function shadeLayer(ghost: HTMLElement, image: string) {
  const layer = document.createElement('i');
  layer.style.backgroundImage = image;
  // Under the words, over whatever darkening is already there.
  ghost.insertBefore(layer, ghost.querySelector(':scope > span'));
  return layer;
}

/** What a cover carries besides its words. It cannot fly, so it fades. */
const extras = (cover: HTMLElement) => [...cover.querySelectorAll<HTMLElement>('.credit, .to-go')];

/**
 * At once, while the old page is still there to measure. Only a cover that is in
 * sight flies; `patience` is how long it waits for somewhere to land.
 */
function takeOff(id: string, cover: HTMLElement, patience: number) {
  drop();
  const rect = cover.getBoundingClientRect();
  if (rect.bottom < 80 || rect.top > innerHeight) return;
  const { image = '', color = '' } = cover.dataset;
  const ghost = document.createElement('div');
  ghost.className = 'flight';
  Object.assign(ghost.style, place(rect, getComputedStyle(cover).borderRadius), { backgroundColor: color, backgroundImage: image ? `url("${image}")` : '' });
  const carried = words(cover).map((from) => {
    const el = ghost.appendChild(document.createElement('span'));
    if (from) {
      el.textContent = from.text;
      Object.assign(el.style, from.style);
    }
    return { el, from };
  });
  for (const x of extras(cover)) {
    const r = x.getBoundingClientRect();
    const copy = ghost.appendChild(x.cloneNode(true) as HTMLElement);
    Object.assign(copy.style, { position: 'absolute', zIndex: '1', margin: '0', left: `${r.left - rect.left}px`, top: `${r.top - rect.top}px`, width: `${r.width}px`, right: 'auto', bottom: 'auto' });
    copy.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' });
  }
  shadeLayer(ghost, shade(cover));
  document.body.appendChild(ghost);
  flight = { id, ghost, words: carried, timer: window.setTimeout(drop, patience) };
}

function land(id: string, el: HTMLElement) {
  const mine = flight;
  if (!mine || mine.id !== id) return;
  clearTimeout(mine.timer);
  el.style.visibility = 'hidden';
  // The page is there at once, with whatever rides up over the cover staying on top of the flight.
  const over: HTMLElement[] = [];
  for (let next = el.nextElementSibling as HTMLElement | null; el.matches('section') && next; next = next.nextElementSibling as HTMLElement | null) over.push(next);
  for (const x of over) Object.assign(x.style, { position: 'relative', zIndex: '16' });
  // The page's own entrance would trap them under it. Marked for good, so it does not replay later.
  el.parentElement?.setAttribute('data-landed', '');
  el.closest('.page')?.setAttribute('data-landed', '');
  let arrived = false;
  const arrive = () => {
    if (flight === mine) drop();
    if (arrived) return;
    arrived = true;
    el.style.visibility = '';
    for (const x of extras(el)) x.animate({ opacity: [0, 1] }, 220);
    for (const x of over) Object.assign(x.style, { position: '', zIndex: '' });
  };
  // Whatever happens to the animation, say in a window put aside, the flight ends.
  mine.timer = window.setTimeout(arrive, 900);
  const fly = () => {
    words(el).forEach((to, i) => {
      const { el: span, from } = mine.words[i];
      if (!to || !from) return;
      // Set once, at the larger of the two sizes, and only moved and scaled from there: nothing reflows on the way.
      const set = to.size > from.size ? to : from;
      span.textContent = set.text;
      Object.assign(span.style, set.style);
      span.animate({ transform: [stand(set, from), stand(set, to)] }, timing);
    });
    const before = mine.ghost.querySelector<HTMLElement>(':scope > i')!;
    before.animate({ opacity: [1, 0] }, timing);
    // One layer for the landing's darkening, however often this end is found again on the way.
    const after = mine.ghost.querySelector<HTMLElement>(':scope > i + i') ?? shadeLayer(mine.ghost, shade(el));
    after.getAnimations().forEach((a) => a.cancel());
    after.animate({ opacity: [0, 1] }, timing);
    // What rides over the cover follows its lower edge, so it never slices across the name on the way.
    const behind = mine.ghost.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
    for (const x of over) x.animate({ translate: [`0 ${behind + 32}px`, '0 0'] }, { ...timing, fill: 'none' });
    // The bar's white lettering needs the picture behind it before it shows.
    if (over.length) document.querySelector('.app.on-home .top')?.animate({ opacity: [0, 0, 1] }, timing.duration);
    mine.ghost.animate(place(el.getBoundingClientRect(), getComputedStyle(el).borderRadius), timing).onfinish = arrive;
  };
  // A frame later the page has its scroll position. Landing twice, as React does in development,
  // must still fly only once, or the darkening is laid on twice over.
  cancelAnimationFrame(mine.frame ?? 0);
  mine.frame = requestAnimationFrame(() => {
    if (flight === mine) fly();
  });
}

/**
 * `ref` marks one end of the flight: it lands here if one is under way, and takes
 * off from here when the element goes away because the address became `to`.
 */
export function useTripMorph(ref: RefObject<HTMLElement | null>, id: string, to: (path: string) => boolean, patience = 1500) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || still()) return;
    land(id, el);
    return () => {
      el.style.visibility = '';
      if (to(location.pathname.replace(/\/$/, '') || '/')) takeOff(id, el, patience);
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
}
