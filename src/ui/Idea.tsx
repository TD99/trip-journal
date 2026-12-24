import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { archiveIdea, castVote, clearVote, decide, saveIdeas } from '../data/actions.ts';
import { emptyContent, findDuplicates, LIMITS, validate } from '../domain/ideas.ts';
import { CATEGORIES, categoryLabel, type Choice, type IdeaContent } from '../domain/types.ts';
import { fmt, today } from '../domain/dates.ts';
import { AnswerBar, Art, CHOICE_LABEL, FactBlocks, Icon, Modal, Seats, SourceLinks } from './bits.tsx';
import { AwayNotice, useAway } from './Away.tsx';
import { NoteEditor, NoteList } from './Notes.tsx';

type Close = { onClose: () => void };
const missing = (onClose: () => void) => <Modal label="Idea" onClose={onClose}><p className="empty">That idea is not on the list.</p></Modal>;

const STATUS = { checked: 'Checked', unchecked: 'Not re-checked', estimate: 'Estimate', conflicting: 'Sources disagree' };

export function IdeaPage({ onClose }: Close) {
  const { ideaId } = useParams();
  const { trip, me, members, ideas, ballots, names, notes, decisions, isOrganizer } = useTrip();
  const [peek, setPeek] = useState(false);
  const away = useAway();
  const idea = ideas.find((i) => i.id === ideaId);
  if (!idea) return missing(onClose);

  const mine = ballots[me.id]?.[idea.id]?.c;
  const ids = members.map((m) => m.id);
  const about = notes.filter((n) => n.target === `idea:${idea.id}`);
  const decision = decisions[idea.id];
  const archived = idea.status === 'archived';
  const pick = (c: Choice) => (mine === c ? clearVote(trip.id, me.id, idea.id) : castVote(trip.id, idea, me.id, c));
  return (
    <Modal label={idea.title} onClose={onClose} footer={!archived && !away && (
      <>
        <AnswerBar value={mine} onPick={pick} />
        <button className="link small" aria-pressed={mine === 'skip'} onClick={() => pick('skip')}>{mine === 'skip' ? 'Skipped' : 'Skip this one'}</button>
      </>
    )}>
      <Art idea={idea} className="hero" />
      {away && <AwayNotice />}
      <div className="stack tight">
        <h1>{idea.title}</h1>
        <div className="chips">
          {idea.region && <span className="tag">{idea.region}</span>}<span className="tag">{categoryLabel(idea.category)}</span>
          {idea.tags.map((t) => <span className="tag" key={t}>{t}</span>)}
          {idea.provenance === 'ai' && <span className="tag warn">AI-suggested</span>}
          {decision && <span className="tag good">{decision}</span>}
          {archived && <span className="tag bad">Removed from the list</span>}
        </div>
        <p>{idea.summary}</p>
      </div>
      <FactBlocks idea={idea} />
      <section className="stack tight">
        <SourceLinks idea={idea} />
        <p className="small soft">{STATUS[idea.verification]}{idea.lastChecked ? `, last checked ${fmt(idea.lastChecked, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}. Hours and prices for your dates still need confirming.</p>
      </section>

      {!archived && (mine || peek ? (
        <section className="stack tight">
          <Seats ids={ids} names={names} state={(m) => ballots[m]?.[idea.id]?.c ?? null} label={CHOICE_LABEL} />
          <p className="small">{(Object.keys(CHOICE_LABEL) as Choice[]).map((c) => {
            const who = ids.filter((m) => ballots[m]?.[idea.id]?.c === c);
            return who.length ? <span key={c}><strong>{CHOICE_LABEL[c]}:</strong> {who.map((m) => names[m]).join(', ')}<br /></span> : null;
          })}</p>
        </section>
      ) : <p className="small soft">You see the group’s answers after giving yours. <button className="link" onClick={() => setPeek(true)}>Show them now</button></p>)}

      {(!away || about.length > 0) && (
        <section className="panel stack">
          <h2>Notes</h2>
          {about.length > 0 && <NoteList notes={about} showTarget={false} />}
          {!about.some((n) => n.memberId === me.id) && <NoteEditor key={idea.id} target={`idea:${idea.id}`} />}
        </section>
      )}

      {isOrganizer && (
        <section className="stack tight">
          <h3>Organizer’s call</h3>
          <div className="chips">
            {(['shortlist', 'accepted', 'rejected'] as const).map((d) => (
              <button key={d} className="chip" aria-pressed={decision === d} onClick={() => decide(trip.id, idea.id, me.id, decision === d ? null : d)}>{d[0].toUpperCase() + d.slice(1)}</button>
            ))}
          </div>
        </section>
      )}
      <Link className="btn quiet" to={`/t/${trip.id}/idea/${idea.id}/edit`} replace><Icon name="pen" size={18} />Edit this idea</Link>
    </Modal>
  );
}

/** Free text with suggestions underneath as you type. */
function Autocomplete({ label, value, options, maxLength, onChange }: {
  label: string; value: string; options: string[]; maxLength: number; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = options.filter((o) => o.toLowerCase().includes(value.toLowerCase()) && o !== value).slice(0, 6);
  const pick = (v: string) => { onChange(v); setOpen(false); setActive(-1); };
  const shown = open && matches.length > 0;
  return (
    <div className="combo">
      <label className="field">{label}
        <input value={value} maxLength={maxLength} role="combobox" aria-expanded={shown} aria-autocomplete="list" aria-controls="combo-list"
          aria-activedescendant={shown && active >= 0 ? `combo-${active}` : undefined} autoComplete="off"
          onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, matches.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter' && shown && active >= 0) { e.preventDefault(); pick(matches[active]); }
            else if (e.key === 'Escape') setOpen(false);
          }} />
      </label>
      {shown && (
        <ul id="combo-list" role="listbox">
          {matches.map((o, i) => <li key={o} id={`combo-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => { e.preventDefault(); pick(o); }}>{o}</li>)}
        </ul>
      )}
    </div>
  );
}

function IdeaFields({ c, set }: { c: IdeaContent; set: (c: IdeaContent) => void }) {
  const { trip, ideas, now } = useTrip();
  const regions = [...new Set([...ideas.map((i) => i.region), ...trip.route.map((b) => b.name)].filter(Boolean))].sort();
  const fact = (patch: Partial<IdeaContent['facts']>) => {
    const facts = { ...c.facts, ...patch };
    for (const k of Object.keys(facts) as (keyof typeof facts)[]) if (facts[k] === undefined || facts[k] === '') delete facts[k];
    set({ ...c, facts });
  };
  const num = (v: string) => (v === '' ? undefined : Number(v));
  return (
    <>
      <label className="field">What is it?<input value={c.title} maxLength={LIMITS.title} onChange={(e) => set({ ...c, title: e.target.value })} /></label>
      <label className="field">Why would we do it?<textarea value={c.summary} maxLength={LIMITS.summary} onChange={(e) => set({ ...c, summary: e.target.value })} /></label>
      <div className="grid2">
        <Autocomplete label="Area or city" value={c.region} options={regions} maxLength={LIMITS.region} onChange={(region) => set({ ...c, region })} />
        <label className="field">Category<select value={c.category} onChange={(e) => set({ ...c, category: e.target.value as IdeaContent['category'] })}>{CATEGORIES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      </div>
      <label className="field">Source link (https)<input type="url" value={c.sources[0] ?? ''} onChange={(e) => set({ ...c, sources: e.target.value ? [e.target.value, ...c.sources.slice(1)] : c.sources.slice(1) })} /></label>
      <details>
        <summary><strong>Price, time, booking and photo (optional)</strong></summary>
        <div className="form" style={{ marginTop: '0.75rem' }}>
          <div className="grid2">
            <label className="field">Price from<input type="number" min="0" value={c.facts.priceMin ?? ''} onChange={(e) => fact({ priceMin: num(e.target.value) })} /></label>
            <label className="field">Price to<input type="number" min="0" value={c.facts.priceMax ?? ''} onChange={(e) => fact({ priceMax: num(e.target.value) })} /></label>
            <label className="field">Currency<input value={c.facts.currency ?? ''} maxLength={3} placeholder="EUR" onChange={(e) => fact({ currency: e.target.value.toUpperCase() })} /></label>
            <label className="field">Price is per<select value={c.facts.priceBasis ?? ''} onChange={(e) => fact({ priceBasis: (e.target.value || undefined) as 'person' })}><option value="">Not known</option><option value="person">Person</option><option value="group">Group</option></select></label>
            <label className="field">Hours needed<input type="number" min="0" step="0.5" value={c.facts.durationHours ?? ''} onChange={(e) => fact({ durationHours: num(e.target.value) })} /></label>
            <label className="field">Booking<select value={c.facts.booking ?? ''} onChange={(e) => fact({ booking: (e.target.value || undefined) as 'required' })}><option value="">Not known</option><option value="required">Required</option><option value="recommended">Recommended</option></select></label>
            <label className="field">Setting<select value={c.facts.setting ?? ''} onChange={(e) => fact({ setting: (e.target.value || undefined) as 'indoor' })}><option value="">Not relevant</option><option value="indoor">Indoors</option><option value="outdoor">Outdoors</option><option value="mixed">Both</option></select></label>
            <label className="field">Season or opening limits<input value={c.facts.season ?? ''} maxLength={120} onChange={(e) => fact({ season: e.target.value })} /></label>
          </div>
          <label className="field">How sure are you of the facts?
            <select value={c.verification} onChange={(e) => {
              const verification = e.target.value as IdeaContent['verification'];
              set({ ...c, verification, lastChecked: verification === 'unchecked' ? c.lastChecked : today(trip.timezone, now) });
            }}>
              {Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field">Photo link (only one you may use)<input type="url" value={c.image?.url ?? ''} onChange={(e) => set({ ...c, image: e.target.value ? { url: e.target.value, page: c.image?.page ?? '', credit: c.image?.credit ?? '', illustrative: c.image?.illustrative ?? false } : null })} /></label>
          {c.image && <>
            <label className="field">Photo credit and licence<input value={c.image.credit} maxLength={200} onChange={(e) => set({ ...c, image: { ...c.image!, credit: e.target.value } })} /></label>
            <label className="field">Page where the photo comes from<input type="url" value={c.image.page} onChange={(e) => set({ ...c, image: { ...c.image!, page: e.target.value } })} /></label>
            <label className="check"><input type="checkbox" checked={c.image.illustrative} onChange={(e) => set({ ...c, image: { ...c.image!, illustrative: e.target.checked } })} />Illustrative, not the actual place</label>
          </>}
        </div>
      </details>
    </>
  );
}

/** Add a new idea or edit one. Saved straight to the list, for everyone. */
export function IdeaEdit({ onClose }: Close) {
  const { ideaId } = useParams();
  const { ideas } = useTrip();
  const existing = ideas.find((i) => i.id === ideaId);
  if (ideaId && !existing) return missing(onClose);
  return <IdeaForm key={ideaId ?? 'new'} existing={existing} onClose={onClose} />;
}

function IdeaForm({ existing, onClose }: Close & { existing?: ReturnType<typeof useTrip>['ideas'][number] }) {
  const { trip, me, ideas, isOrganizer } = useTrip();
  const navigate = useNavigate();
  const [c, set] = useState<IdeaContent>(existing ?? emptyContent());
  const [initial] = useState(() => JSON.stringify(c));
  // A stray tap outside the sheet should not throw away what was typed.
  const discard = () => { if (JSON.stringify(c) === initial || confirm('Discard your changes?')) onClose(); };
  const [errors, setErrors] = useState<string[]>([]);
  const dupes = !existing && c.title.length > 3 ? findDuplicates(c, ideas) : [];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problems = [
      ...validate(c),
      ...(c.image?.page && !c.image.page.startsWith('https://') ? ['The photo page link must start with https://.'] : []),
      ...(dupes.some((d) => d.level === 'exact') ? ['This idea is already on the list.'] : []),
    ];
    setErrors(problems);
    if (problems.length) return;
    const { ids } = saveIdeas(trip.id, me.id, [{ draft: c, existing }]);
    navigate(`/t/${trip.id}/idea/${ids[0]}`, { replace: true });
  };
  return (
    <Modal label={existing ? 'Edit idea' : 'Add an idea'} onClose={discard}
      footer={<button className="btn solid block" form="idea-form">{existing ? 'Save changes' : 'Add to the list'}</button>}>
      <h2>{existing ? 'Edit idea' : 'Add an idea'}</h2>
      <form id="idea-form" className="form" onSubmit={submit} noValidate>
        <IdeaFields c={c} set={set} />
        {dupes.length > 0 && <p className="notice">Already on the list? {dupes.map((d, i) => <span key={d.id}>{i > 0 && ', '}<Link to={`/t/${trip.id}/idea/${d.id}`} replace>{d.title}</Link></span>)}</p>}
        {errors.map((x) => <p key={x} className="notice bad" role="alert">{x}</p>)}
        {existing && isOrganizer && (
          <button type="button" className="btn danger" onClick={() => {
            const removing = existing.status === 'published';
            if (removing && !confirm(`Remove “${existing.title}” from everyone’s list? You can restore it under Organize.`)) return;
            archiveIdea(trip.id, me.id, existing, removing ? 'archived' : 'published');
            onClose();
          }}>{existing.status === 'published' ? 'Remove from the list' : 'Restore to the list'}</button>
        )}
      </form>
    </Modal>
  );
}
