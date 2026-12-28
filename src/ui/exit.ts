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
      const host = el.parentNode as HTMLElement | null;
      // A menu sheet's own host leaves with it, so its copy goes to the page instead.
      const parent = host?.classList.contains('menu-host') ? document.body : host;
      queueMicrotask(() => {
        // Still there means React only rehearsed the removal.
        if (el.isConnected || !parent?.isConnected) return;
        copy.classList.add('ghost');
        copy.setAttribute('inert', '');
        for (const x of copy.querySelectorAll('[id]')) x.removeAttribute('id');
        if (copy instanceof HTMLDialogElement) copy.setAttribute('open', '');
        // Another window still open sits in the top layer and would cover the copy, so it goes there too.
        const over = copy instanceof HTMLDialogElement && document.querySelector('dialog:modal');
        const layer = over ? Object.assign(document.createElement('div'), { className: 'ghost-layer', popover: 'manual' }) : null;
        if (layer) {
          layer.appendChild(copy);
          document.body.appendChild(layer);
          layer.showPopover();
        } else parent.appendChild(copy);
        const body = copy.querySelector('.modal-body');
        if (body) body.scrollTop = scrolled;
        setTimeout(() => (layer ?? copy).remove(), 200);
      });
    };
  }, [ref]);
}
