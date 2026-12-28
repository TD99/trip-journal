import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The place in the phone's top bar where a page puts its title and tools. */
export const BarSlot = createContext<HTMLElement | null>(null);

const narrow = matchMedia('(max-width: 899px)');
const watch = (on: () => void) => {
  narrow.addEventListener('change', on);
  return () => narrow.removeEventListener('change', on);
};

/**
 * A page's title and the tools for the whole page. Phones and tablets have them
 * in the top bar, so they take no room of their own; beside the sidebar they head the page.
 */
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  const slot = useContext(BarSlot);
  const inBar = useSyncExternalStore(watch, () => narrow.matches);
  const head = (
    <>
      <h1 onClick={inBar ? () => scrollTo({ top: 0, behavior: 'smooth' }) : undefined}>{title}</h1>
      {children && <div className="head-tools">{children}</div>}
    </>
  );
  if (!inBar) return <div className="page-head">{head}</div>;
  return slot && createPortal(head, slot);
}
