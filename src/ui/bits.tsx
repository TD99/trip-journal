import { buzz } from './haptics.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { Choice, IdeaContent } from '../domain/types.ts';
import { priceLabel, safeUrl } from '../domain/ideas.ts';
import { hash } from '../domain/deck.ts';

const PATHS = {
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
  back: 'M20 12H5M11 6l-6 6 6 6',
  out: 'M9 15 19 5M11 5h8v8M17 14v6H4V7h6',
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
export function Popover({ button, label, className = '', children }: { button: ReactNode; label?: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    addEventListener('pointerdown', press);
    addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', press); removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className={`pop ${className}`} ref={ref}>
      <button type="button" className="pop-button" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{button}</button>
      {open && <div className="pop-panel" onClick={(e) => (e.target as HTMLElement).closest('a, button') && setOpen(false)}>{children}</div>}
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
export function Seats({ ids, names, state, label }: {
  ids: string[]; names: Record<string, string>; state: (id: string) => string | null; label: Record<string, string>;
}) {
  return (
    <ul className="seats">
      {ids.map((id) => {
        const s = state(id);
        const text = `${names[id]}: ${label[s ?? ''] ?? 'no answer yet'}`;
        return <li key={id} className={`seat ${s ?? ''}`} title={text}><span aria-hidden="true">{initials(id, names)}</span><span className="sr">{text}</span></li>;
      })}
    </ul>
  );
}

export const CHOICE_LABEL: Record<Choice, string> = { yes: 'Yes', must: 'Must-do', no: 'No', skip: 'Skip' };
export const STAMP_TEXT: Record<string, string> = { yes: 'Yes!', must: 'Must do', no: 'Not for me', skip: 'Skipped' };

/** A real photo where one is licensed; otherwise a plainly drawn placeholder that claims to be nothing else. */
export function Art({ idea, children, className = '', credit = true }: {
  idea: Pick<IdeaContent, 'image' | 'title' | 'category'>; children?: ReactNode; className?: string; credit?: boolean;
}) {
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
      {src && <img src={src} alt={idea.image!.illustrative ? 'Illustrative image' : idea.title} loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}
      {credit && text && (page
        ? <a className="credit" href={page} target="_blank" rel="noreferrer">{text}</a>
        : <span className="credit">{text}</span>)}
      {children}
    </div>
  );
}

/** Practical facts as labelled blocks. Only what is known appears. */
export function FactBlocks({ idea }: { idea: IdeaContent }) {
  const f = idea.facts;
  const blocks = ([
    ['price', idea.verification === 'estimate' ? 'Price, about' : 'Price', priceLabel(f)],
    ['clock', 'Time', f.durationHours ? `About ${f.durationHours} h` : null],
    ['ticket', 'Booking', f.booking === 'required' ? 'Book ahead' : f.booking === 'recommended' ? 'Advised' : null],
    ['sun', 'Setting', f.setting ? { indoor: 'Indoors', outdoor: 'Outdoors', mixed: 'In and out' }[f.setting] : null],
    ['calendar', 'Season', f.season],
    ['check', 'Access', f.accessibility],
    ['people', 'Group', f.groupSize],
  ] as [IconName, string, string | null | undefined][]).filter((b) => b[2]);
  if (!blocks.length) return null;
  return (
    <dl className="facts">
      {blocks.map(([icon, label, value]) => <div key={label}><Icon name={icon} size={18} /><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

export function SourceLinks({ idea }: { idea: IdeaContent }) {
  const links = idea.sources.map(safeUrl).filter((u): u is string => !!u);
  if (!links.length) return <p className="small soft">No source link yet.</p>;
  return (
    <div className="sources">
      {links.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer noopener"><Icon name="out" size={18} /><span>{host(u)}</span></a>)}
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
export function AnswerBar({ value, onPick }: { value?: Choice; onPick: (c: Choice) => void }) {
  const key = (c: Choice, icon: IconName, label: string, size: number) => (
    <button type="button" className={c} aria-pressed={value === c} onClick={() => onPick(c)}>
      <span className="disc"><Icon name={icon} size={size} /></span>{label}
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
export function Modal({ label, onClose, footer, focus, children }: { label: string; onClose: () => void; footer?: ReactNode; focus?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    // Opening a dialog focuses its first control; ask for another one here.
    if (focus) ref.current?.querySelector<HTMLElement>(focus)?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone the sheet can be pulled down by its handle to put it away.
  const pull = useRef<number | null>(null);
  const move = (y: number) => { const box = ref.current?.firstElementChild as HTMLElement | null; if (box) box.style.translate = y ? `0 ${y}px` : ''; };
  const letGo = (y: number) => {
    const from = pull.current;
    pull.current = null;
    if (from === null) return;
    if (y - from > 110) { buzz('tap'); onClose(); } else move(0);
  };
  return (
    <dialog ref={ref} className="modal" aria-label={label}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box">
        <div className="modal-grab" aria-hidden="true"
          onPointerDown={(e) => { pull.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (pull.current !== null) move(Math.max(0, e.clientY - pull.current)); }}
          onPointerUp={(e) => letGo(e.clientY)}
          onPointerCancel={() => { pull.current = null; move(0); }}><i /></div>
        <button type="button" className="icon-btn modal-close" aria-label="Close" onClick={onClose}><Icon name="x" size={20} /></button>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </dialog>
  );
}
