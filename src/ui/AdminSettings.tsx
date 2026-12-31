// The settings of the whole app. Each says what it does, and the choice that holds unless changed is
// marked. A change applies without a release and is written to the log.
import { useState, type FormEvent } from 'react';
import { useAccount } from '../data/account.tsx';
import { changeSetting } from '../data/admin.ts';
import { ask } from '../data/ask.ts';
import { useSettings } from '../data/settings.ts';
import { reportError } from '../data/sync.ts';
import { addDays, fmt, today } from '../domain/dates.ts';
import { compare } from '../domain/releases.ts';
import { ANNOUNCEMENT_MAX, APP, current, PUBLIC, type AppSettings, type Creators, type PublicSettings, type UpdateMode } from '../domain/settings.ts';
import { RELEASES } from '../releases.ts';
import { RolePick } from './AdminParts.tsx';
import { Banner } from './Banners.tsx';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { PageHead } from './PageHead.tsx';
import { running } from './update.ts';

const UPDATES: { id: UpdateMode; label: string; can: string }[] = [
  { id: 'launch', label: 'On launch', can: 'A new version is installed while the app starts. On a computer a small notice offers it.' },
  { id: 'ask', label: 'Ask first', can: 'People see what is new and choose Update or Later. Later stays quiet for a day.' },
];
const CREATORS: { id: Creators; label: string; can: string }[] = [
  { id: 'collaborators', label: 'Admins and collaborators', can: 'Whoever you rank collaborator starts their own trips.' },
  { id: 'admins', label: 'Admins only', can: 'Collaborators keep their trips but start no new ones.' },
];
/** Says which choice holds unless it is changed. */
const marked = <T extends string>(options: { id: T; label: string; can: string }[], usual: T) => options.map((o) => (o.id === usual ? { ...o, label: `${o.label} (default)` } : o));

/** Only versions that exist can be required, and never one newer than this. */
const VERSIONS = [...new Set([running.version, ...RELEASES.map((r) => r.version)])].filter((v) => compare(v, running.version) <= 0).sort((a, b) => compare(b, a));

export function AdminSettings() {
  const me = useAccount()!.email;
  const { pub, app } = useSettings();
  const setPublic = (patch: Partial<PublicSettings>, said: string) => void changeSetting(me, 'public', patch, said);
  const setApp = (patch: Partial<AppSettings>, said: string) => void changeSetting(me, 'app', patch, said);
  const updates = (id: UpdateMode) => setPublic({ updates: id }, `set updates to ${UPDATES.find((u) => u.id === id)!.label.toLowerCase()}`);
  const minimum = (v: string) => setPublic({ minVersion: v }, v ? `required at least version ${v}` : 'allowed any version again');
  const creators = (id: Creators) => setApp({ createTrips: id }, id === 'admins' ? 'kept starting trips to admins' : 'let collaborators start trips');
  const requests = (on: boolean) => setPublic({ requests: on }, on ? 'let strangers ask to join' : 'stopped requests to join');
  const maintenance = async (on: boolean) => {
    if (
      on &&
      !(await ask({ title: 'Pause all changes?', text: 'Nobody can change anything, you included, until you switch this off. The settings stay yours to change.', yes: 'Pause changes', danger: true }))
    )
      return;
    setApp({ maintenance: on }, on ? 'switched maintenance on' : 'switched maintenance off');
  };
  return (
    <div className="stack">
      <PageHead title="Settings" />

      <section className="panel stack">
        <h2>Updates</h2>
        <div className="setting">
          <RolePick legend="How a new version arrives" options={marked(UPDATES, PUBLIC.updates)} value={pub.updates} onPick={updates} />
        </div>
        <div className="setting">
          <label className="field">
            Oldest version still allowed
            <span className="small soft">Older copies update on launch, whatever is chosen above. Use it after a change they could damage data with.</span>
            <select value={pub.minVersion} onChange={(e) => minimum(e.target.value)}>
              <option value="">Any version (default)</option>
              {/* A requirement set from a newer copy than this one stays listed. */}
              {pub.minVersion && !VERSIONS.includes(pub.minVersion) && <option>{pub.minVersion}</option>}
              {VERSIONS.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <Announce shown={app.announcement} onPublish={(announcement, said) => setApp({ announcement }, said)} />

      <section className="panel stack">
        <h2>Maintenance</h2>
        <div className="setting">
          <Switch name="Maintenance mode" says="The app can be read but not changed, for example while a backup is restored." on={app.maintenance} onChange={maintenance} />
        </div>
      </section>

      <section className="panel stack">
        <h2>Access</h2>
        <div className="setting">
          <Switch name="Requests to join" says="Someone who is not invited can ask, and you answer under Requests." on={pub.requests} onChange={requests} />
        </div>
        <div className="setting">
          <RolePick legend="Who can start trips" options={marked(CREATORS, APP.createTrips)} value={app.createTrips} onPick={creators} />
        </div>
      </section>
    </div>
  );
}

const Switch = ({ name, says, on, onChange }: { name: string; says: string; on: boolean; onChange: (on: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => onChange(!on)}>
    <span>
      <strong>{name}</strong>
      <small className="soft">{says}</small>
    </span>
    <i aria-hidden="true" />
  </button>
);

const DISCARD = discardQuestion('Discard this announcement?');

/** A short message to everyone, until a day that is picked. */
function Announce({ shown, onPublish }: { shown: AppSettings['announcement']; onPublish: (a: AppSettings['announcement'], said: string) => void }) {
  const day = today(Intl.DateTimeFormat().resolvedOptions().timeZone, Date.now());
  const live = current(shown, day);
  const draft = useDraft<{ text: string; until: string }>('-', 'announcement');
  const [text, setText] = useState(draft.value?.text ?? '');
  const [until, setUntil] = useState(draft.value?.until ?? addDays(day, 7));
  useKeepDraft(draft, text.trim() ? { text, until } : null);
  const clear = () => {
    draft.clear();
    setText('');
  };
  const publish = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return reportError('Write the announcement first.');
    if (until < day) return reportError('Pick a last day that is not over yet.');
    onPublish({ text: text.trim(), until }, `announced until ${fmt(until)}: ${text.trim()}`);
    clear();
  };
  return (
    <section className="panel stack">
      <h2>Announcement</h2>
      <p className="small soft">A short message at the top of the app for everyone, until the day you pick. Keep private things out: anyone who signs in with Google could read it.</p>
      {live && (
        <div className="stack tight">
          <Banner announcement={live} />
          <p className="small soft">
            Showing until {fmt(live.until)}
            <button type="button" className="link small danger" onClick={() => onPublish(null, 'took the announcement down')}>
              Take down
            </button>
          </p>
        </div>
      )}
      <PickedUp draft={draft} question={DISCARD} onStartOver={clear} />
      <form className="form" onSubmit={publish}>
        <label className="field">
          {live ? 'A new message' : 'Message'}
          <textarea rows={2} maxLength={ANNOUNCEMENT_MAX} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="small soft">
            {text.length} of {ANNOUNCEMENT_MAX}
          </span>
        </label>
        <label className="field">
          Show through
          <input type="date" required min={day} value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <button className="btn solid" disabled={!text.trim()}>
          {live ? 'Replace it' : 'Publish'}
        </button>
      </form>
    </section>
  );
}
