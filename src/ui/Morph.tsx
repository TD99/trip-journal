import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './bits.tsx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = { duration: 380, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)' };

/** A dialog that grows out of the thing you pressed, and folds back into it. */
export function Morph({ from, label, head, onClose, children }: { from: HTMLElement; label: string; head: ReactNode; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const outside = useRef(false);
  const tile = getComputedStyle(from);
  const colours = useRef({ '--tile': tile.backgroundColor, '--on-tile': tile.color } as CSSProperties).current;

  /** The box cut down to the tile and moved onto it: nothing in it is ever stretched. */
  const onTile = () => {
    const a = from.getBoundingClientRect(),
      b = box.current!.getBoundingClientRect();
    const x = a.left + a.width / 2 - b.left - b.width / 2,
      y = a.top + a.height / 2 - b.top - b.height / 2;
    const side = Math.max(0, (b.width - a.width) / 2),
      end = Math.max(0, (b.height - a.height) / 2);
    return { translate: `${x}px ${y}px`, clipPath: `inset(${end}px ${side}px round ${tile.borderRadius})` };
  };
  const play = (back: boolean) => {
    const el = box.current!;
    const order = <T,>(x: T, y: T) => (back ? [y, x] : [x, y]);
    const options = { ...timing, fill: back ? ('forwards' as const) : ('none' as const) };
    // The shape opens first, so no text is ever seen cut in half.
    for (const child of el.children) child.animate(back ? { opacity: [1, 0] } : { opacity: [0, 0, 1], offset: [0, 0.55, 1] }, { ...options, easing: 'linear', duration: back ? 100 : 420 });
    dialog.current!.animate(order({ backgroundColor: 'transparent' }, { backgroundColor: getComputedStyle(dialog.current!).backgroundColor }), options);
    const own = getComputedStyle(el);
    const rest = own.boxShadow === 'none' ? '' : `, ${own.boxShadow}`;
    // The tile's colour goes on as an inner shadow, over whatever the theme paints the box with.
    const wash = (colour: string) => `inset 0 0 0 100vmax ${colour}${rest}`;
    return el.animate(
      order(
        { ...onTile(), boxShadow: wash((colours as Record<string, string>)['--tile']) },
        { translate: '0px 0px', clipPath: `inset(0px 0px round ${own.borderRadius})`, boxShadow: wash('transparent') },
      ),
      options,
    );
  };

  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    // The tile has left: only its outline stays. An attribute, so a re-render leaves it alone.
    from.dataset.lifted = '';
    if (!still()) play(false);
    const el = dialog.current!;
    return () => {
      delete from.dataset.lifted;
      for (const a of el.getAnimations({ subtree: true })) a.cancel();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (still()) return onClose();
    play(true).onfinish = onClose;
  };

  return (
    <dialog
      ref={dialog}
      className="morph"
      aria-label={label}
      style={colours}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => {
        outside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => outside.current && e.target === e.currentTarget && close()}
    >
      <div ref={box} className="morph-box">
        <header className="morph-head">
          {head}
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
            <Icon name="x" size={20} />
          </button>
        </header>
        <div className="morph-body">{children}</div>
      </div>
    </dialog>
  );
}
