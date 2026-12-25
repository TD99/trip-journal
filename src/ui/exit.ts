import { useLayoutEffect, type RefObject } from 'react';

/** Menus and dialogs leave the way they came: a lifeless copy fades out where the real one was. */
export function useExit(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    return () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const copy = el.cloneNode(true) as HTMLElement;
      const scrolled = el.querySelector('.modal-body')?.scrollTop ?? 0;
      const parent = el.parentNode as HTMLElement | null;
      queueMicrotask(() => {
        // Still there means React only rehearsed the removal.
        if (el.isConnected || !parent?.isConnected) return;
        copy.classList.add('ghost');
        // A lifeless popover would not be shown at all.
        copy.removeAttribute('popover');
        copy.setAttribute('inert', '');
        for (const x of copy.querySelectorAll('[id]')) x.removeAttribute('id');
        if (copy instanceof HTMLDialogElement) copy.setAttribute('open', '');
        // A sheet was above everything; inside the bar it was opened from it would be cut to the bar.
        (copy.classList.contains('as-sheet') ? document.body : parent).appendChild(copy);
        const body = copy.querySelector('.modal-body');
        if (body) body.scrollTop = scrolled;
        setTimeout(() => copy.remove(), 200);
      });
    };
  }, [ref]);
}
