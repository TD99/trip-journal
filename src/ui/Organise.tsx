import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAccessList, useTrip } from '../data/trip.tsx';
import { archiveIdea, invite, revoke, saveIdeas, updateTrip } from '../data/actions.ts';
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
  const { trip, me, allMembers } = useTrip();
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

const Timezone = ({ value }: { value: string }) => (
  <label className="field">Timezone at the destination<select name="timezone" defaultValue={value}>{Intl.supportedValuesOf('timeZone').map((z) => <option key={z}>{z}</option>)}</select></label>
);

function TripSettings() {
  const { trip } = useTrip();
  const dates = <p className="small soft">Trip dates come from <Link className="link" to={`/t/${trip.id}`}>the route on Home</Link>.</p>;
  return (
    <>
      <form className="panel form" onSubmit={(e) => {
        const f = formData(e);
        if (f.creditUrl && !f.creditUrl.startsWith('https://')) return reportError('The photo source link must start with https://.');
        if (f.image && !f.image.startsWith('https://')) return reportError('The cover link must start with https://.');
        updateTrip(trip.id, {
          name: f.name.trim(), description: f.description.trim(), timezone: f.timezone,
          countries: f.countries.split(',').map((c) => c.trim()).filter(Boolean),
          cover: { image: f.image, credit: f.credit, creditUrl: f.creditUrl, accent: f.accent },
        });
      }}>
        <h2>Trip details</h2>
        <label className="field">Name<input name="name" required maxLength={80} defaultValue={trip.name} /></label>
        <label className="field">Description<textarea name="description" maxLength={600} defaultValue={trip.description} /></label>
        <label className="field">Countries or destinations<input name="countries" defaultValue={trip.countries.join(', ')} /></label>
        <Timezone value={trip.timezone} />
        {dates}
        <label className="field">Cover photo link<input type="url" name="image" defaultValue={trip.cover.image} /></label>
        <div className="grid2">
          <label className="field">Photo credit<input name="credit" defaultValue={trip.cover.credit} /></label>
          <label className="field">Photo source page<input type="url" name="creditUrl" defaultValue={trip.cover.creditUrl} /></label>
          <label className="field">Cover colour<input type="color" name="accent" defaultValue={trip.cover.accent} /></label>
        </div>
        <button className="btn solid">Save trip</button>
      </form>
    </>
  );
}
