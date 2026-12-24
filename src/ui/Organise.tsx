import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAccessList, useTrip } from '../data/trip.tsx';
import { archiveIdea, invite, revoke, saveIdeas, savePlanningNotes, updateTrip } from '../data/actions.ts';
import { reportError } from '../data/sync.ts';
import { findDuplicates, parseImport, toContent, validate } from '../domain/ideas.ts';
import type { IdeaContent } from '../domain/types.ts';

export function Organise() {
  const [tab, setTab] = useState('people');
  return (
    <div className="stack">
      <h1>Organize</h1>
      <div className="segment" role="group" aria-label="Organizer section">
        {[['people', 'People'], ['ideas', 'Ideas'], ['trip', 'Trip']].map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'people' ? <People /> : tab === 'ideas' ? <Ideas /> : <TripSettings />}
    </div>
  );
}

const formData = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

function People() {
  const { trip, me, allMembers, planningNotes } = useTrip();
  const access = useAccessList(trip.id, true);
  return (
    <>
      <form className="panel form" onSubmit={(e) => {
        const form = e.currentTarget;
        const f = formData(e);
        invite(trip.id, f.email, f.name, f.role as 'member').then((ok) => ok && form.reset());
      }}>
        <h2>Invite a traveller</h2>
        <label className="field">Google account email<input type="email" name="email" required /></label>
        <div className="grid2">
          <label className="field">Name<input name="name" maxLength={60} /></label>
          <label className="field">Role<select name="role"><option value="member">Traveller</option><option value="organizer">Organizer</option></select></label>
        </div>
        <button className="btn solid">Add to guest list</button>
        <p className="small soft">No email is sent. Tell them the app’s address; they sign in with this exact account.</p>
      </form>
      <section className="panel">
        <h2>Guest list</h2>
        <ul className="list">
          {(access ?? []).map((a) => {
            const m = allMembers[a.memberId];
            return (
              <li key={a.email} className="row between">
                <div style={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
                  <strong>{m?.name}</strong> {a.role === 'organizer' && <span className="tag">Organizer</span>} {!m?.joined && <span className="tag warn">Pending</span>}
                  <div className="small soft">{a.email}</div>
                </div>
                {a.memberId !== me.id && <button className="btn quiet small" onClick={() => confirm(`Remove ${m?.name}? They lose access now. Their past votes stay on record.`) && revoke(trip.id, a.email, a.memberId)}>Remove</button>}
              </li>
            );
          })}
        </ul>
      </section>
      <form className="panel form" onSubmit={(e) => savePlanningNotes(trip.id, formData(e).text)}>
        <h2>Planning notes</h2>
        <p className="small soft">Everyone on the trip can read these. They are assumptions, not anyone’s answer, and never count in results.</p>
        <textarea key={planningNotes} name="text" aria-label="Planning notes" defaultValue={planningNotes} maxLength={4000} style={{ minHeight: 140 }} />
        <button className="btn">Save notes</button>
      </form>
    </>
  );
}

function Ideas() {
  const { trip, me, ideas } = useTrip();
  const removed = ideas.filter((i) => i.status === 'archived');
  return (
    <>
      <Importer />
      <section className="panel stack">
        <h2>Removed ({removed.length})</h2>
        {!removed.length && <p className="soft small">Ideas you remove from the list can be restored here. To edit an idea, open it under Discover.</p>}
        <ul className="list">
          {removed.map((i) => (
            <li key={i.id} className="row between">
              <Link to={`/t/${trip.id}/idea/${i.id}`}>{i.title}</Link>
              <button className="btn quiet small" onClick={() => archiveIdea(trip.id, me.id, i, 'published')}>Restore</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Importer() {
  const { trip, me, ideas } = useTrip();
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<{ ok: IdeaContent[]; problems: string[] } | null>(null);
  const [done, setDone] = useState('');
  const run = () => {
    setDone('');
    try {
      const rows = parseImport(text).slice(0, 200).map((r) => toContent(r, 'ai'));
      const ok: IdeaContent[] = [], problems: string[] = [];
      const seen = [...ideas] as (IdeaContent & { id: string })[];
      for (const row of rows) {
        const errors = validate(row);
        const dupes = findDuplicates(row, seen);
        if (errors.length) problems.push(`${row.title || 'Untitled'}: skipped. ${errors.join(' ')}`);
        else if (dupes.some((d) => d.level === 'exact')) problems.push(`${row.title}: skipped, already on the list.`);
        else {
          if (dupes.length) problems.push(`${row.title}: added, but looks like ${dupes[0].title}.`);
          ok.push(row);
          seen.push({ ...row, id: `new-${ok.length}` });
        }
      }
      setPreview({ ok, problems });
    } catch (e) { reportError(`That could not be read as JSON or CSV. ${(e as Error).message}`); }
  };
  return (
    <details className="panel">
      <summary><strong>Import ideas from JSON or CSV</strong></summary>
      <div className="form" style={{ marginTop: '1rem' }}>
        <p className="small soft">Columns: title, description, category, destination, tags, sourceUrl. Imported ideas are labelled AI-assisted and go straight onto the list.</p>
        <input type="file" accept=".json,.csv,text/csv,application/json" aria-label="Choose a file" onChange={(e) => e.target.files?.[0]?.text().then((t) => { setText(t); setPreview(null); })} />
        <textarea aria-label="Or paste here" placeholder="Or paste here" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} />
        <button className="btn" disabled={!text.trim()} onClick={run}>Check without saving</button>
        {preview && <>
          <p><strong>{preview.ok.length} ideas ready.</strong></p>
          {preview.problems.map((p) => <p key={p} className="small">{p}</p>)}
          <button className="btn solid" disabled={!preview.ok.length} onClick={() => {
            // Each idea is two writes and a batch holds at most 500.
            for (let i = 0; i < preview.ok.length; i += 200) saveIdeas(trip.id, me.id, preview.ok.slice(i, i + 200).map((draft) => ({ draft })));
            setDone(`${preview.ok.length} ideas added.`); setPreview(null); setText('');
          }}>Add to the list</button>
        </>}
        {done && <p role="status">{done}</p>}
      </div>
    </details>
  );
}

function TripSettings() {
  const { trip } = useTrip();
  const [route, setRoute] = useState(trip.route);
  const set = (i: number, patch: Partial<(typeof route)[number]>) => setRoute(route.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <>
      <form className="panel form" onSubmit={(e) => {
        const f = formData(e);
        if (f.windowStart > f.windowEnd) return reportError('The last possible day is before the first.');
        if (!f.confirmedStart !== !f.confirmedEnd) return reportError('Give both confirmed dates, or neither.');
        if (f.confirmedStart > f.confirmedEnd) return reportError('The confirmed dates are out of order.');
        if (f.creditUrl && !f.creditUrl.startsWith('https://')) return reportError('The photo source link must start with https://.');
        if (f.image && !f.image.startsWith('https://')) return reportError('The cover link must start with https://.');
        updateTrip(trip.id, {
          name: f.name.trim(), description: f.description.trim(), timezone: f.timezone,
          countries: f.countries.split(',').map((c) => c.trim()).filter(Boolean), windowStart: f.windowStart, windowEnd: f.windowEnd,
          cover: { image: f.image, credit: f.credit, creditUrl: f.creditUrl, accent: f.accent },
          confirmedStart: f.confirmedEnd ? f.confirmedStart || null : null, confirmedEnd: f.confirmedStart ? f.confirmedEnd || null : null,
        });
      }}>
        <h2>Trip details</h2>
        <label className="field">Name<input name="name" required maxLength={80} defaultValue={trip.name} /></label>
        <label className="field">Description<textarea name="description" maxLength={600} defaultValue={trip.description} /></label>
        <label className="field">Countries or destinations<input name="countries" defaultValue={trip.countries.join(', ')} /></label>
        <label className="field">Timezone at the destination<select name="timezone" defaultValue={trip.timezone}>{Intl.supportedValuesOf('timeZone').map((z) => <option key={z}>{z}</option>)}</select></label>
        <div className="grid2">
          <label className="field">Earliest possible day<input type="date" name="windowStart" required defaultValue={trip.windowStart} /></label>
          <label className="field">Latest possible day<input type="date" name="windowEnd" required defaultValue={trip.windowEnd} /></label>
        </div>
        <div className="grid2">
          <label className="field">Confirmed from<input type="date" name="confirmedStart" defaultValue={trip.confirmedStart ?? ''} /></label>
          <label className="field">Confirmed until<input type="date" name="confirmedEnd" defaultValue={trip.confirmedEnd ?? ''} /></label>
        </div>
        <label className="field">Cover photo link<input type="url" name="image" defaultValue={trip.cover.image} /></label>
        <div className="grid2">
          <label className="field">Photo credit<input name="credit" defaultValue={trip.cover.credit} /></label>
          <label className="field">Photo source page<input type="url" name="creditUrl" defaultValue={trip.cover.creditUrl} /></label>
          <label className="field">Cover colour<input type="color" name="accent" defaultValue={trip.cover.accent} /></label>
        </div>
        <button className="btn solid">Save trip</button>
      </form>
      <form className="panel form" onSubmit={(e) => {
        e.preventDefault();
        if (route.some((b) => !b.name.trim() || !b.start || !b.end || b.start > b.end)) return reportError('Each stop needs a name and dates in order.');
        updateTrip(trip.id, { route: [...route].sort((a, b) => a.start.localeCompare(b.start)) });
      }}>
        <h2>Tentative route</h2>
        {route.map((b, i) => (
          <fieldset key={b.id} className="stack" style={{ border: 0, borderTop: '1px dashed var(--line)', padding: '0.75rem 0 0', margin: 0 }}>
            <input aria-label="Stop name" value={b.name} maxLength={60} onChange={(e) => set(i, { name: e.target.value })} />
            <div className="grid2">
              <input type="date" aria-label={`${b.name} arrive`} value={b.start} onChange={(e) => set(i, { start: e.target.value })} />
              <input type="date" aria-label={`${b.name} leave`} value={b.end} onChange={(e) => set(i, { end: e.target.value })} />
            </div>
            <button type="button" className="link small" onClick={() => setRoute(route.filter((_, j) => j !== i))}>Remove stop</button>
          </fieldset>
        ))}
        <button type="button" className="btn quiet" onClick={() => setRoute([...route, { id: crypto.randomUUID(), name: '', start: route.at(-1)?.end ?? trip.windowStart, end: route.at(-1)?.end ?? trip.windowStart }])}>Add a stop</button>
        <button className="btn solid">Save route</button>
      </form>
    </>
  );
}
