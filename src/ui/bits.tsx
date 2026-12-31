import { useEffect, useRef, useState, type ReactNode, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useExit } from './exit.ts';
import { phone, pullToDismiss, touch } from './native.ts';
import { useLocation } from 'react-router-dom';
import { FACT_CHOICES, type Choice, type IdeaContent } from '../domain/types.ts';
import { priceLabel, safeUrl } from '../domain/ideas.ts';
import { hash } from '../domain/deck.ts';

const PATHS = {
  history: 'M3.5 12a8.500 8.500 0 1 0 2.500-6L3.5 8.500M3.5 4v4.500H8M12 8v4.500l3 2',
  pin: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  filter: 'M4 5h16l-6 7.500V19l-4-2v-4.500z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  food: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1.500-3 4-3 7h3v11',
  bag: 'M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2',
  leaf: 'M5 19c0-9 6-14 15-14 0 9-5 15-14 15zM5 19c2-5 5-8 9-9',
  temple: 'M3 7c3 0 6-1.500 9-4 3 2.500 6 4 9 4M5 11h14M7 11v10M17 11v10M10 21v-5h4v5',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  cards: 'M7 7h11v14H7zM4 17V3h11',
  results: 'M5 21V11M12 21V4M19 21v-7',
  check: 'M4 12.5 9.5 18 20 6',
  x: 'M6 6l12 12M18 6 6 18',
  star: 'm12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z',
  skip: 'm6 6 8 6-8 6zM18 6v12',
  pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z',
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  plus: 'M12 5v14M5 12h14',
  gear: 'M4 7h10M18 7h2M14 4.5v5M4 17h2M10 17h10M10 14.5v5',
  down: 'm6 9 6 6 6-6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  right: 'm9 6 6 6-6 6',
  shield: 'M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6z',
  folder: 'M3 6h6l2 2.5h10V19H3z',
  back: 'M20 12H5M11 6l-6 6 6 6',
  out: 'M9 15 19 5M11 5h8v8M17 14v6H4V7h6',
  install: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
  share: 'M12 15V4M8 7.500 12 3.500l4 4M7 11H5v9h14v-9h-2',
  update: 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7',
  offline: 'M3 3l18 18M8.5 6.5A6 6 0 0 1 17.700 10.500 4 4 0 0 1 20.500 16.500M15 18H7a4.500 4.500 0 0 1-1-8.900',
  alert: 'M12 4 2.500 20h19zM12 10v4M12 17h.01',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.400-1 .900-1 1.700M12 17h.01',
  clock: 'M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  price: 'M3 12V4h8l10 10-7 7zM7.5 8h.01',
  ticket: 'M3 8V6h18v2a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM15 6v12',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.500 17.500 5 19',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20c0-3.500 2.700-6 6-6s6 2.500 6 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 3 3 5.500',
  land: 'M3 21h18M5 4l2 7 12 3.500a1.800 1.800 0 0 0 1-3.500l-5-1.500-4-6-2 0 1.500 5-3-1-1.500-3.500z',
  leave: 'M3 21h18M3 11l3 4 13-4.500a1.800 1.800 0 0 0-1.500-3.300L13 8.500 7.500 4 5.500 5l3.500 5-3 1-1-1z',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

/** A small panel anchored to its button. Closes on outside press, Escape, navigation or a choice inside. */
function PopPanel({ fit, close, children }: { fit: (el: HTMLDivElement | null) => void; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useExit(ref);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (!el.closest('dialog')) return fit(el);
    const button = el.parentElement!.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = el;
    const below = button.bottom + 6 + h <= innerHeight - 8;
    Object.assign(el.style, {
      position: 'fixed',
      right: 'auto',
      bottom: 'auto',
      left: `${Math.max(8, Math.min(button.left, document.documentElement.clientWidth - 8 - w))}px`,
      top: `${below ? button.bottom + 6 : Math.max(8, button.top - 6 - h)}px`,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      className="pop-panel"
      ref={ref}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a, button')) close();
      }}
    >
      {children}
    </div>
  );
}

/** On a phone a menu is a sheet like any other. */
function MenuSheet({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  // Outside whatever it was opened from, so it takes nothing of that place's style, and its taps stay its own.
  const own = (e: React.SyntheticEvent) => e.stopPropagation();
  return createPortal(
    <div className="menu-host" onClick={own} onPointerDown={own} onPointerUp={own} onKeyDown={own} {...{ onCancel: own }}>
      <Modal label={label} onClose={close}>
        <div
          className="menu-sheet"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a, button')) close();
          }}
        >
          {children}
        </div>
      </Modal>
    </div>,
    document.body,
  );
}

export function Popover({ button, label, className = '', children }: { button: ReactNode; label?: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const shut = useRef(() => setOpen(false)).current;
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  // Nudge the panel back inside the screen when its button sits near an edge, and open it upwards where there is no room below.
  const fit = (el: HTMLDivElement | null) => {
    if (!el) return;
    el.style.marginLeft = '';
    const button = el.parentElement!.getBoundingClientRect();
    // `offsetHeight`, since the panel is still growing into its size.
    const needed = el.offsetHeight + 14;
    if (!ref.current!.classList.contains('up') && button.bottom + needed > innerHeight && button.top >= needed) {
      Object.assign(el.style, { top: 'auto', bottom: 'calc(100% + 6px)', transformOrigin: 'bottom left' });
    }
    const { left, right } = el.getBoundingClientRect();
    const shift = Math.min(0, document.documentElement.clientWidth - 8 - right) || Math.max(0, 8 - left);
    if (shift) el.style.marginLeft = `${shift}px`;
  };
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    // A sheet closes itself, the way every sheet does.
    if (!open || phone()) return;
    const press = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        ref.current?.querySelector('button')?.focus();
      }
    };
    addEventListener('pointerdown', press);
    addEventListener('keydown', key);
    return () => {
      removeEventListener('pointerdown', press);
      removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className={`pop ${className}`} ref={ref}>
      <button type="button" className="pop-button" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {button}
      </button>
      {open &&
        (phone() ? (
          <MenuSheet label={label ?? 'Menu'} close={shut}>
            {children}
          </MenuSheet>
        ) : (
          <PopPanel fit={fit} close={shut}>
            {children}
          </PopPanel>
        ))}
    </div>
  );
}

export function Avatar({ name, photo, size = 32 }: { name: string; photo?: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const src = photo && !broken ? safeUrl(photo) : null;
  const hue = hash(name) % 360;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 45% 82%)` }} aria-hidden="true">
      {src ? <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Two letters that stay distinct when names share an initial. */
export function initials(id: string, names: Record<string, string>) {
  const name = (names[id] ?? '?').trim();
  const parts = name.split(/\s+/);
  const first = name.charAt(0).toUpperCase();
  const clash = Object.entries(names).some(([other, n]) => other !== id && n.trim().charAt(0).toUpperCase() === first);
  return clash ? first + (parts[1]?.charAt(0) ?? name.charAt(1)) : first;
}

/** One seat per traveller, always in the same order, so gaps are as visible as votes. */
export function Seats({
  ids,
  names,
  people,
  state,
  label,
  wrap,
}: {
  ids: string[];
  names: Record<string, string>;
  people: Record<string, { photo?: string }>;
  state: (id: string) => string | null;
  label: Record<string, string>;
  /** Makes each seat open something. Leave out inside links. */
  wrap?: (id: string, seat: ReactNode, text: string) => ReactNode;
}) {
  return (
    <ul className="seats">
      {ids.map((id) => {
        const s = state(id);
        const text = `${names[id]}: ${label[s ?? ''] ?? 'no answer yet'}`;
        // Their picture where they have one, ringed in the colour of their answer; otherwise their initials.
        const photo = people[id]?.photo;
        const face = photo ? <Avatar name={names[id]} photo={photo} /> : <span aria-hidden="true">{initials(id, names)}</span>;
        return (
          <li key={id} className={`seat ${s ?? ''}`} title={wrap ? undefined : text}>
            {wrap ? (
              wrap(id, face, text)
            ) : (
              <>
                {face}
                <span className="sr">{text}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export const CHOICE_LABEL: Record<Choice, string> = { yes: 'Yes', must: 'Must-do', no: 'No', skip: 'Skip' };
/** Which answer a dragged card is heading for, once it has moved `far` enough. */
export const swipeChoice = (x: number, y: number, far: number): 'yes' | 'no' | 'must' | null => (y < -far && Math.abs(x) < Math.abs(y) ? 'must' : x > far ? 'yes' : x < -far ? 'no' : null);

const STAMP_ICON = { yes: 'check', must: 'star', no: 'x', skip: 'skip' } as const;

/** The answer button's twin, shown on a card while it is on its way. `strength` runs from 0 to 1. */
export function Stamp({ choice, strength = 1, text }: { choice: Choice; strength?: number; text?: string }) {
  return (
    <span className={`stamp ${choice}`} style={{ opacity: Math.min(1, strength * 1.6), scale: `${0.7 + 0.3 * strength}` }} aria-hidden="true">
      <Icon name={STAMP_ICON[choice]} size={40} />
      {text ?? CHOICE_LABEL[choice]}
    </span>
  );
}

/** A real photo where one is licensed; otherwise a plainly drawn placeholder that claims to be nothing else. */
export function Art({ idea, children, className = '', credit = true }: { idea: Pick<IdeaContent, 'image' | 'title' | 'category'>; children?: ReactNode; className?: string; credit?: boolean }) {
  const h = hash(idea.title);
  const hue = { food: 14, shopping: 320, nature: 160, culture: 245, places: 215, activities: 280, other: 35 }[idea.category];
  const src = safeUrl(idea.image?.url);
  const page = safeUrl(idea.image?.page);
  const text = `${idea.image?.illustrative ? 'Illustrative. ' : ''}${idea.image?.credit || (page ? 'Image source' : '')}`;
  return (
    <div className={`art ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="100" height="100" fill={`hsl(${hue} 55% 84%)`} />
        <circle cx={20 + (h % 60)} cy={26 + ((h >> 4) % 14)} r={11 + ((h >> 8) % 6)} fill="#f2ae30" />
        <path d={`M0 ${70 + (h % 9)}Q25 ${46 + ((h >> 3) % 16)} 50 ${68}T100 ${60 + ((h >> 6) % 14)}V100H0z`} fill={`hsl(${hue} 42% 58%)`} />
        <path d={`M0 84Q30 ${68 + ((h >> 9) % 12)} 62 85T100 82V100H0z`} fill={`hsl(${hue} 45% 34%)`} />
      </svg>
      {src && (
        <img
          src={src}
          alt={idea.image!.illustrative ? 'Illustrative image' : idea.title}
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
      {credit &&
        text &&
        (page ? (
          <a className="credit" href={page} target="_blank" rel="noreferrer">
            {text}
          </a>
        ) : (
          <span className="credit">{text}</span>
        ))}
      {children}
    </div>
  );
}

/** Practical facts as labelled blocks. Only what is known appears. */
export function FactBlocks({ idea, max }: { idea: IdeaContent; max?: number }) {
  const f = idea.facts;
  const pick = (k: keyof typeof FACT_CHOICES) => (f[k] ? (FACT_CHOICES[k] as Record<string, string>)[f[k]] : null);
  const blocks = (
    [
      ['price', `${f.priceBasis && f.priceMax !== 0 ? `Per ${f.priceBasis}` : 'Cost'}${idea.verification === 'estimate' ? ', about' : ''}`, priceLabel({ ...f, priceBasis: undefined })],
      ['clock', 'Time', f.durationHours ? `About ${f.durationHours < 1 ? `${Math.round(f.durationHours * 60)} min` : `${f.durationHours} h`}` : null],
      ['ticket', 'Booking', f.booking === 'required' ? 'Book ahead' : f.booking === 'recommended' ? 'Advised' : null],
      ['sun', 'Best time', pick('bestTime')],
      ['pin', 'Station', f.station],
      ['clock', 'Open', f.openingHours],
      ['ticket', 'Book by', f.bookAhead],
      ['bolt', 'Effort', pick('effort')],
      ['price', 'Paying', pick('payment')],
      ['calendar', 'Season', f.season],
      ['check', 'Access', f.accessibility],
      ['people', 'Group', f.groupSize],
      ['star', 'Good to know', f.tip],
    ] as [IconName, string, string | null | undefined][]
  )
    .filter((b) => b[2])
    .slice(0, max);
  if (!blocks.length) return null;
  return (
    <dl className="facts">
      {blocks.map(([icon, label, value]) => (
        <div key={label}>
          <Icon name={icon} size={18} />
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

export function SourceLinks({ idea }: { idea: IdeaContent }) {
  const links = idea.sources.map(safeUrl).filter((u): u is string => !!u);
  if (!links.length) return <p className="small soft">No source link yet.</p>;
  return (
    <div className="sources">
      {links.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer noopener">
          <Icon name="out" size={18} />
          <span>{host(u)}</span>
        </a>
      ))}
    </div>
  );
}

export function download(name: string, type: string, body: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** The three verdicts as one control: no, must-do, yes. */
export function AnswerBar({ value, onPick, disabled }: { value?: Choice; onPick: (c: Choice) => void; disabled?: boolean }) {
  const key = (c: Choice, icon: IconName, label: string, size: number) => (
    <button type="button" className={c} aria-pressed={value === c} disabled={disabled} onClick={() => onPick(c)}>
      <span className="disc">
        <Icon name={icon} size={size} />
      </span>
      {label}
    </button>
  );
  return (
    <div className="answer" role="group" aria-label="Your answer">
      {key('no', 'x', 'No', 24)}
      {key('must', 'star', 'Must-do', 30)}
      {key('yes', 'check', 'Yes', 24)}
    </div>
  );
}

/** A sheet from the bottom on phones, a centred card on wide screens. */
/** Without `onClose` it cannot be put away: it goes when whoever showed it says so. */
export function Modal({ label, onClose, footer, focus, children }: { label: string; onClose?: () => void; footer?: ReactNode; focus?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useExit(ref);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    // Opening a dialog focuses its first control; ask for another one here.
    if (focus) ref.current?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    // Under a finger no button should open already ringed: the sheet itself takes the focus.
    else if (touch()) ref.current?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone the sheet is pulled down to put it away: by its handle, or anywhere once its content is at the top.
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => (close.current ? pullToDismiss(box.current!, () => close.current?.()) : undefined), []);
  // A drag that starts inside, say selecting text, must not close it when it ends on the backdrop.
  const outside = useRef(false);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={label}
      tabIndex={-1}
      onPointerDown={(e) => {
        outside.current = e.target === e.currentTarget;
      }}
      // Stops Escape and the phone's back gesture as well.
      {...(onClose ? {} : { closedby: 'none' })}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (outside.current && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="modal-box" ref={box} data-title={label}>
        {onClose && (
          <>
            <div className="modal-grab" aria-hidden="true">
              <i />
            </div>
            <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onClose}>
              <Icon name="x" size={20} />
            </button>
          </>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </dialog>
  );
}

/** Grows into place and folds away again, so nothing ever jumps. */
export const Unfold = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <div className={`unfold ${open ? 'open' : ''}`} inert={!open}>
    <div>{children}</div>
  </div>
);

/** A long text cut short, which grows to its full height and back. */
export function Clip({ open, children }: { open: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = inner.current!;
    const measure = () => el.parentElement!.style.setProperty('--full', `${el.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div className={`clip ${open ? 'open' : ''}`}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
