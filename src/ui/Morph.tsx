import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './bits.tsx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = { duration: 380, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)' };

/** A dialog that grows out of the thing you pressed, and folds back into it. */
export function Morph({ from, label, head, onClose, children }: {
  from: HTMLElement; label: string; head: ReactNode; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const outside = useRef(false);
  const tile = getComputedStyle(from);
  const colours = useRef({ '--tile': tile.backgroundColor, '--on-tile': tile.color } as CSSProperties).current;

  /** The box squeezed onto the tile. */
  const onTile = () => {
    const a = from.getBoundingClientRect(), b = box.current!.getBoundingClientRect();
    return { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` };
  };
  const play = (back: boolean) => {
    const el = box.current!;
    const order = <T,>(x: T, y: T) => (back ? [y, x] : [x, y]);
    const options = { ...timing, fill: back ? 'forwards' as const : 'none' as const };
    for (const child of el.children) child.animate(order({ opacity: 0 }, { opacity: 1 }), { ...options, duration: back ? 160 : 420 });
    dialog.current!.animate(order({ backgroundColor: 'transparent' }, { backgroundColor: '#151a3da8' }), options);
    return el.animate(order({ ...onTile(), backgroundColor: (colours as Record<string, string>)['--tile'] }, { transform: 'none', backgroundColor: '#fffaf7' }), options);
  };

  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    // The tile has left: only its outline stays. An attribute, so a re-render leaves it alone.
    from.dataset.lifted = '';
    if (!still()) play(false);
    const el = dialog.current!;
    return () => { delete from.dataset.lifted; for (const a of el.getAnimations({ subtree: true })) a.cancel(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (still()) return onClose();
    play(true).onfinish = onClose;
  };

  return (
    <dialog ref={dialog} className="morph" aria-label={label} style={colours}
      onCancel={(e) => { e.preventDefault(); close(); }} onPointerDown={(e) => { outside.current = e.target === e.currentTarget; }}
      onClick={(e) => outside.current && e.target === e.currentTarget && close()}>
      <div ref={box} className="morph-box">
        <header className="morph-head">{head}<button type="button" className="icon-btn" aria-label="Close" onClick={close}><Icon name="x" size={20} /></button></header>
        <div className="morph-body">{children}</div>
      </div>
    </dialog>
  );
}
