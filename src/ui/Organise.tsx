import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAccessList, useTrip } from '../data/trip.tsx';
import { useAccount } from '../data/account.tsx';
import { useMarks } from '../data/marks.tsx';
import { refusePaused } from '../data/commit.ts';
import { changeOwnRole, leaveTrip } from '../data/admin.ts';
import { addPerson, archiveIdea, revoke, saveIdeas, setEmail, setRole, setRsvp, updateTrip } from '../data/actions.ts';
import { Icon, Modal } from './bits.tsx';
import { Fab } from './Fab.tsx';
import { PartGuard, WindowGuard } from './Guard.tsx';
import { PageHead } from './PageHead.tsx';
import { useSwipeTabs } from './native.ts';
import { History } from './History.tsx';
import { notify, reportError } from '../data/sync.ts';
import { ask } from '../data/ask.ts';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { useSheet } from './useSheet.ts';
import { Person as Face } from './Person.tsx';
import { findDuplicates, parseImport, toContent, validate } from '../domain/ideas.ts';
import { EXTRA_DAYS } from '../domain/dates.ts';
import { linkProblem, tidyLink } from '../domain/links.ts';
import { manages, ROLES, type IdeaContent, type Member, type Role, type Rsvp } from '../domain/types.ts';

export function Organise() {
  const { isOrganizer } = useTrip();
  // Editors look after the ideas; people, roles and trip details are the organizers'.
  const tabs = isOrganizer
    ? [
        ['trip', 'Trip'],
        ['people', 'People'],
        ['ideas', 'Ideas'],
        ['history', 'History'],
      ]
    : [['ideas', 'Ideas']];
  // The section is part of the address, so a reload stays on it.
  const [params, setParams] = useSearchParams();
  const chosen = params.get('tab') ?? 'trip';
  const setTab = (id: string) => setParams({ tab: id });
  const tab = tabs.some(([id]) => id === chosen) ? chosen : tabs[0][0];
  const swipe = useSwipeTabs(
    tabs.map(([id]) => id),
    tab,
    setTab,
  );
  return (
    <div className="stack" ref={swipe}>
      <PageHead title="Organize" />
      {tabs.length > 1 && (
        <div className="segment" role="group" aria-label="Organizer section">
          {tabs.map(([id, label]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="swap" key={tab}>
        <PartGuard part={{ people: 'the people', ideas: 'the ideas', history: 'the history' }[tab] ?? 'the trip details'}>
          {tab === 'people' ? <People /> : tab === 'ideas' ? <Ideas /> : tab === 'trip' ? <TripSettings /> : <History />}
        </PartGuard>
      </div>
    </div>
  );
}

const formData = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

const ANSWERS: [Rsvp, string][] = [
  ['none', 'No answer yet'],
  ['coming', 'Coming'],
  ['maybe', 'Maybe'],
  ['no', 'Not coming'],
];
const Answers = () => (
  <>
    {ANSWERS.map(([id, label]) => (
      <option key={id} value={id}>
        {label}
      </option>
    ))}
  </>
);
const Roles = () => (
  <>
    {ROLES.map((r) => (
      <option key={r.id} value={r.id}>
        {r.label}
      </option>
    ))}
  </>
);

function People() {
  const { trip, roster } = useTrip();
  const access = useAccessList(trip.id, true);
  const { sheet, show, hide } = useSheet();
  return (
    <>
      <Fab label="Add person" onClick={() => show('person')} />
      {sheet === 'person' && (
        <WindowGuard part="adding a person" onClose={hide}>
          <AddPerson onClose={hide} />
        </WindowGuard>
      )}
      <section className="panel stack">
        <h2>People ({roster.length})</h2>
        <ul className="list">{access && roster.map((m) => <Person key={m.id} m={m} email={access.find((a) => a.memberId === m.id)?.email ?? ''} />)}</ul>
      </section>
    </>
  );
}

const DISCARD_PERSON = discardQuestion('Discard this person?');
const DISCARD_IMPORT = discardQuestion('Discard this import?');
const DISCARD_DETAILS = discardQuestion(undefined, 'The trip details stay as they were.');

function AddPerson({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip();
  const draft = useDraft<Record<string, string>>(trip.id, 'person');
  const [fields, setFields] = useState<Record<string, string>>(() => draft.value ?? {});
  const typed = !!(fields.name || fields.email);
  useKeepDraft(draft, typed ? fields : null);
  const close = () => {
    draft.clear();
    onClose();
  };
  const discard = async () => {
    if (!typed || (await ask(DISCARD_PERSON))) close();
  };
  return (
    <Modal
      label="Add a person"
      onClose={discard}
      footer={
        <button className="btn solid block" form="add-person">
          Add to the trip
        </button>
      }
    >
      <h2>Add a person</h2>
      <PickedUp draft={draft} question={DISCARD_PERSON} onStartOver={() => setFields({})} />
      <form
        key={draft.round}
        id="add-person"
        className="form"
        onChange={(e) => setFields(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)}
        onSubmit={(e) => {
          const f = formData(e);
          if (!f.name.trim() && !f.email.trim()) return reportError('Give a name or an email.');
          addPerson(trip.id, { name: f.name, email: f.email, role: f.role as Role, rsvp: f.rsvp as Rsvp }).then((ok) => ok && close());
        }}
      >
        <label className="field">
          Name
          <input name="name" maxLength={60} defaultValue={fields.name} />
        </label>
        <label className="field">
          Google account email (optional)
          <input type="email" name="email" defaultValue={fields.email} />
        </label>
        <div className="grid2">
          <label className="field">
            Role
            <select name="role" defaultValue={fields.role ?? 'editor'}>
              <Roles />
            </select>
          </label>
          <label className="field">
            Coming?
            <select name="rsvp" defaultValue={fields.rsvp}>
              <Answers />
            </select>
          </label>
        </div>
      </form>
    </Modal>
  );
}

/** One person: how they take part, and the account they sign in with. */
function Person({ m, email }: { m: Member; email: string }) {
  const { trip, me, roster } = useTrip();
  const account = useAccount();
  const mark = useMarks()(m.id, email);
  const navigate = useNavigate();
  const self = m.id === me.id;
  // Nobody changes their own role, except admins, who are announced when they do.
  const mayChange = !self || !!account?.admin;
  const onlyOne = self && roster.filter((x) => manages(x.role)).length === 1;
  const changeRole = (role: Role) => {
    if (!self) return void setRole(trip.id, m, email, role);
    if (onlyOne && !manages(role)) return reportError('Make someone else organizer or helper first: a trip needs one.');
    void changeOwnRole(trip.id, trip.name, email, m, role);
  };
  const leave = async () => {
    if (onlyOne) return reportError('Make someone else organizer or helper first: a trip needs one.');
    if (!(await ask({ title: 'Leave this trip?', text: 'The organizers are told. You can add yourself again from the admin center.', yes: 'Leave', danger: true }))) return;
    navigate('/');
    void leaveTrip(trip.id, trip.name, email, m);
  };
  return (
    <li className="stack tight person">
      <div className="row between">
        <span className="row tight">
          <Face id={m.id} size={28} />
          <strong>{m.name}</strong>
          {mark && <span className="tag">{mark}</span>}
        </span>
        {!email ? <span className="tag">No email</span> : !m.joined && <span className="tag warn">Not signed in yet</span>}
      </div>
      <div className="grid2">
        <label className="field">
          Role
          <select value={m.role} disabled={!mayChange} onChange={(e) => changeRole(e.target.value as Role)}>
            <Roles />
          </select>
        </label>
        {m.role !== 'helper' && (
          <label className="field">
            Coming?
            <select value={m.rsvp} onChange={(e) => setRsvp(trip.id, m, e.target.value as Rsvp)}>
              <Answers />
            </select>
          </label>
        )}
      </div>
      {self ? (
        <>
          <p className="small soft">{email} (you)</p>
          {account?.admin && (
            <button type="button" className="link small danger" onClick={leave}>
              Leave the trip
            </button>
          )}
        </>
      ) : (
        <>
          <form
            className="row email"
            onSubmit={(e) => {
              const f = formData(e);
              const next = f.email.trim().toLowerCase();
              if (next === email) return;
              void (async () => {
                if (
                  email &&
                  !(await ask(
                    next
                      ? { title: 'Change the sign-in email?', text: `${m.name} will sign in as ${next} instead of ${email}.`, yes: 'Change it' }
                      : { title: `Remove ${m.name}’s email?`, text: 'They can no longer sign in.', yes: 'Remove', danger: true },
                  ))
                )
                  return;
                setEmail(trip.id, m, email, next);
              })();
            }}
          >
            <input type="email" name="email" key={email} defaultValue={email} placeholder="Add an email" aria-label={`Email of ${m.name}`} />
            <button className="btn quiet small">Save email</button>
          </form>
          <button
            type="button"
            className="link small danger"
            onClick={async () => {
              if (await ask({ title: `Remove ${m.name}?`, text: 'They lose access now. Their past votes stay on record.', yes: 'Remove', danger: true })) revoke(trip.id, email, m);
            }}
          >
            Remove from the trip
          </button>
        </>
      )}
    </li>
  );
}

function Ideas() {
  const { trip, me, ideas, isOrganizer } = useTrip();
  const removed = ideas.filter((i) => i.status === 'archived');
  return (
    <>
      {isOrganizer && (
        <section className="panel">
          <button type="button" role="switch" aria-checked={!!trip.decisionsOpen} className="switch" onClick={() => updateTrip(trip, { decisionsOpen: !trip.decisionsOpen })}>
            <span>
              <strong>Group decisions</strong>
              <small className="soft">Lets editors mark ideas as shortlisted, doing it or not this trip.</small>
            </span>
            <i aria-hidden="true" />
          </button>
        </section>
      )}
      <Importer />
      <section className="panel stack">
        <h2>Removed ({removed.length})</h2>
        {!removed.length && <p className="soft small">Ideas you remove from the list can be restored here. To edit an idea, open it under Discover.</p>}
        <ul className="list">
          {removed.map((i) => (
            <li key={i.id} className="row between">
              <Link to={`/t/${trip.id}/idea/${i.id}`}>{i.title}</Link>
              <button className="btn quiet small" onClick={() => archiveIdea(trip.id, me.id, i, 'published')}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Importer() {
  const { trip, me, ideas } = useTrip();
  const draft = useDraft<string>(trip.id, 'import');
  const [text, setText] = useState(draft.value ?? '');
  useKeepDraft(draft, text.trim() ? text : null);
  const [preview, setPreview] = useState<{ ok: IdeaContent[]; problems: string[] } | null>(null);
  const [done, setDone] = useState('');
  const run = () => {
    setDone('');
    try {
      const rows = parseImport(text)
        .slice(0, 200)
        .map((r) => toContent(r, 'ai'));
      const ok: IdeaContent[] = [],
        problems: string[] = [];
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
    } catch (e) {
      reportError(`That could not be read as JSON or CSV. ${(e as Error).message}`);
    }
  };
  return (
    <section className="panel stack tight importer">
      <div className="row between">
        <h2>Import ideas</h2>
        <label className="btn quiet small file">
          <Icon name="plus" size={16} />
          JSON or CSV file
          <input
            className="sr"
            type="file"
            accept=".json,.csv,text/csv,application/json"
            onChange={(e) =>
              e.target.files?.[0]?.text().then((t) => {
                setText(t);
                setPreview(null);
              })
            }
          />
        </label>
      </div>
      <PickedUp
        draft={draft}
        question={DISCARD_IMPORT}
        onStartOver={() => {
          setText('');
          setPreview(null);
        }}
      />
      <textarea
        aria-label="Or paste here"
        rows={2}
        placeholder="Or paste here: title, description, category, destination, tags, sourceUrl"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPreview(null);
        }}
      />
      {text.trim() && !preview && (
        <button className="btn solid small" onClick={run}>
          Check
        </button>
      )}
      {preview && (
        <>
          <p>
            <strong>{preview.ok.length} ideas ready.</strong>
          </p>
          {preview.problems.map((p) => (
            <p key={p} className="small">
              {p}
            </p>
          ))}
          <button
            className="btn solid small"
            disabled={!preview.ok.length}
            onClick={() => {
              if (refusePaused()) return;
              // Each idea is two writes and a batch holds at most 500.
              for (let i = 0; i < preview.ok.length; i += 200)
                saveIdeas(
                  trip.id,
                  me.id,
                  preview.ok.slice(i, i + 200).map((draft) => ({ draft })),
                );
              setDone(`${preview.ok.length} ideas added.`);
              setPreview(null);
              setText('');
              draft.clear();
            }}
          >
            Add to the list
          </button>
        </>
      )}
      {done && <p role="status">{done}</p>}
    </section>
  );
}

const Timezone = ({ value }: { value: string }) => (
  <label className="field">
    Timezone at the destination
    <select name="timezone" defaultValue={value}>
      {Intl.supportedValuesOf('timeZone').map((z) => (
        <option key={z}>{z}</option>
      ))}
    </select>
  </label>
);

function TripSettings() {
  const { trip } = useTrip();
  const navigate = useNavigate();
  const stored: Record<string, string> = {
    name: trip.name,
    description: trip.description,
    timezone: trip.timezone,
    countries: trip.countries.join(', '),
    extraDays: String(trip.extraDays ?? EXTRA_DAYS.usual),
    image: trip.cover.image,
    credit: trip.cover.credit,
    creditUrl: trip.cover.creditUrl,
    accent: trip.cover.accent,
  };
  const draft = useDraft<Record<string, string>>(trip.id, 'trip', stored);
  const [fields, setFields] = useState(() => draft.value ?? null);
  const typed = !!fields && Object.keys(stored).some((k) => (fields[k] ?? '') !== stored[k]);
  useKeepDraft(draft, typed ? fields : null);
  const shown = fields ?? stored;
  const remove = async () => {
    if (!(await ask({ title: `Delete “${trip.name}”?`, text: 'Organizers can restore it from Deleted in your trips.', yes: 'Delete trip', danger: true }))) return;
    updateTrip(trip, { deleted: true }, 'remove');
    notify('Trip deleted');
    navigate('/');
  };
  const dates = (
    <p className="small soft">
      Trip dates come from{' '}
      <Link className="link" to={`/t/${trip.id}`}>
        the route on Home
      </Link>
      .
    </p>
  );
  return (
    <>
      <form
        key={draft.round}
        className="panel form"
        onChange={(e) => setFields(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)}
        onSubmit={async (e) => {
          const f = formData(e);
          const wrong = linkProblem(f.image, 'cover link') ?? linkProblem(f.creditUrl, 'photo source link');
          if (wrong) return reportError(wrong);
          if (refusePaused()) return;
          if (draft.changed() && !(await ask({ title: 'Replace their changes?', text: 'Someone else changed the trip details since you started.', yes: 'Replace with mine' }))) return;
          draft.clear();
          setFields(null);
          updateTrip(trip, {
            name: f.name.trim(),
            description: f.description.trim(),
            timezone: f.timezone,
            extraDays: Number(f.extraDays),
            countries: f.countries
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean),
            cover: { image: tidyLink(f.image), credit: f.credit, creditUrl: tidyLink(f.creditUrl), accent: f.accent },
          });
        }}
      >
        <h2>Trip details</h2>
        <PickedUp draft={draft} question={DISCARD_DETAILS} onStartOver={() => setFields(null)} />
        <label className="field">
          Name
          <input name="name" required maxLength={80} defaultValue={shown.name} />
        </label>
        <label className="field">
          Description
          <textarea name="description" maxLength={600} defaultValue={shown.description} />
        </label>
        <label className="field">
          Countries or destinations
          <input name="countries" defaultValue={shown.countries} />
        </label>
        <Timezone value={shown.timezone} />
        {dates}
        <label className="field">
          Days before and after the trip
          <input type="number" inputMode="numeric" name="extraDays" required min={0} max={EXTRA_DAYS.max} step={1} defaultValue={shown.extraDays} />
          <span className="small soft">For early arrivals and late departures. Shown in the calendar and allowed for flights.</span>
        </label>
        <label className="field">
          Cover photo link
          <input type="text" inputMode="url" name="image" defaultValue={shown.image} />
        </label>
        <div className="grid2">
          <label className="field">
            Photo credit
            <input name="credit" defaultValue={shown.credit} />
          </label>
          <label className="field">
            Photo source page
            <input type="text" inputMode="url" name="creditUrl" defaultValue={shown.creditUrl} />
          </label>
          <label className="field">
            Cover colour
            <input type="color" name="accent" defaultValue={shown.accent} />
          </label>
        </div>
        <button className="btn solid">Save trip</button>
      </form>
      <section className="panel">
        <button type="button" role="switch" aria-checked={!!trip.showFiles} className="switch" onClick={() => updateTrip(trip, { showFiles: !trip.showFiles })}>
          <span>
            <strong>Files</strong>
          </span>
          <i aria-hidden="true" />
        </button>
      </section>
      <button type="button" className="btn danger" onClick={remove}>
        Delete trip
      </button>
    </>
  );
}
