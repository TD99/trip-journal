import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { blockPresence } from '../domain/availability.ts';
import { openCards } from '../domain/deck.ts';
import { today } from '../domain/dates.ts';
import { normalise } from '../domain/ideas.ts';
import { toCsv, toJson, toMarkdown, type ExportInput } from '../domain/export.ts';
import { ideaResults, inBucket, MIN_DECISIVE, MIN_RESPONSE, needed, progress, type Bucket, type ItemResult } from '../domain/results.ts';
import { categoryLabel, CATEGORIES } from '../domain/types.ts';
import { Art, CHOICE_LABEL, download, Popover, Seats } from './bits.tsx';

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

export function Results() {
  const { trip, me, members, names, availability, cards, ballots, notes, decisions, now } = useTrip();
  const [cohortId, setCohort] = useState('all');
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('top');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState('');
  const [peek, setPeek] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [shown, setShown] = useState(40);

  // Cohorts change the denominator only; nobody's vote is weighted.
  const everyone = members.map((m) => m.id);
  const cohorts = [
    { id: 'all', label: 'Everyone', ids: everyone, note: '' },
    { id: 'coming', label: 'Confirmed coming', ids: members.filter((m) => m.rsvp === 'coming').map((m) => m.id), note: '' },
    ...trip.route.map((b) => {
      const p = blockPresence(b, everyone, availability);
      return { id: b.id, label: `There for ${b.name}`, ids: p.present.map((f) => f.memberId), note: `Counts people with at least one free or flexible day there. ${p.unknown.length} have not said, ${p.absent.length} can’t be there.` };
    }),
  ];
  const cohort = cohorts.find((c) => c.id === cohortId) ?? cohorts[0];
  const left = openCards(cards, `${trip.id}:${me.id}`, ballots[me.id]).length;
  const hides = (r: ItemResult) => left > 0 && !peek && !ballots[me.id]?.[r.ideaId];

  const results = ideaResults(cards, ballots, cohort.ids);
  const inView = results.filter((r) => (view === 'all' ? true : view === 'mine' ? !!ballots[me.id]?.[r.ideaId] : inBucket(r, view)));
  const list = inView.filter((r) => (!category || r.item.category === category) && (!region || r.item.region === region) && (!q || normalise(`${r.item.title} ${r.item.region}`).includes(normalise(q))));
  if (view === 'must') list.sort((a, b) => b.must - a.must || b.support - a.support);
  if (view === 'split') list.sort((a, b) => Math.min(b.positive, b.no) - Math.min(a.positive, a.no));
  const e = cohort.ids.length;
  const regions = [...new Set(results.map((r) => r.item.region).filter(Boolean))].sort();

  const exportInput = (): ExportInput => ({
    tripName: trip.name, results, cohortName: cohort.label, memberNames: names, analysedOn: today(trip.timezone, now),
    notes: notes.filter((n) => n.target.startsWith('idea:')).map((n) => ({ memberId: n.memberId, ideaId: n.target.slice(5), text: n.text })),
  });
  const filtersOn = [cohort.id !== 'all', !!q, !!region, !!category].filter(Boolean).length;
  // The first three get the big photos, but only on a plain ranking: a search result is not a winner.
  const podium = (view === 'top' || view === 'must') && !q && !region && !category && list.length >= 3 ? 3 : 0;
  const open = (id: string) => `/t/${trip.id}/idea/${id}`;
  const show = (v: typeof view) => { setView(v); setShown(40); };
  const seats = (r: ItemResult) => <Seats ids={cohort.ids} names={names} state={(id) => r.byMember[id]} label={CHOICE_LABEL} />;
  const status = (r: ItemResult) => decisions[r.ideaId] ?? (inBucket(r, 'agreed') ? 'Agreed' : inBucket(r, 'split') ? 'Split' : r.stale > 0 ? 'Changed since answered' : !r.ready ? 'Provisional' : '');
  const counts = (r: ItemResult) => `${r.positive} of ${e} for it${r.must ? `, ${r.must} must-do` : ''}${r.no ? `, ${r.no} no` : ''}${r.skip ? `, ${r.skip} skipped` : ''}${r.unanswered ? `, ${r.unanswered} not answered` : ''}`;
  const file = `${trip.name}-results`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Results</h1>
        <Popover className="right" button={<span className="btn quiet small">Export</span>}>
          <button className="pop-item" onClick={() => download(`${file}.md`, 'text/markdown', toMarkdown(exportInput()))}>Readable summary (Markdown)</button>
          <button className="pop-item" onClick={() => download(`${file}.csv`, 'text/csv', '\ufeff' + toCsv(exportInput()))}>Spreadsheet (CSV)</button>
          <button className="pop-item" onClick={() => download(`${file}.json`, 'application/json', toJson(exportInput()))}>Data for later planning (JSON)</button>
        </Popover>
      </div>
      <div className="segment" role="group" aria-label="Result view">
        {(['top', 'must', 'split', 'mine'] as const).map((id) => <button key={id} aria-pressed={view === id} onClick={() => show(id)}>{VIEWS.find((v) => v.id === id)!.label}</button>)}
      </div>
      <div className="row between" style={{ flexWrap: 'nowrap' }}>
        <p className="small soft">{VIEWS.find((v) => v.id === view)!.hint}</p>
        <button className="btn quiet small" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>Filter{filtersOn > 0 && ` (${filtersOn})`}</button>
      </div>
      {filtering && (
        <div className="panel stack tight">
          <input type="search" aria-label="Search results" placeholder="Search" value={q} onChange={(ev) => setQ(ev.target.value)} />
          <label className="field">Show
            <select value={view} onChange={(ev) => show(ev.target.value as typeof view)}>{VIEWS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
          </label>
          <label className="field">Count the answers of
            <select value={cohort.id} onChange={(ev) => setCohort(ev.target.value)}>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.ids.length})</option>)}</select>
          </label>
          <div className="grid2">
            <select aria-label="Area" value={region} onChange={(ev) => setRegion(ev.target.value)}><option value="">All areas</option>{regions.map((g) => <option key={g}>{g}</option>)}</select>
            <select aria-label="Category" value={category} onChange={(ev) => setCategory(ev.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </div>
        </div>
      )}
      {cohort.id !== 'all' && <p className="small soft">Counting {cohort.label.toLowerCase()} ({e}). {cohort.note}</p>}
      {left > 0 && !peek && <p className="small soft peek">You see how others answered once you have. <button className="link" onClick={() => setPeek(true)}>Show everything</button></p>}

      {podium > 0 && (
        <ol className="podium">
          {list.slice(0, podium).map((r, i) => (
            <li key={r.ideaId}>
              <Link to={open(r.ideaId)}>
                <Art idea={r.item} credit={false}>
                  <span className="place" aria-label={`Number ${i + 1}`}>{i + 1}</span>
                  <span className="over">
                    <strong>{r.item.title}</strong>
                    {hides(r) ? <span>Answer it to see the group</span> : <><span title={counts(r)}>{r.positive} of {e} for it{status(r) && `, ${status(r).toLowerCase()}`}</span>{seats(r)}</>}
                  </span>
                </Art>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <ol className="results" start={podium + 1}>
        {list.slice(podium, shown).map((r, i) => (
          <li key={r.ideaId}>
            <Link to={open(r.ideaId)}>
              <span className="nr">{podium + i + 1}</span>
              <Art idea={r.item} credit={false} />
              <span className="body">
                <strong>{r.item.title}</strong>
                <span className="small soft">{r.item.region || categoryLabel(r.item.category)}{!hides(r) && status(r) && `, ${status(r).toLowerCase()}`}</span>
                {!hides(r) && seats(r)}
              </span>
              {hides(r)
                ? <span className="score soft"><b>?</b><span className="sr">Answer it to see the group</span></span>
                : <span className="score" title={counts(r)}><b aria-hidden="true">{r.positive}/{e}</b><span className="sr">{counts(r)}</span></span>}
            </Link>
          </li>
        ))}
      </ol>
      {!list.length && <p className="soft">Nothing here yet.</p>}
      {list.length > shown && <button className="btn quiet" onClick={() => setShown(shown + 40)}>Show more ({list.length - shown})</button>}

      <details className="panel">
        <summary><strong>{results.filter((r) => r.ready).length} of {results.length} ideas ready to discuss</strong></summary>
        <p className="small" style={{ marginTop: '0.5rem' }}>Ready means at least {needed(MIN_RESPONSE, e)} of {e} answered and {needed(MIN_DECISIVE, e)} said yes, must-do or no.</p>
        <ul className="list small">
          {cohort.ids.map((id) => {
            const p = progress(cards, ballots, id);
            return <li key={id}><strong>{names[id]}</strong>: {p.answered} of {p.total}{p.skipped ? `, ${p.skipped} skipped` : ''}{p.reconsider ? `, ${p.reconsider} changed since` : ''}</li>;
          })}
        </ul>
      </details>
    </div>
  );
}
