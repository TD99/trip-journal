import { buzz } from './haptics.ts';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { castVote, clearVote } from '../data/actions.ts';
import { deckOrder, openCards } from '../domain/deck.ts';
import { categoryLabel, CATEGORIES, type Choice, type Idea } from '../domain/types.ts';
import { normalise } from '../domain/ideas.ts';
import { AnswerBar, Art, CHOICE_LABEL, FactBlocks, Icon, SourceLinks, STAMP_TEXT } from './bits.tsx';
import { AwayNotice, useAway } from './Away.tsx';
import { NoteEditor, NoteList } from './Notes.tsx';

export function Discover() {
  const { trip } = useTrip();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'list' ? 'list' : 'swipe';
  const away = useAway();
  const [filter, setFilter] = useState<Filter>({ categories: [], regions: [] });
  return (
    <div className="stack tight">
      <div className="page-head">
        <h1>Discover</h1>
        <div className="row" style={{ flexWrap: 'nowrap', gap: '0.5rem' }}>
          <div className="segment compact" role="group" aria-label="Discover view">
            <button aria-pressed={view === 'swipe'} onClick={() => setParams({}, { replace: true })}>Swipe</button>
            <button aria-pressed={view === 'list'} onClick={() => setParams({ view: 'list' }, { replace: true })}>List</button>
          </div>
          <Link className="icon-btn" aria-label="Add idea" title="Add idea" to={`/t/${trip.id}/idea/new`}><Icon name="plus" /></Link>
        </div>
      </div>
      <Filters filter={filter} onChange={setFilter} />
      {view === 'list' ? <List filter={filter} /> : away ? <AwayNotice /> : <Deck filter={filter} onReset={() => setFilter({ categories: [], regions: [] })} />}
    </div>
  );
}

type Filter = { categories: string[]; regions: string[] };
const passes = (i: Idea, f: Filter) => (!f.categories.length || f.categories.includes(i.category)) && (!f.regions.length || f.regions.includes(i.region));

/** Any number of areas and kinds. Hidden until you open it, which this device remembers. */
function Filters({ filter, onChange }: { filter: Filter; onChange: (f: Filter) => void }) {
  const { cards } = useTrip();
  const [hidden, setHidden] = useState(() => localStorage.getItem('filters') !== 'shown');
  const all = Object.values(cards);
  const regions = [...new Set(all.map((i) => i.region).filter(Boolean))].sort();
  const count = filter.categories.length + filter.regions.length;
  const chip = (key: keyof Filter, value: string, label: string) => {
    const on = filter[key].includes(value);
    return <button key={value} className="chip" aria-pressed={on} onClick={() => onChange({ ...filter, [key]: on ? filter[key].filter((v) => v !== value) : [...filter[key], value] })}>{label}</button>;
  };
  const toggle = () => { localStorage.setItem('filters', hidden ? 'shown' : 'hidden'); setHidden(!hidden); };
  if (!all.length) return null;
  return (
    <div className="filters">
      <div className="row between">
        <button className="link small" aria-expanded={!hidden} onClick={toggle}>{hidden ? 'Show filters' : 'Hide filters'}{count > 0 && ` (${count} on)`}</button>
        {count > 0 && <button className="link small" onClick={() => onChange({ categories: [], regions: [] })}>Clear</button>}
      </div>
      {!hidden && <>
        <div className="chips" role="group" aria-label="Area">{regions.map((r) => chip('regions', r, r))}</div>
        <div className="chips kinds" role="group" aria-label="Kind">{CATEGORIES.filter((c) => all.some((i) => i.category === c.id)).map((c) => chip('categories', c.id, c.label))}</div>
      </>}
    </div>
  );
}

/** Where a card goes when answered; undo brings it back along the same path. */
const AWAY: Record<Choice, string> = {
  yes: 'translate(130%, -4%) rotate(18deg)', no: 'translate(-130%, -4%) rotate(-18deg)',
  must: 'translate(0, -115%) scale(0.9)', skip: 'translate(0, 45%) scale(0.75)',
};

function Deck({ filter, onReset }: { filter: Filter; onReset: () => void }) {
  const { trip, me, cards, ballots, notes } = useTrip();
  const ballot = ballots[me.id];
  const seed = `${trip.id}:${me.id}`;
  const [noting, setNoting] = useState(false);
  const [drag, setDrag] = useState({ x: 0, y: 0, on: false });
  const [leaving, setLeaving] = useState<{ id: string; choice: Choice } | null>(null);
  const [returning, setReturning] = useState<{ id: string; choice: Choice } | null>(null);
  const [history, setHistory] = useState<{ id: string; choice: Choice; previous?: Choice }[]>([]);
  /** Set while going through skipped cards again; holds the ones already looked at. */
  const [revisit, setRevisit] = useState<Set<string> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const delta = useRef({ x: 0, y: 0 });

  // A card brought back by Undo does not outlive a change of filter.
  useEffect(() => setReturning(null), [filter]);

  const open = openCards(cards, seed, ballot);
  const skipped = deckOrder(cards, seed).filter((id) => ballot?.[id]?.c === 'skip' && ballot[id].v >= cards[id].version);
  const matches = (id: string) => passes(cards[id], filter);
  const filtered = filter.categories.length + filter.regions.length > 0;
  const queue = (revisit ? skipped.filter((id) => !revisit.has(id)) : open).filter((id) => matches(id) && id !== leaving?.id);
  const back = returning && cards[returning.id] ? returning.id : undefined;
  const id = leaving?.id ?? back ?? queue[0];
  const nextId = queue.find((x) => x !== id);
  const item = id ? cards[id] : undefined;
  const total = Object.keys(cards).length;
  const inFilter = Object.keys(cards).filter(matches);
  const answered = inFilter.length - open.filter(matches).length;

  const vote = (choice: Choice) => {
    if (!item || leaving) return;
    setLeaving({ id: item.id, choice });
    setReturning(null);
    setNoting(false);
    setDrag({ x: 0, y: 0, on: false });
    setHistory((h) => [...h, { id: item.id, choice, previous: ballot?.[item.id]?.c }]);
    if (revisit) setRevisit(new Set(revisit).add(item.id));
    castVote(trip.id, item, me.id, choice);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => setLeaving(null), still ? 0 : 300);
  };
  const undo = () => {
    const last = history.at(-1);
    if (!last || leaving || !cards[last.id]) return;
    setHistory((h) => h.slice(0, -1));
    setReturning(last);
    setNoting(false);
    if (revisit) { const seen = new Set(revisit); seen.delete(last.id); setRevisit(seen); }
    if (last.previous) castVote(trip.id, cards[last.id], me.id, last.previous);
    else clearVote(trip.id, me.id, last.id);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, .pop') || document.querySelector('dialog[open]')) return;
      const map: Record<string, () => void> = {
        ArrowRight: () => vote('yes'), ArrowLeft: () => vote('no'), ArrowUp: () => vote('must'), ArrowDown: () => vote('skip'),
        m: () => vote('must'), s: () => vote('skip'), n: () => setNoting(true), z: undo,
      };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const up = drag.y < -60 && Math.abs(drag.x) < Math.abs(drag.y);
  const hint: Choice | null = up ? 'must' : drag.x > 30 ? 'yes' : drag.x < -30 ? 'no' : null;
  // A tick when the card is far enough to mean something, then the vote itself.
  useEffect(() => { if (drag.on && hint) buzz('tick'); }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps
  const release = () => {
    if (!start.current) return;
    start.current = null;
    const { x, y } = delta.current;
    delta.current = { x: 0, y: 0 };
    setDrag({ x: 0, y: 0, on: false });
    const swiped = y < -100 && Math.abs(x) < Math.abs(y) ? 'must' : x > 100 ? 'yes' : x < -100 ? 'no' : null;
    if (swiped) { buzz(swiped); vote(swiped); }
  };
  const cancel = () => { start.current = null; delta.current = { x: 0, y: 0 }; setDrag({ x: 0, y: 0, on: false }); };
  const ideaNotes = notes.filter((n) => n.target === `idea:${id}`);

  if (!total) return <div className="panel empty"><h2>No ideas yet</h2><p>Add the first one and the group can start swiping.</p><Link className="btn solid" to={`/t/${trip.id}/idea/new`}>Add idea</Link></div>;

  return (
    <>
      <div className="deck-head">
        <div style={{ flex: 1 }}>
          <p className="small">{revisit ? <><strong>{queue.length}</strong> skipped to look at again</> : <><strong>{answered} of {inFilter.length}</strong> answered</>}</p>
          <div className="meter" aria-hidden="true"><i style={{ width: `${(100 * answered) / (inFilter.length || 1)}%` }} /></div>
        </div>
      </div>

      {!item ? (
        <div className="panel empty">
          <span className="stamp yes">{open.length ? 'Clear' : 'All done'}</span>
          {open.length && filtered ? <>
            <h2>Nothing left in this filter</h2><p>{open.length} ideas are waiting elsewhere.</p>
            <button className="btn solid" onClick={() => onReset()}>Show all cards</button>
          </> : <>
            <h2>You’ve seen every idea</h2><p>Know something the list is missing? New ideas land in everyone’s deck.</p>
            <Link className="btn solid" to={`/t/${trip.id}/idea/new`}>Add an idea</Link>
            {skipped.length > 0 && <button className="btn" onClick={() => { setRevisit(new Set()); setReturning(null); }}>Look at {skipped.length} skipped again</button>}
            <Link className="link" to={`/t/${trip.id}/results`}>See results</Link>
          </>}
        </div>
      ) : (
        <div className="deck">
          {nextId && <Card key={nextId} item={cards[nextId]} className="under" />}
          <Card key={id} item={item} changed={!leaving && !!ballot?.[item.id] && ballot[item.id].v < item.version}
            className={`${drag.on ? '' : 'moving'} ${returning?.id === id ? 'returning' : ''}`}
            style={{
              '--from': returning ? AWAY[returning.choice] : 'none',
              transform: leaving ? AWAY[leaving.choice] : `translate(${drag.x}px, ${Math.min(0, drag.y)}px) rotate(${drag.x / 18}deg)`,
              opacity: leaving ? 0 : 1,
            } as React.CSSProperties}
            stamp={leaving?.choice ?? hint} stampOpacity={leaving ? 1 : Math.min(1, Math.max(Math.abs(drag.x), -drag.y) / 100)}
            handlers={{
              onPointerDown: (e) => {
                if (leaving || e.button !== 0 || (e.target as HTMLElement).closest('a, button')) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = { x: e.clientX, y: e.clientY };
                setDrag({ x: 0, y: 0, on: true });
              },
              onPointerMove: (e) => { if (!start.current) return; delta.current = { x: e.clientX - start.current.x, y: e.clientY - start.current.y }; setDrag({ ...delta.current, on: true }); },
              onPointerUp: release,
              onPointerCancel: cancel,
            }} />
        </div>
      )}

      {item && (
        <AnswerBar onPick={vote} />
      )}
      <div className="minor">
        <button disabled={!history.length} onClick={undo}><Icon name="undo" size={20} />Undo</button>
        {item && <button aria-expanded={noting} onClick={() => setNoting(!noting)}><Icon name="pen" size={20} />Note{ideaNotes.length ? ` (${ideaNotes.length})` : ''}</button>}
        {item && <button onClick={() => vote('skip')}><Icon name="skip" size={20} />Skip</button>}
      </div>
      {noting && item && (
        <section className="panel stack composer" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
          <NoteList notes={ideaNotes.filter((n) => n.memberId !== me.id)} showTarget={false} />
          <NoteEditor key={item.id} target={`idea:${item.id}`} autoFocus onDone={() => setNoting(false)} placeholder={`Say something about ${item.title}`} />
        </section>
      )}
      <p className="sr" role="status">{item ? item.title : ''}{history.length ? `. Last answer: ${CHOICE_LABEL[history.at(-1)!.choice]}` : ''}</p>
    </>
  );
}

function Card({ item, className, style, stamp, stampOpacity, handlers, changed }: {
  item: Idea; className: string; style?: React.CSSProperties; stamp?: Choice | null; stampOpacity?: number; changed?: boolean;
  handlers?: React.HTMLAttributes<HTMLElement>;
}) {
  const { trip } = useTrip();
  const under = className === 'under';
  return (
    <article className={`swipe ${className}`} style={style} aria-hidden={under} inert={under} {...handlers}>
      {stamp && <span className={`stamp ${stamp}`} style={{ opacity: stampOpacity }}>{STAMP_TEXT[stamp]}</span>}
      <Art idea={item}>
        <div className="art-tags">{item.region && <span className="tag">{item.region}</span>}<span className="tag">{categoryLabel(item.category)}</span></div>
      </Art>
      <div className="info">
        {changed && <p className="tag warn">Changed since you answered, have another look</p>}
        <h2>{item.title}</h2>
        <p className="small clamp">{item.summary}</p>
        <FactBlocks idea={item} />
        <div className="card-foot">
          <SourceLinks idea={item} />
          <Link className="link small" to={`/t/${trip.id}/idea/${item.id}`}>Details</Link>
        </div>
      </div>
    </article>
  );
}

function List({ filter }: { filter: Filter }) {
  const { trip, me, cards, ballots } = useTrip();
  const [q, setQ] = useState('');
  const list = Object.values(cards)
    .filter((i) => passes(i, filter) && (!q || normalise(`${i.title} ${i.summary} ${i.region} ${i.tags.join(' ')}`).includes(normalise(q))))
    // Ideas without an area go last.
    .sort((a, b) => Number(!a.region) - Number(!b.region) || a.region.localeCompare(b.region) || a.title.localeCompare(b.title));
  const regions = [...new Set(list.map((i) => i.region))];
  return (
    <>
      <input type="search" aria-label="Search ideas" placeholder="Search by name, place or word" value={q} onChange={(e) => setQ(e.target.value)} />
      {regions.map((region) => (
        <section key={region} className="stack tight">
          <h2>{region || 'Anywhere'}</h2>
          <ul className="tiles">
            {list.filter((i) => i.region === region).map((i) => {
              const mine = ballots[me.id]?.[i.id]?.c;
              return (
                <li key={i.id}>
                  <Link to={`/t/${trip.id}/idea/${i.id}`}>
                    <Art idea={i} credit={false}>{mine && <span className={`badge ${mine}`}>{CHOICE_LABEL[mine]}</span>}</Art>
                    <strong>{i.title}</strong>
                    <span className="small soft">{categoryLabel(i.category)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!list.length && <p className="soft">Nothing matches. Try another word, or add it yourself.</p>}
    </>
  );
}
