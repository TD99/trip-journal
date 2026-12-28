import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Whatever is pinned over the screen while `when` matches. It is drawn outside
 * the page, which slides in and would otherwise carry it along until it settled.
 */
export function Afloat({ when, children }: { when: string; children: (floating: boolean) => ReactNode }) {
  const media = matchMedia(when);
  const floating = useSyncExternalStore(
    (on) => {
      media.addEventListener('change', on);
      return () => media.removeEventListener('change', on);
    },
    () => media.matches,
  );
  return floating ? createPortal(children(true), document.body) : children(false);
}
