import { buzz } from './haptics.ts';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { castVote, clearVote } from '../data/actions.ts';
import { deckOrder, openCards, takenBack, undoable, type Answered } from '../domain/deck.ts';
import { ideasFor } from '../domain/availability.ts';
import { categoryLabel, type Choice, type Idea } from '../domain/types.ts';
import { safeUrl } from '../domain/ideas.ts';
import { AnswerBar, Art, CHOICE_LABEL, FactBlocks, host, Icon, Modal, Popover, Stamp, swipeChoice } from './bits.tsx';
import { NoteEditor, NoteList } from './Notes.tsx';
import { WindowGuard } from './Guard.tsx';
import { useSheet } from './useSheet.ts';
import { type Filter, passes } from './deckFilter.ts';

/** Where a card goes when answered; undo brings it back along the same path. */
const AWAY: Record<Choice, string> = {
  yes: 'translate(130%, -4%) rotate(18deg)',
  no: 'translate(-130%, -4%) rotate(-18deg)',
  must: 'translate(0, -115%) scale(0.9)',
  skip: 'translate(0, 45%) scale(0.75)',
};

/** State that outlives the page, kept for as long as the tab is open. */
function useKept<T>(key: string, empty: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return (JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null) ?? empty;
    } catch {
      return empty;
    }
  });
  const keep = (next: T) => {
    setValue(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Full or blocked: it lasts as long as the page does.
    }
  };
  return [value, keep] as const;
}

export function Deck({ filter, onReset }: { filter: Filter; onReset: () => void }) {
  const { trip, me, cards: every, ballots, notes, availability } = useTrip();
  // Only what is where you will be is put in front of you.
  const cards = ideasFor(every, availability[me.id], trip.route);
  const ballot = ballots[me.id];
  const seed = `${trip.id}:${me.id}`;
  const { sheet, show, hide } = useSheet();
  const noting = sheet === 'note';
  const setNoting = (open: boolean) => (open ? show('note') : hide());
  const [drag, setDrag] = useState({ x: 0, y: 0, on: false });
  const [leaving, setLeaving] = useState<{ id: string; choice: Choice; remote?: boolean } | null>(null);
  /** The card on top at the last look, to notice when it is answered somewhere else. */
  const [seen, setSeen] = useState<string>();
  const [returning, setReturning] = useState<{ id: string; choice: Choice } | null>(null);
  /** The answers at the last look, to notice one being taken back on another device. */
  const [looked, setLooked] = useState(ballot);
  // What can be undone lasts as long as the tab, through other pages and reloads.
  const [history, setHistory] = useKept<Answered[]>(`undo:${seed}`, []);
  /** Set while going through skipped cards again; holds the ones already looked at. */
  const [revisit, setRevisit] = useState<Set<string> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const delta = useRef({ x: 0, y: 0 });

  const navigate = useNavigate();
  const openDetails = () => {
    if (!item) return;
    setReturning(null);
    navigate(`/t/${trip.id}/idea/${item.id}`);
  };

  // A card brought back by Undo does not outlive a change of filter.
  useEffect(() => setReturning(null), [filter]);

  const open = openCards(cards, seed, ballot);
  const past = undoable(history, cards, ballot);
  const skipped = deckOrder(cards, seed).filter((id) => ballot?.[id]?.c === 'skip' && ballot[id].v >= cards[id].version);
  const matches = (id: string) => passes(cards[id], filter);
  const filtered = filter.categories.length + filter.regions.length > 0;
  const queue = (revisit ? skipped.filter((id) => !revisit.has(id)) : open).filter((id) => matches(id) && id !== leaving?.id);
  const back = returning && cards[returning.id] ? returning.id : undefined;
  // A card under the finger stays on top: whatever arrives waits until it is let go.
  const id = leaving?.id ?? (drag.on && seen ? seen : (back ?? queue[0]));
  const nextId = queue.find((x) => x !== id);
  // Answered on another device: send it off the way it would have gone here. Decided while
  // rendering, so the card never leaves the page before it has flown.
  if (seen && !leaving && !revisit && seen !== id && ballot?.[seen] && cards[seen] && !open.includes(seen) && matches(seen)) {
    setLeaving({ id: seen, choice: ballot[seen].c, remote: true });
  } else if (!leaving && seen !== id) setSeen(id);
  // Taken back on another device: it returns the way it left, as after Undo here.
  if (looked !== ballot && !leaving && !drag.on) {
    setLooked(ballot);
    const again = revisit ? undefined : takenBack(queue, cards, looked)[0];
    if (again && again !== returning?.id) setReturning({ id: again, choice: looked![again].c });
    // Answered elsewhere once more: no longer held on top, so that it can leave.
    else if (returning && !looked?.[returning.id] && ballot?.[returning.id]) setReturning(null);
  }
  const item = id ? cards[id] : undefined;
  const total = Object.keys(every).length;
  const inFilter = Object.keys(cards).filter(matches);
  const answered = inFilter.length - open.filter(matches).length;

  const vote = (choice: Choice) => {
    if (!item || leaving) return;
    setLeaving({ id: item.id, choice });
    setSeen(undefined);
    setReturning(null);
    setNoting(false);
    setDrag({ x: 0, y: 0, on: false });
    setHistory([...past, { id: item.id, choice, previous: ballot?.[item.id]?.c, v: item.version }]);
    if (revisit) setRevisit(new Set(revisit).add(item.id));
    castVote(trip.id, item, me.id, choice);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => setLeaving(null), still ? 0 : 300);
  };
  useEffect(() => {
    if (!leaving?.remote) return;
    buzz('tick');
    const t = setTimeout(() => {
      setSeen(undefined);
      setLeaving(null);
    }, 320);
    return () => clearTimeout(t);
  }, [leaving]);
  const undo = () => {
    const last = past.at(-1);
    if (!last || leaving) return;
    setHistory(past.slice(0, -1));
    setReturning(last);
    setNoting(false);
    if (revisit) {
      const seen = new Set(revisit);
      seen.delete(last.id);
      setRevisit(seen);
    }
    if (last.previous) castVote(trip.id, cards[last.id], me.id, last.previous);
    else clearVote(trip.id, me.id, cards[last.id]);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, .pop') || document.querySelector('dialog[open]')) return;
      const map: Record<string, () => void> = {
        ArrowRight: () => vote('yes'),
        ArrowLeft: () => vote('no'),
        ArrowUp: () => vote('must'),
        ArrowDown: () => vote('skip'),
        m: () => vote('must'),
        s: () => vote('skip'),
        n: () => setNoting(true),
        z: undo,
      };
      if (map[e.key]) {
        e.preventDefault();
        map[e.key]();
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const hint = swipeChoice(drag.x, drag.y, 20);
  // A tick when the card is far enough to mean something, then the vote itself.
  useEffect(() => {
    if (drag.on && hint) buzz('tick');
  }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  const release = () => {
    if (!start.current) return;
    start.current = null;
    const { x, y } = delta.current;
    delta.current = { x: 0, y: 0 };
    setDrag({ x: 0, y: 0, on: false });
    const swiped = swipeChoice(x, y, 100);
    if (swiped) {
      buzz(swiped);
      vote(swiped);
    }
    // Barely moved: that was a tap, which opens the idea.
    else if (Math.abs(x) < 8 && Math.abs(y) < 8) openDetails();
  };
  const cancel = () => {
    start.current = null;
    delta.current = { x: 0, y: 0 };
    setDrag({ x: 0, y: 0, on: false });
  };
  const ideaNotes = notes.filter((n) => n.target === `idea:${id}`);

  if (!total)
    return (
      <div className="panel empty">
        <h2>No ideas yet</h2>
        <p>Add the first one and the group can start swiping.</p>
        <Link className="btn solid" to={`/t/${trip.id}/idea/new`}>
          Add idea
        </Link>
      </div>
    );

  return (
    <>
      <div className="deck-head">
        {revisit ? (
          <p>
            <strong key={queue.length}>{queue.length}</strong> skipped to look at again
          </p>
        ) : (
          <p>
            <strong key={answered}>{answered}</strong> of {inFilter.length} answered<span>{inFilter.length - answered} to go</span>
          </p>
        )}
        <div className="track" aria-hidden="true">
          <i className={answered ? '' : 'none'} style={{ width: `${(100 * answered) / (inFilter.length || 1)}%` }} />
        </div>
      </div>

      {!item ? (
        <div className="panel empty">
          <Stamp choice="yes" text={open.length ? 'Clear' : 'All done'} />
          {open.length && filtered ? (
            <>
              <h2>Nothing left in this filter</h2>
              <p>{open.length} ideas are waiting elsewhere.</p>
              <button className="btn solid" onClick={() => onReset()}>
                Show all cards
              </button>
            </>
          ) : (
            <>
              <h2>You’ve seen every idea</h2>
              <p>Know something the list is missing? New ideas land in everyone’s deck.</p>
              <Link className="btn solid" to={`/t/${trip.id}/idea/new`}>
                Add an idea
              </Link>
              {skipped.length > 0 && (
                <button
                  className="btn"
                  onClick={() => {
                    setRevisit(new Set());
                    setReturning(null);
                  }}
                >
                  Look at {skipped.length} skipped again
                </button>
              )}
              <Link className="link" to={`/t/${trip.id}/results`}>
                See results
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="deck">
          {nextId && <Card key={nextId} item={cards[nextId]} className="under" />}
          <Card
            key={id}
            item={item}
            onDetails={openDetails}
            changed={!leaving && !!ballot?.[item.id] && ballot[item.id].v < item.version}
            className={`${drag.on ? 'held' : 'moving'} ${leaving ? 'leaving' : ''} ${returning?.id === id ? 'returning' : ''}`}
            style={
              {
                '--from': returning ? AWAY[returning.choice] : 'none',
                transform: leaving ? AWAY[leaving.choice] : `translate(${drag.x}px, ${Math.min(0, drag.y)}px) rotate(${drag.x / 18}deg)`,
                opacity: leaving ? 0 : 1,
              } as React.CSSProperties
            }
            stamp={leaving?.choice ?? hint}
            stampOpacity={leaving ? 1 : Math.min(1, Math.max(Math.abs(drag.x), -drag.y) / 100)}
            handlers={{
              onPointerDown: (e) => {
                if (leaving || e.button !== 0 || (e.target as HTMLElement).closest('a:not(.card-title), button')) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = { x: e.clientX, y: e.clientY };
                setDrag({ x: 0, y: 0, on: true });
              },
              onPointerMove: (e) => {
                if (!start.current) return;
                delta.current = { x: e.clientX - start.current.x, y: e.clientY - start.current.y };
                setDrag({ ...delta.current, on: true });
              },
              onPointerUp: release,
              onPointerCancel: cancel,
            }}
          />
        </div>
      )}

      {item && <AnswerBar onPick={vote} />}
      <div className="minor">
        <button disabled={!past.length} onClick={undo}>
          <Icon name="undo" size={20} />
          Undo
        </button>
        {item && (
          <button aria-expanded={noting} onClick={() => setNoting(!noting)}>
            <Icon name="pen" size={20} />
            Note{ideaNotes.length ? ` (${ideaNotes.length})` : ''}
          </button>
        )}
        {item && (
          <button onClick={() => vote('skip')}>
            <Icon name="skip" size={20} />
            Skip
          </button>
        )}
      </div>
      {noting && item && (
        <WindowGuard part="a note in the deck" onClose={() => setNoting(false)}>
          <Modal
            label={`Note on ${item.title}`}
            focus="textarea"
            onClose={() => setNoting(false)}
            footer={
              <button type="button" className="btn solid block" onClick={() => setNoting(false)}>
                Done
              </button>
            }
          >
            <div className="note-head">
              <Art idea={item} credit={false} />
              <div>
                <h2>{item.title}</h2>
                <p className="small soft">Your note is visible to everyone on the trip.</p>
              </div>
            </div>
            <NoteList notes={ideaNotes.filter((n) => n.memberId !== me.id)} showTarget={false} />
            <NoteEditor key={item.id} target={`idea:${item.id}`} autoFocus placeholder="Why, why not, or what to watch out for" />
          </Modal>
        </WindowGuard>
      )}
      <p className="sr" role="status">
        {item ? item.title : ''}
        {past.length ? `. Last answer: ${CHOICE_LABEL[past.at(-1)!.choice]}` : ''}
      </p>
    </>
  );
}

/** How far a card has to be pulled to turn to the next one. */
const TURN = 60;

/** The deck with nothing to answer: every card in its order, to page through and open. */
export function Browse({ filter }: { filter: Filter }) {
  const { trip, me, cards: every, availability } = useTrip();
  const cards = ideasFor(every, availability[me.id], trip.route);
  const seed = `${trip.id}:${me.id}`;
  const order = deckOrder(cards, seed).filter((id) => passes(cards[id], filter));
  // The place is kept, so that coming back from a card's details finds it again.
  const [kept, setAt] = useKept(`browse:${seed}`, 0);
  const at = Math.max(0, Math.min(kept, order.length - 1));
  const id = order[at];
  const go = (step: number) => setAt(Math.max(0, Math.min(at + step, order.length - 1)));
  const navigate = useNavigate();
  const open = () => navigate(`/t/${trip.id}/idea/${id}`);
  const from = useRef<{ x: number; y: number } | null>(null);
  const [pull, setPull] = useState(0);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, .pop') || document.querySelector('dialog[open]')) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      go(e.key === 'ArrowLeft' ? -1 : 1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!id)
    return (
      <div className="panel empty">
        <h2>No cards to look through</h2>
        <p>Nothing matches the filter.</p>
      </div>
    );
  const end = (e: React.PointerEvent) => {
    const start = from.current;
    from.current = null;
    setPull(0);
    if (!start) return;
    const x = e.clientX - start.x;
    if (Math.abs(x) >= TURN) go(x < 0 ? 1 : -1);
    // Barely moved: that was a tap, which opens the idea.
    else if (Math.abs(x) < 8 && Math.abs(e.clientY - start.y) < 8) open();
  };
  return (
    <>
      <div className="deck">
        {order[at + 1] && <Card key={order[at + 1]} item={cards[order[at + 1]]} className="under" />}
        <Card
          key={id}
          item={cards[id]}
          onDetails={open}
          className={from.current ? 'held' : 'moving'}
          style={{ transform: `translateX(${pull}px)` }}
          handlers={{
            onPointerDown: (e) => {
              if (e.button !== 0 || (e.target as HTMLElement).closest('a:not(.card-title), button')) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              from.current = { x: e.clientX, y: e.clientY };
            },
            onPointerMove: (e) => from.current && setPull(e.clientX - from.current.x),
            onPointerUp: end,
            onPointerCancel: () => {
              from.current = null;
              setPull(0);
            },
          }}
        />
      </div>
      <div className="browse">
        <button type="button" className="icon-btn" aria-label="Previous card" disabled={at === 0} onClick={() => go(-1)}>
          <Icon name="back" size={20} />
        </button>
        <p role="status">
          {at + 1} of {order.length}
        </p>
        <button type="button" className="icon-btn" aria-label="Next card" disabled={at === order.length - 1} onClick={() => go(1)}>
          <Icon name="right" size={20} />
        </button>
      </div>
    </>
  );
}

/** The card's labels on one line. Any that do not fit wait behind a count; the source link always shows. */
function CardTags({ tags, children }: { tags: string[]; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const sizes = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(tags.length);
  const key = tags.join('|');
  useLayoutEffect(() => {
    const measure = () => {
      if (!row.current || !sizes.current) return;
      const source = row.current.querySelector<HTMLElement>('.source');
      const widths = [...sizes.current.children].map((el) => (el as HTMLElement).offsetWidth + 5);
      let room = row.current.clientWidth - (source ? source.offsetWidth + 5 : 0);
      if (widths.reduce((a, b) => a + b, 0) <= room) return setFits(widths.length);
      room -= 40; // the count itself
      let n = 0;
      while (n < widths.length && (room -= widths[n]) >= 0) n++;
      setFits(n);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    return () => watch.disconnect();
  }, [key]);
  const rest = tags.slice(fits);
  return (
    <div className="art-tags" ref={row}>
      {tags.slice(0, fits).map((t) => (
        <span key={t} className="tag">
          {t}
        </span>
      ))}
      {rest.length > 0 && (
        <Popover className="more-tags" label={`${rest.length} more: ${rest.join(', ')}`} button={<span className="tag">+{rest.length}</span>}>
          {rest.map((t) => (
            <p key={t} className="pop-note">
              {t}
            </p>
          ))}
        </Popover>
      )}
      {children}
      <div className="sizes" ref={sizes} aria-hidden="true">
        {tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

function Card({
  item,
  className,
  style,
  stamp,
  stampOpacity,
  handlers,
  changed,
  onDetails,
}: {
  item: Idea;
  className: string;
  style?: React.CSSProperties;
  stamp?: Choice | null;
  stampOpacity?: number;
  changed?: boolean;
  handlers?: React.HTMLAttributes<HTMLElement>;
  onDetails?: () => void;
}) {
  const { trip } = useTrip();
  const under = className === 'under';
  const source = item.sources.map(safeUrl).find(Boolean);
  return (
    <article className={`swipe ${className}`} style={style} aria-hidden={under} inert={under} {...handlers}>
      {stamp && <Stamp choice={stamp} strength={stampOpacity} />}
      <Art idea={item}>
        <CardTags tags={[item.region, categoryLabel(item.category)].filter(Boolean)}>
          {source && (
            <a className="tag source" href={source} target="_blank" rel="noreferrer noopener">
              <Icon name="out" size={13} />
              <span>{host(source)}</span>
            </a>
          )}
        </CardTags>
      </Art>
      <div className="info">
        {changed && <p className="tag warn">Changed since you answered, have another look</p>}
        <h2>
          <Link
            className="card-title"
            draggable={false}
            to={`/t/${trip.id}/idea/${item.id}`}
            onClick={(e) => {
              e.preventDefault();
              onDetails?.();
            }}
          >
            {item.title}
          </Link>
        </h2>
        <p className="small clamp">{item.summary}</p>
        <FactBlocks idea={item} max={4} />
      </div>
    </article>
  );
}
