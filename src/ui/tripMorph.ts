import { useLayoutEffect, type RefObject } from 'react';

/** A trip's cover flies between its card in the list and the top of the trip, both ways. */
let flight: { id: string; ghost: HTMLElement; words: HTMLElement[]; timer: number } | null = null;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = { duration: 380, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)', fill: 'forwards' } as const;

function drop() {
  if (!flight) return;
  clearTimeout(flight.timer);
  flight.ghost.remove();
  flight = null;
}

const place = (r: { left: number; top: number; width: number; height: number }, radius: string) =>
  ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });

/** The name and dates on a cover: what they say and where they sit, measured from its bottom left corner. */
function words(cover: HTMLElement) {
  const box = cover.getBoundingClientRect();
  return [cover.querySelector<HTMLElement>('h1, h2'), cover.querySelector<HTMLElement>('p')].map((el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    return {
      text: el.textContent ?? '',
      // One line stays one line all the way, however narrow the box is in between.
      wrap: r.height > parseFloat(css.lineHeight) * 1.5 ? 'normal' : 'nowrap',
      font: { fontFamily: css.fontFamily, fontWeight: css.fontWeight, fontStretch: css.fontStretch, letterSpacing: css.letterSpacing },
      // A pixel to spare, so rounding never breaks a line.
      at: { left: `${r.left - box.left}px`, bottom: `${box.bottom - r.bottom}px`, width: `${r.width + 1}px`, fontSize: css.fontSize, lineHeight: css.lineHeight },
    };
  });
}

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
  const carried = words(cover).map((w) => {
    const el = ghost.appendChild(document.createElement('span'));
    if (w) {
      el.textContent = w.text;
      Object.assign(el.style, w.font, w.at, { whiteSpace: w.wrap });
    }
    return el;
  });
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
    for (const x of over) Object.assign(x.style, { position: '', zIndex: '' });
  };
  // Whatever happens to the animation, say in a window put aside, the flight ends.
  mine.timer = window.setTimeout(arrive, 900);
  const fly = () => {
    words(el).forEach((w, i) => {
      if (!w) return;
      mine.words[i].textContent = w.text;
      mine.words[i].style.whiteSpace = w.wrap;
      mine.words[i].animate(w.at, timing);
    });
    mine.ghost.animate(place(el.getBoundingClientRect(), getComputedStyle(el).borderRadius), timing).onfinish = arrive;
  };
  // A frame later the page has its scroll position.
  requestAnimationFrame(() => { if (flight === mine) fly(); });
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
