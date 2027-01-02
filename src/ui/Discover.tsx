import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Fab } from './Fab.tsx';
import { useTrip } from '../data/trip.tsx';
import { ideasFor, isThere } from '../domain/availability.ts';
import { categoryLabel, CATEGORIES } from '../domain/types.ts';
import { normalise } from '../domain/ideas.ts';
import { Art, CHOICE_LABEL } from './bits.tsx';
import { CATEGORY_ICON } from './categories.ts';
import { FilterBar, Tiles, toggled } from './Filters.tsx';
import { PartGuard } from './Guard.tsx';
import { useSwipeTabs } from './native.ts';
import { AwayNotice, useAway } from './Away.tsx';
import { useSettings } from '../data/settings.ts';
import { type Filter, passes } from './deckFilter.ts';
import { Browse, Deck } from './Deck.tsx';

export function Discover() {
  const { trip, canEdit } = useTrip();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') ?? localStorage.getItem('discover')) === 'list' ? 'list' : 'swipe';
  useEffect(() => {
    localStorage.setItem('discover', view);
    // An idea open on top has its own address; leave that one alone.
    if (location.pathname.endsWith('/discover') && params.get('view') !== view)
      setParams(
        (p) => {
          p.set('view', view);
          return p;
        },
        { replace: true },
      );
  }, [view, params, setParams]);
  const away = useAway();
  // During maintenance nothing can be answered, but the cards can still be read.
  const paused = useSettings().app.maintenance;
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>({ categories: [], regions: [] });
  const swipe = useSwipeTabs(['swipe', 'list'], view, (id) => setParams({ view: id }));
  return (
    <div ref={swipe} className={`stack tight discover ${view === 'swipe' && (paused || !away) ? 'fill' : ''}`}>
      <Filters
        filter={filter}
        onChange={setFilter}
        swiping={view === 'swipe'}
        tabs={
          <div className="segment" role="group" aria-label="Discover view">
            <button
              aria-pressed={view === 'swipe'}
              onClick={() => {
                if (view !== 'swipe') setParams({ view: 'swipe' });
              }}
            >
              Swipe
            </button>
            <button
              aria-pressed={view === 'list'}
              onClick={() => {
                if (view !== 'list') setParams({ view: 'list' });
              }}
            >
              List
            </button>
          </div>
        }
        tools={canEdit && view === 'list' && <Fab label="Add idea" onClick={() => navigate(`/t/${trip.id}/idea/new`)} />}
      />
      <div className="swap" key={view}>
        <PartGuard part={view === 'list' ? 'the list' : 'the cards'}>
          {view === 'list' ? (
            <List filter={filter} />
          ) : paused ? (
            <Browse filter={filter} />
          ) : away ? (
            <AwayNotice />
          ) : (
            <Deck filter={filter} onReset={() => setFilter({ categories: [], regions: [] })} />
          )}
        </PartGuard>
      </div>
    </div>
  );
}

/** Any number of areas and kinds. */
function Filters({ filter, onChange, tools, tabs, swiping }: { filter: Filter; onChange: (f: Filter) => void; tools: ReactNode; tabs: ReactNode; swiping: boolean }) {
  const { trip, me, cards, availability } = useTrip();
  // The cards leave out where you will not be, so their counts do too. The list shows everything.
  const all = Object.values(swiping ? ideasFor(cards, availability[me.id], trip.route) : cards);
  const regions = [...new Set(all.map((i) => i.region).filter(Boolean))].sort();
  const active = [
    ...filter.regions.map((r) => ({ key: r, label: r, remove: () => onChange({ ...filter, regions: toggled(filter.regions, r) }) })),
    ...filter.categories.map((c) => ({ key: c, label: categoryLabel(c), remove: () => onChange({ ...filter, categories: toggled(filter.categories, c) }) })),
  ];
  return (
    <FilterBar title="Discover" tools={tools} tabs={tabs} active={active} onClear={() => onChange({ categories: [], regions: [] })} results={all.filter((i) => passes(i, filter)).length}>
      <Tiles
        label="Where"
        selected={filter.regions}
        onToggle={(r) => onChange({ ...filter, regions: toggled(filter.regions, r) })}
        options={regions.map((r) => ({ id: r, label: r, count: all.filter((i) => i.region === r).length }))}
      />
      <Tiles
        label="What"
        selected={filter.categories}
        onToggle={(c) => onChange({ ...filter, categories: toggled(filter.categories, c) })}
        options={CATEGORIES.filter((c) => all.some((i) => i.category === c.id)).map((c) => ({
          id: c.id,
          label: c.label,
          icon: CATEGORY_ICON[c.id],
          count: all.filter((i) => i.category === c.id).length,
        }))}
      />
    </FilterBar>
  );
}

function List({ filter }: { filter: Filter }) {
  const { trip, me, cards, ballots, availability } = useTrip();
  const [q, setQ] = useState('');
  const list = Object.values(cards)
    .filter((i) => passes(i, filter) && (!q || normalise(`${i.title} ${i.summary} ${i.region} ${i.tags.join(' ')}`).includes(normalise(q))))
    // Ideas without an area go last.
    .sort((a, b) => Number(!a.region) - Number(!b.region) || a.region.localeCompare(b.region) || a.title.localeCompare(b.title));
  const regions = [...new Set(list.map((i) => i.region))];
  return (
    <>
      <input type="search" enterKeyHint="search" aria-label="Search ideas" placeholder="Search by name, place or word" value={q} onChange={(e) => setQ(e.target.value)} />
      {regions.map((region) => (
        <section key={region} className="stack tight">
          <h2>{region || 'Anywhere'}</h2>
          <ul className="tiles">
            {list
              .filter((i) => i.region === region)
              .map((i) => {
                const there = isThere(availability[me.id], trip.route, i.region);
                const mine = there ? ballots[me.id]?.[i.id]?.c : undefined;
                return (
                  <li key={i.id} className={there ? undefined : 'elsewhere'}>
                    <Link to={`/t/${trip.id}/idea/${i.id}`}>
                      <Art idea={i} credit={false}>
                        {mine && <span className={`badge ${mine}`}>{CHOICE_LABEL[mine]}</span>}
                      </Art>
                      <strong>{i.title}</strong>
                      <span className="small soft">{there ? categoryLabel(i.category) : `You’re not in ${i.region}`}</span>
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
