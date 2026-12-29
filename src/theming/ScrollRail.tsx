// The page's scroll bar for themes that draw their own. It lies over the page rather than beside it, so it can
// slide away where there is nothing to scroll and nothing on the page moves when it does.
import { useEffect, useRef, useSyncExternalStore, type PointerEvent } from 'react';
import { useTheme } from './engine.ts';
import './scrollrail.css';

/** A finger scrolls the page itself; only a mouse wants something to hold. */
const fine = matchMedia('(pointer: fine)');
const subscribe = (l: () => void) => {
  fine.addEventListener('change', l);
  return () => fine.removeEventListener('change', l);
};

/** The shortest the handle gets on a very long page. */
const LEAST = 40;

function Rail() {
  const rail = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLElement>(null);
  const held = useRef<{ y: number; top: number } | null>(null);
  /** How far the page scrolls for each pixel the handle moves. */
  const ratio = useRef(0);

  useEffect(() => {
    const page = document.documentElement;
    page.classList.add('rail-scroll');
    const place = () => {
      const bar = rail.current!,
        over = page.scrollHeight - innerHeight;
      bar.toggleAttribute('data-idle', over <= 1);
      if (over <= 1) return;
      const size = Math.max(LEAST, (bar.clientHeight * innerHeight) / page.scrollHeight);
      const room = bar.clientHeight - size;
      ratio.current = over / room;
      thumb.current!.style.height = `${size}px`;
      thumb.current!.style.translate = `0 ${Math.min(room, scrollY / ratio.current)}px`;
    };
    const watch = new ResizeObserver(place);
    watch.observe(document.body);
    addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    return () => {
      watch.disconnect();
      removeEventListener('scroll', place);
      removeEventListener('resize', place);
      page.classList.remove('rail-scroll');
    };
  }, []);

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Beside the handle: a screenful towards the pointer, as every scroll bar does.
    if (e.target !== thumb.current) return scrollBy({ top: (e.clientY < thumb.current!.getBoundingClientRect().top ? -1 : 1) * innerHeight * 0.9 });
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = { y: e.clientY, top: scrollY };
  };
  const move = (e: PointerEvent) => {
    if (held.current) scrollTo({ top: held.current.top + (e.clientY - held.current.y) * ratio.current, behavior: 'instant' });
  };
  const up = () => {
    held.current = null;
  };

  return (
    <div ref={rail} className="scrollrail" data-idle="" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <i ref={thumb} />
    </div>
  );
}

export function ScrollRail() {
  const { theme } = useTheme();
  return useSyncExternalStore(subscribe, () => fine.matches) && theme.rail ? <Rail /> : null;
}
