import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { blockPresence, ideasFor, isThere, stopsFor } from '../domain/availability.ts';
import { today } from '../domain/dates.ts';
import { normalise } from '../domain/ideas.ts';
import { toCsv, toJson, toMarkdown, type ExportInput } from '../domain/export.ts';
import { ideaResults, inBucket, MIN_DECISIVE, MIN_RESPONSE, progress, type Bucket, type ItemResult } from '../domain/results.ts';
import { categoryLabel, CATEGORIES } from '../domain/types.ts';
import { decisionLabel } from './Decision.tsx';
import { CATEGORY_ICON } from './categories.ts';
import { FilterBar, Tiles, toggled } from './Filters.tsx';
import { Art, CHOICE_LABEL, download, Icon, Popover, Seats } from './bits.tsx';
import { useSwipeTabs, touch } from './native.ts';
import { Person } from './Person.tsx';

const VIEWS: { id: Bucket | 'all' | 'mine'; label: string; hint: string }[] = [
  { id: 'top', label: 'Top', hint: 'Most support first. Must-dos break ties.' },
  { id: 'must', label: 'Must-dos', hint: 'At least a quarter of the group, and two people, marked these must-do.' },
  { id: 'agreed', label: 'Agreed', hint: 'Enough answers, at least three in four for it, nobody against.' },
  { id: 'split', label: 'Split', hint: 'Real support and real opposition.' },
  { id: 'open', label: 'Needs input', hint: 'Not enough answers yet to call it a group result.' },
  { id: 'skipped', label: 'Skipped', hint: 'Skipped by someone, or with little support.' },
  { id: 'mine', label: 'Mine', hint: 'Open one to change it.' },
  { id: 'all', label: 'All', hint: 'Every idea.' },
];

const Bar = ({ value, of }: { value: number; of: number }) => (
  <i className="bar" aria-hidden="true">
    <i style={{ width: `${of ? (value / of) * 100 : 0}%` }} />
  </i>
);

/** The views on show; the rest sit behind the overflow button. */
const MAIN: (typeof VIEWS)[number]['id'][] = ['top', 'must', 'split', 'mine'];

export function Results() {
  const { trip, me, members, allMembers, names, availability, cards, ballots, notes, decisions, now } = useTrip();
  const [cohortId, setCohort] = useState('all');
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('top');
  const [q, setQ] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [picked, setRegions] = useState<string[]>([]);
  const [shown, setShown] = useState(40);
  const swipe = useSwipeTabs(MAIN, view, (v) => {
    setView(v);
    setShown(40);
  });

  // Cohorts change the denominator only; nobody's vote is weighted.
  const everyone = members.filter((m) => m.rsvp !== 'none').map((m) => m.id);
  // "There for selected": whoever can be at any route stop among the places picked under Where.
  const stops = [...new Set(picked.flatMap((g) => stopsFor(trip.route, g)))];
  const there = [...new Set(stops.flatMap((b) => blockPresence(b, everyone, availability).present.map((f) => f.memberId)))];
  const cohorts = [
    { id: 'all', label: 'Everyone', ids: everyone, note: '' },
    { id: 'coming', label: 'Confirmed coming', ids: members.filter((m) => m.rsvp === 'coming').map((m) => m.id), note: '' },
    {
      id: 'there',
      label: 'There for selected',
      ids: stops.length ? there : everyone,
      note: stops.length
        ? `At least one free or tentative day in ${stops.map((b) => b.name).join(', ')}.`
        : picked.length
          ? 'None of those places is a stop on the route, so everyone is counted.'
          : 'Pick places under Where.',
    },
  ];
  const cohort = cohorts.find((c) => c.id === cohortId) ?? cohorts[0];

  const goes = (id: string, area: string) => isThere(availability[id], trip.route, area);
  const results = ideaResults(cards, ballots, cohort.ids, (id, idea) => goes(id, idea.region));
  const inView = results.filter((r) => (view === 'all' ? true : view === 'mine' ? goes(me.id, r.item.region) && !!ballots[me.id]?.[r.ideaId] : inBucket(r, view)));
  const list = inView.filter(
    (r) =>
      (!categories.length || categories.includes(r.item.category)) &&
      (!picked.length || picked.includes(r.item.region)) &&
      (!q || normalise(`${r.item.title} ${r.item.region}`).includes(normalise(q))),
  );
  if (view === 'must') list.sort((a, b) => b.must - a.must || b.support - a.support);
  if (view === 'split') list.sort((a, b) => Math.min(b.positive, b.no) - Math.min(a.positive, a.no));
  const e = cohort.ids.length;
  const ready = results.filter((r) => r.ready).length;
  const regions = [...new Set(results.map((r) => r.item.region).filter(Boolean))].sort();

  const exportInput = (): ExportInput => ({
    tripName: trip.name,
    results,
    cohortName: cohort.label,
    cohortSize: e,
    memberNames: names,
    analysedOn: today(trip.timezone, now),
    notes: notes.filter((n) => n.target.startsWith('idea:')).map((n) => ({ memberId: n.memberId, ideaId: n.target.slice(5), text: n.text })),
  });
  const active = [
    ...(cohort.id !== 'all' ? [{ key: 'cohort', label: cohort.label, remove: () => setCohort('all') }] : []),
    ...(q ? [{ key: 'q', label: `“${q}”`, remove: () => setQ('') }] : []),
    ...picked.map((g) => ({ key: g, label: g, remove: () => setRegions(toggled(picked, g)) })),
    ...categories.map((c) => ({ key: c, label: categoryLabel(c), remove: () => setCategories(toggled(categories, c)) })),
  ];
  // The first three get the big photos, but only on a plain ranking: a search result is not a winner.
  const podium = (view === 'top' || view === 'must') && !q && !picked.length && !categories.length && list.length >= 3 ? 3 : 0;
  const open = (id: string) => `/t/${trip.id}/idea/${id}`;
  const show = (v: typeof view) => {
    setView(v);
    setShown(40);
  };
  const seats = (r: ItemResult) => <Seats ids={cohort.ids.filter((id) => goes(id, r.item.region))} names={names} people={allMembers} state={(id) => r.byMember[id]} label={CHOICE_LABEL} />;
  const status = (r: ItemResult) =>
    (decisions[r.ideaId] ? decisionLabel(decisions[r.ideaId]) : null) ??
    (inBucket(r, 'agreed') ? 'Agreed' : inBucket(r, 'split') ? 'Split' : r.stale > 0 ? 'Changed since answered' : !r.ready ? 'Provisional' : '');
  const counts = (r: ItemResult) =>
    `${r.positive} of ${r.eligible} for it${r.must ? `, ${r.must} must-do` : ''}${r.no ? `, ${r.no} no` : ''}${r.skip ? `, ${r.skip} skipped` : ''}${r.unanswered ? `, ${r.unanswered} not answered` : ''}`;
  const file = `${trip.name}-results`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <div className="stack" ref={swipe}>
      <FilterBar
        title="Results"
        tabs={
          <div className="segment" role="group" aria-label="Result view">
            {MAIN.map((id) => (
              <button key={id} aria-pressed={view === id} onClick={() => show(id)}>
                {VIEWS.find((v) => v.id === id)!.label}
              </button>
            ))}
            <Popover
              className="right"
              label="More views"
              button={<span className={MAIN.includes(view) ? 'more' : 'more on'}>{MAIN.includes(view) ? <Icon name="dots" size={20} /> : VIEWS.find((v) => v.id === view)!.label}</span>}
            >
              {VIEWS.filter((v) => !MAIN.includes(v.id)).map((v) => (
                <button key={v.id} className="pop-item" aria-current={view === v.id || undefined} onClick={() => show(v.id)}>
                  {v.label}
                  {view === v.id && <Icon name="check" size={18} />}
                </button>
              ))}
            </Popover>
          </div>
        }
        active={active}
        results={list.length}
        tools={
          !touch() && (
            <Popover className="right" button={<span className="btn quiet small">Export</span>}>
              <button className="pop-item" onClick={() => download(`${file}.md`, 'text/markdown', toMarkdown(exportInput()))}>
                Readable summary (Markdown)
              </button>
              <button className="pop-item" onClick={() => download(`${file}.csv`, 'text/csv', '\ufeff' + toCsv(exportInput()))}>
                Spreadsheet (CSV)
              </button>
              <button className="pop-item" onClick={() => download(`${file}.json`, 'application/json', toJson(exportInput()))}>
                Data for later planning (JSON)
              </button>
            </Popover>
          )
        }
        onClear={() => {
          setCohort('all');
          setQ('');
          setRegions([]);
          setCategories([]);
        }}
      >
        <input type="search" enterKeyHint="search" aria-label="Search results" placeholder="Search by name or place" value={q} onChange={(ev) => setQ(ev.target.value)} />
        <Tiles label="Count the answers of" selected={[cohort.id]} onToggle={setCohort} options={cohorts.map((c) => ({ id: c.id, label: c.label, icon: 'people' as const }))} />
        <Tiles label="Where" selected={picked} onToggle={(g) => setRegions(toggled(picked, g))} options={regions.map((g) => ({ id: g, label: g }))} />
        <Tiles label="What" selected={categories} onToggle={(c) => setCategories(toggled(categories, c))} options={CATEGORIES.map((c) => ({ id: c.id, label: c.label, icon: CATEGORY_ICON[c.id] }))} />
      </FilterBar>
      <div className="swap" key={view}>
        {cohort.id !== 'all' && (
          <p className="small soft">
            Counting {cohort.label.toLowerCase()} ({e}). {cohort.note}
          </p>
        )}

        {podium > 0 && (
          <ol key={`podium-${view}`} className="podium">
            {list.slice(0, podium).map((r, i) => (
              <li key={r.ideaId} className={goes(me.id, r.item.region) ? undefined : 'elsewhere'}>
                <Link to={open(r.ideaId)}>
                  <Art idea={r.item} credit={false}>
                    <span className="place" aria-label={`Number ${i + 1}`}>
                      {i + 1}
                    </span>
                    <span className="over">
                      <strong>{r.item.title}</strong>
                      <span title={counts(r)}>
                        {r.positive} of {r.eligible} for it{status(r) && `, ${status(r).toLowerCase()}`}
                      </span>
                      {!goes(me.id, r.item.region) && <span>You’re not in {r.item.region}</span>}
                      {seats(r)}
                    </span>
                  </Art>
                </Link>
              </li>
            ))}
          </ol>
        )}
        <ol key={`results-${view}`} className="results" start={podium + 1}>
          {list.slice(podium, shown).map((r, i) => (
            <li key={r.ideaId} className={goes(me.id, r.item.region) ? undefined : 'elsewhere'}>
              <Link to={open(r.ideaId)}>
                <span className="nr">{podium + i + 1}</span>
                <Art idea={r.item} credit={false} />
                <span className="body">
                  <strong>{r.item.title}</strong>
                  <span className="small soft">
                    {r.item.region || categoryLabel(r.item.category)}
                    {status(r) && `, ${status(r).toLowerCase()}`}
                  </span>
                  {!goes(me.id, r.item.region) && <span className="small soft">You’re not in {r.item.region}</span>}
                  {seats(r)}
                </span>
                <span className="score" title={counts(r)}>
                  <b aria-hidden="true">
                    {r.positive}/{r.eligible}
                  </b>
                  <span className="sr">{counts(r)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        {!list.length && <p className="soft">Nothing here yet.</p>}
        {list.length > shown && (
          <button className="btn quiet" onClick={() => setShown(shown + 40)}>
            Show more ({list.length - shown})
          </button>
        )}

        <details className="panel ready">
          <summary>
            <span>
              <strong>Ready to discuss</strong>
              <small>
                {ready} of {results.length} ideas have enough answers
              </small>
            </span>
            <Icon name="down" size={20} />
            <Bar value={ready} of={results.length} />
          </summary>
          <ul>
            {cohort.ids.map((id) => {
              const p = progress(ideasFor(cards, availability[id], trip.route), ballots, id);
              return (
                <li key={id}>
                  <Person id={id} size={28} />
                  <span>
                    <strong>{names[id]}</strong>
                    <Bar value={p.answered} of={p.total} />
                  </span>
                  <span className="small soft">
                    {p.answered}/{p.total}
                    {p.reconsider ? `, ${p.reconsider} changed` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="small soft">
            Ready means that, of those who will be in its area, {MIN_RESPONSE * 100}% answered and {MIN_DECISIVE * 100}% said yes, must-do or no.
          </p>
        </details>
      </div>
    </div>
  );
}
