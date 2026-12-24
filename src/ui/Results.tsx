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
  { id: 'mine', label: 'My answers', hint: 'Open one to change it.' },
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
      <label className="field">Count the answers of
        <select value={cohort.id} onChange={(ev) => setCohort(ev.target.value)}>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.ids.length})</option>)}</select>
      </label>
      {cohort.note && <p className="small soft">{cohort.note}</p>}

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

      <div className="chips scroll" role="group" aria-label="Result view">
        {VIEWS.map((v) => <button key={v.id} className="chip" aria-pressed={view === v.id} onClick={() => { setView(v.id); setShown(40); }}>{v.label}</button>)}
      </div>
      <p className="small soft">{VIEWS.find((v) => v.id === view)!.hint}</p>
      <input type="search" aria-label="Search results" placeholder="Search" value={q} onChange={(ev) => setQ(ev.target.value)} />
      <div className="grid2">
        <select aria-label="Area" value={region} onChange={(ev) => setRegion(ev.target.value)}><option value="">All areas</option>{regions.map((g) => <option key={g}>{g}</option>)}</select>
        <select aria-label="Category" value={category} onChange={(ev) => setCategory(ev.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
      </div>
      {left > 0 && !peek && <p className="notice">To keep your opinion your own, you see others’ answers on an idea after giving yours. <button className="link" onClick={() => setPeek(true)}>Show everything</button></p>}

      <ul className="results">
        {list.slice(0, shown).map((r) => {
          const mine = ballots[me.id]?.[r.ideaId]?.c;
          return (
            <li key={r.ideaId}>
              <Link to={`/t/${trip.id}/idea/${r.ideaId}`}>
                <Art idea={r.item} credit={false}>{mine && <span className={`badge ${mine}`}>{CHOICE_LABEL[mine]}</span>}</Art>
                <span className="body">
                  <strong>{r.item.title}</strong>
                  <span className="small soft">{r.item.region || categoryLabel(r.item.category)}</span>
                  {hides(r) ? <span className="tag">Answer it to see the group</span> : (
                    <>
                      <span className="small"><b>{r.positive} of {e} for it</b>{r.must ? `, ${r.must} must-do` : ''}{r.no ? `, ${r.no} no` : ''}{r.skip ? `, ${r.skip} skipped` : ''}{r.unanswered ? `, ${r.unanswered} not answered` : ''}</span>
                      <Seats ids={cohort.ids} names={names} state={(id) => r.byMember[id]} label={CHOICE_LABEL} />
                      <span className="row" style={{ gap: '0.3rem' }}>
                        {!r.ready && <span className="tag warn">Provisional</span>}
                        {r.stale > 0 && <span className="tag warn">Changed since answered</span>}
                        {inBucket(r, 'split') && <span className="tag bad">Split</span>}
                        {inBucket(r, 'agreed') && <span className="tag good">Agreed</span>}
                        {decisions[r.ideaId] && <span className="tag good">{decisions[r.ideaId]}</span>}
                      </span>
                    </>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="soft">Nothing here yet.</p>}
      {list.length > shown && <button className="btn quiet" onClick={() => setShown(shown + 40)}>Show more ({list.length - shown})</button>}
    </div>
  );
}
