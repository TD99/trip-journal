import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../data/account.tsx';
import { refusePaused } from '../data/commit.ts';
import { block, invite, removePerson, setAppRole, unblock, type Seat } from '../data/admin.ts';
import { useDirectoryList, usePeople } from '../data/adminLists.ts';
import { ask } from '../data/ask.ts';
import { reportError } from '../data/sync.ts';
import { useMyTrips } from '../data/trip.tsx';
import { APP_ROLES, readEmails, type AppRole, type Person } from '../domain/people.ts';
import { manages, ROLES } from '../domain/types.ts';
import { Empty, Loading, RolePick, roleName } from './AdminParts.tsx';
import { Avatar, Icon, Modal } from './bits.tsx';
import { WindowGuard } from './Guard.tsx';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { Fab } from './Fab.tsx';
import { ago } from './NetStatus.tsx';
import { PageHead } from './PageHead.tsx';
import { useSheet } from './useSheet.ts';

const FILTERS: { id: string; label: string; has: (p: Person) => boolean }[] = [
  // Someone blocked is nobody here until unblocked: they show under Blocked alone.
  { id: 'all', label: 'Everyone', has: (p) => !p.banned },
  { id: 'admin', label: 'Admins', has: (p) => p.role === 'admin' && !p.banned },
  { id: 'collaborator', label: 'Collaborators', has: (p) => p.role === 'collaborator' && !p.banned },
  { id: 'user', label: 'Users', has: (p) => p.role === 'user' && !p.banned },
  { id: 'blocked', label: 'Blocked', has: (p) => p.banned },
];

/** The words for where someone stands, on their row and their card. Plain users have none. */
function Standing({ p }: { p: Person }) {
  if (p.banned) return <span className="tag bad">Blocked</span>;
  if (p.role === 'user') return null;
  return <span className="tag">{p.permanent ? 'Permanent admin' : roleName(p.role)}</span>;
}

export function AdminPeople() {
  const me = useAccount()!.email;
  const people = usePeople();
  const directory = useDirectoryList();
  const mine = useMyTrips(me);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const { sheet, who, show, back, hide } = useSheet();
  const wanted = search.trim().toLowerCase();
  // A choice whose last person has gone, say by unblocking them, gives way to everyone.
  const chosen = FILTERS.find((f) => f.id === filter && people?.some(f.has)) ?? FILTERS[0];
  const shown = (people ?? []).filter((p) => chosen.has(p) && (!wanted || p.email.includes(wanted) || p.name.toLowerCase().includes(wanted)));
  const tripName = (id: string) => mine?.find((t) => t.trip.id === id)?.trip.name || directory?.find((d) => d.id === id)?.name || 'Unnamed trip';
  const seats = (p: Person): Seat[] =>
    p.trips.map((a) => {
      const own = mine?.find((t) => t.trip.id === a.tripId);
      return { tripId: a.tripId, tripName: tripName(a.tripId), memberId: a.memberId, role: a.role, mine: own && { memberId: own.memberId, manages: manages(own.role) } };
    });
  const open = people?.find((p) => p.email === who);
  return (
    <div className="stack">
      <PageHead title="People">
        <Fab label="Invite people" onClick={() => show('invite')} />
      </PageHead>
      {sheet === 'invite' && people && (
        <WindowGuard part="inviting people" onClose={hide}>
          <Invite me={me} known={people} onClose={hide} />
        </WindowGuard>
      )}
      {(sheet === 'person' || sheet === 'person-trips') && open && mine && (
        <WindowGuard part="a person in the admin center" onClose={hide}>
          <PersonSheet p={open} me={me} seats={seats(open)} inTrips={sheet === 'person-trips'} onTrips={() => show('person-trips', open.email)} onBack={back} onClose={hide} />
        </WindowGuard>
      )}
      <input type="search" enterKeyHint="search" aria-label="Search people" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="chips scroll" role="group" aria-label="Which people">
        {FILTERS.map((f) => {
          const n = people?.filter(f.has).length ?? 0;
          return f.id === 'all' || n > 0 ? (
            <button key={f.id} type="button" className="chip" aria-pressed={chosen.id === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
              {n > 0 && <small>{n}</small>}
            </button>
          ) : null;
        })}
      </div>
      {!people || !directory || !mine ? (
        <Loading />
      ) : shown.length ? (
        <ul className="panel rows">
          {shown.map((p) => (
            <li key={p.email}>
              <Link to="?sheet=person" state={{ opened: 'person', who: p.email }}>
                <Avatar name={p.name} size={44} />
                <span className="body">
                  <strong>
                    {p.name}
                    {p.email === me && <small> (you)</small>}
                  </strong>
                  <span className="small soft">{p.email}</span>
                </span>
                <Standing p={p} />
                <span className="go">
                  <Icon name="right" size={18} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No one matches">Try another name or address.</Empty>
      )}
    </div>
  );
}

interface Card {
  p: Person;
  me: string;
  seats: Seat[];
  /** Looking at their trips, a step in from the card. */
  inTrips: boolean;
  onTrips: () => void;
  onBack: () => void;
  onClose: () => void;
}

function PersonSheet({ p, me, seats, inTrips, onTrips, onBack, onClose }: Card) {
  const [busy, setBusy] = useState(false);
  const self = p.email === me;
  const fixed = self || p.permanent;
  const pick = async (role: AppRole) => {
    if (role === 'admin' && !(await ask({ title: `Make ${p.name} an admin?`, text: 'They can manage everyone here, you included, and add themselves to any trip.', yes: 'Make admin' }))) return;
    void setAppRole(me, p, role);
  };
  const remove = async () => {
    const n = seats.length;
    const text = `${p.name} leaves ${n === 0 ? 'the app' : n === 1 ? 'their trip and the app' : `their ${n} trips and the app`}. What they answered stays on record and is no longer counted. You can invite them again.`;
    if (!(await ask({ title: `Remove ${p.name}?`, text, yes: 'Remove', danger: true }))) return;
    setBusy(true);
    const done = await removePerson(me, p, seats);
    setBusy(false);
    if (done) onClose();
  };
  const stop = async () => {
    if (!(await ask({ title: `Block ${p.name}?`, text: 'All access ends at once and nothing is deleted. You can unblock them at any time.', yes: 'Block', danger: true }))) return;
    void block(me, p);
  };
  if (inTrips)
    return (
      <Modal label={`Trips of ${p.name}`} onClose={onClose}>
        <div className="sheet-head">
          <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
            <Icon name="back" size={20} />
          </button>
          <h2>Trips of {p.name}</h2>
        </div>
        <dl className="detail-list">
          {seats.map((s) => (
            <div key={s.tripId}>
              <dt>{s.tripName}</dt>
              <dd>{ROLES.find((r) => r.id === s.role)?.label}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    );
  return (
    <Modal
      label={p.name}
      onClose={onClose}
      footer={
        fixed ? undefined : (
          <div className="two-up">
            {p.banned ? (
              <button type="button" className="btn solid" disabled={busy} onClick={() => unblock(me, p)}>
                Unblock
              </button>
            ) : (
              <button type="button" className="btn quiet" disabled={busy} onClick={stop}>
                Block
              </button>
            )}
            <button type="button" className="btn danger" disabled={busy} onClick={remove}>
              {busy ? 'Removing…' : 'Remove'}
            </button>
          </div>
        )
      }
    >
      <div className="who-head">
        <Avatar name={p.name} size={56} />
        <span>
          <h2>{p.name}</h2>
          <span className="soft">{p.email}</span>
        </span>
      </div>
      <dl className="detail-list">
        <div>
          <dt>Last here</dt>
          <dd>{p.seenAt ? ago(p.seenAt) : 'Not yet'}</dd>
        </div>
      </dl>
      {seats.length > 0 && (
        <button type="button" className="detail-link" onClick={onTrips}>
          <span>Trips</span>
          <span>
            {seats.length}
            <Icon name="right" size={18} />
          </span>
        </button>
      )}
      {p.banned ? (
        <div className="notice bad">
          <p>Blocked: they cannot open anything until you unblock them.</p>
        </div>
      ) : fixed ? (
        <div className="notice">
          <p>{p.permanent ? 'A permanent admin, named in the deployment. It cannot be changed here.' : 'This is you. Only another admin can change your role.'}</p>
        </div>
      ) : (
        <RolePick legend="Role in the app" options={APP_ROLES} value={p.role} disabled={busy} onPick={pick} />
      )}
    </Modal>
  );
}

const DISCARD = discardQuestion('Discard these invitations?');

function Invite({ me, known, onClose }: { me: string; known: Person[]; onClose: () => void }) {
  const draft = useDraft<{ emails: string; role: AppRole }>('-', 'invite');
  const [emails, setEmails] = useState(draft.value?.emails ?? '');
  const [role, setRole] = useState<AppRole>(draft.value?.role ?? 'user');
  useKeepDraft(draft, emails.trim() ? { emails, role } : null);
  const found = readEmails(emails);
  const close = () => {
    draft.clear();
    onClose();
  };
  const discard = async () => {
    if (!emails.trim() || (await ask(DISCARD))) close();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (found.wrong.length) return reportError(`Not an email address: ${found.wrong.join(', ')}`);
    if (!found.emails.length) return reportError('Give at least one email address.');
    if (refusePaused()) return;
    const blocked = found.emails.filter((a) => known.some((p) => p.email === a && p.banned));
    if (blocked.length) return reportError(`Blocked: ${blocked.join(', ')}. Unblock them first.`);
    // An invitation never takes a role away: that is done on the person's card, on purpose.
    const rank = (r: AppRole) => APP_ROLES.length - APP_ROLES.findIndex((x) => x.id === r);
    const higher = known.filter((p) => p.role === 'admin' || rank(p.role) > rank(role)).map((p) => p.email);
    for (const email of found.emails) if (!higher.includes(email)) void invite(me, email, role);
    close();
  };
  return (
    <Modal
      label="Invite people"
      onClose={discard}
      footer={
        <button className="btn solid block" form="invite">
          {found.emails.length > 1 ? `Invite ${found.emails.length} people` : 'Invite'}
        </button>
      }
    >
      <h2>Invite people</h2>
      <PickedUp
        draft={draft}
        question={DISCARD}
        onStartOver={() => {
          setEmails('');
          setRole('user');
        }}
      />
      <form id="invite" className="form" onSubmit={submit}>
        <label className="field">
          Google account emails
          <textarea name="emails" rows={3} placeholder="One or several" value={emails} onChange={(e) => setEmails(e.target.value)} />
          <span className="small soft">No email is sent. Tell them to sign in with that address.</span>
        </label>
        <RolePick legend="Role in the app" options={APP_ROLES} value={role} onPick={setRole} />
      </form>
    </Modal>
  );
}
