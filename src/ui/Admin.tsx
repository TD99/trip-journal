// The admin center: who may use the app and as what. It shows nothing of what a trip holds.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, collectionGroup, doc, getDoc, limit, onSnapshot, orderBy, query, Timestamp, type Query } from 'firebase/firestore';
import { db } from '../data/firebase.ts';
import { useAccount, type Account } from '../data/account.tsx';
import { useMyTrips } from '../data/trip.tsx';
import { block, changeOwnRole, decline, forgetRequest, invite, joinTrip, leaveTrip, removePerson, setAppRole, unblock, type Seat } from '../data/admin.ts';
import { ask } from '../data/ask.ts';
import { reportError } from '../data/sync.ts';
import { APP_ROLES, listPeople, listTrips, readEmails, type AppRole, type Lists, type Person, type TripEntry, type TripRow } from '../domain/people.ts';
import { manages, ROLES, type Access, type Member, type Role } from '../domain/types.ts';
import { Avatar, Icon, Modal } from './bits.tsx';
import { Fab } from './Fab.tsx';
import { useSheet } from './useSheet.ts';
import { useSwipeTabs } from './native.ts';
import { ago } from './NetStatus.tsx';

const TABS = [
  ['people', 'People'],
  ['requests', 'Requests'],
  ['trips', 'Trips'],
  ['log', 'Log'],
] as const;

export function Admin() {
  const account = useAccount()!;
  const [params, setParams] = useSearchParams();
  const tab = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'people';
  const setTab = (id: string) => setParams({ tab: id });
  const swipe = useSwipeTabs(
    TABS.map(([id]) => id),
    tab,
    setTab,
  );
  useEffect(() => {
    document.title = 'Admin center';
  }, []);
  if (!account.admin) return <Navigate to="/" replace />;
  return (
    <main className="page stack" ref={swipe} data-title="Admin center">
      <div className="page-head">
        <h1>Admin center</h1>
        <div className="head-end">
          <Link className="btn quiet small" to="/">
            <Icon name="back" size={16} />
            Your trips
          </Link>
        </div>
      </div>
      <div className="segment" role="group" aria-label="Admin section">
        {TABS.map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="swap stack" key={tab}>
        {tab === 'people' ? <People me={account} /> : tab === 'requests' ? <Requests me={account} /> : tab === 'trips' ? <Trips me={account} /> : <Log />}
      </div>
    </main>
  );
}

/** A live list with each document's id. null until it is there. */
function useList<T>(make: () => Query, deps: unknown[] = []) {
  const [list, setList] = useState<(T & { id: string })[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        make(),
        (s) => setList(s.docs.map((d) => ({ ...(d.data({ serverTimestamps: 'estimate' }) as T), id: d.id }))),
        () => {
          reportError('Some of the admin center could not be loaded.');
          setList([]);
        },
      ),
    deps, // eslint-disable-line react-hooks/exhaustive-deps
  );
  return list;
}

const millis = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : 0);
const roleName = (id: string) => APP_ROLES.find((r) => r.id === id)?.label ?? id;

function useLists(): Lists | null {
  const admins = useList<{ permanent?: boolean }>(() => collection(db, 'admins'));
  const people = useList<{ role: 'collaborator' | 'user' }>(() => collection(db, 'people'));
  const bans = useList<object>(() => collection(db, 'bans'));
  const seen = useList<{ name: string; at: Timestamp }>(() => collection(db, 'seen'));
  const access = useList<Access>(() => collectionGroup(db, 'access'));
  if (!admins || !people || !bans || !seen || !access) return null;
  return { admins, people, bans, seen: seen.map((s) => ({ ...s, at: millis(s.at) })), access };
}

function People({ me }: { me: Account }) {
  const lists = useLists();
  const directory = useList<TripEntry>(() => collection(db, 'directory'));
  const mine = useMyTrips(me.email);
  const [search, setSearch] = useState('');
  const { sheet, show, hide } = useSheet();
  if (!lists || !directory || !mine) return <p className="soft">Loading…</p>;
  const people = listPeople(lists);
  const wanted = search.trim().toLowerCase();
  const shown = wanted ? people.filter((p) => p.email.includes(wanted) || p.name.toLowerCase().includes(wanted)) : people;
  const seats = (p: Person): Seat[] =>
    p.trips.map((a) => {
      const own = mine.find((t) => t.trip.id === a.tripId);
      return {
        tripId: a.tripId,
        tripName: own?.trip.name ?? directory.find((d) => d.id === a.tripId)?.name ?? '',
        memberId: a.memberId,
        role: a.role,
        mine: own && { memberId: own.memberId, manages: manages(own.role) },
      };
    });
  return (
    <>
      <Fab label="Invite people" onClick={() => show('invite')} />
      {sheet === 'invite' && <Invite me={me} known={people} onClose={hide} />}
      <label className="field">
        <span className="sr">Search people</span>
        <input type="search" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <section className="panel stack">
        <h2>People ({shown.length})</h2>
        {!shown.length && <p className="soft">No one by that name or address.</p>}
        <ul className="list">
          {shown.map((p) => (
            <PersonRow key={p.email} p={p} me={me} seats={() => seats(p)} trips={seats(p).map((s) => s.tripName || 'Unnamed trip')} />
          ))}
        </ul>
      </section>
    </>
  );
}

function PersonRow({ p, me, seats, trips }: { p: Person; me: Account; seats: () => Seat[]; trips: string[] }) {
  const [busy, setBusy] = useState(false);
  const self = p.email === me.email;
  const fixed = self || p.permanent;
  const remove = async () => {
    const n = p.trips.length;
    const text = `${p.name} leaves ${n === 0 ? 'the app' : n === 1 ? 'their trip and the app' : `their ${n} trips and the app`}. What they answered stays on record and is no longer counted. You can invite them again.`;
    if (!(await ask({ title: `Remove ${p.name}?`, text, yes: 'Remove', danger: true }))) return;
    setBusy(true);
    await removePerson(me.email, p, seats());
    setBusy(false);
  };
  const stop = async () => {
    if (!(await ask({ title: `Block ${p.name}?`, text: 'All access ends at once and nothing is deleted. You can unblock them any time.', yes: 'Block', danger: true }))) return;
    void block(me.email, p);
  };
  return (
    <li className="stack tight person">
      <div className="row between">
        <span className="row tight">
          <Avatar name={p.name} size={28} />
          <strong>{p.name}</strong>
        </span>
        <span className="row tight">
          {self && <span className="tag">You</span>}
          {p.permanent && <span className="tag">Permanent</span>}
          {p.banned && <span className="tag bad">Blocked</span>}
        </span>
      </div>
      <p className="small soft">
        {p.email} · {trips.join(', ') || 'no trips'} · {p.seenAt ? `last here ${ago(p.seenAt)}` : 'not here yet'}
      </p>
      <label className="field">
        Role
        <select value={p.role} disabled={fixed || p.banned || busy} onChange={(e) => setAppRole(me.email, p, e.target.value as AppRole)}>
          {APP_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {!fixed && (
        <div className="row">
          {p.banned ? (
            <button type="button" className="link small" disabled={busy} onClick={() => unblock(me.email, p)}>
              Unblock
            </button>
          ) : (
            <button type="button" className="link small danger" disabled={busy} onClick={stop}>
              Block
            </button>
          )}
          <button type="button" className="link small danger" disabled={busy} onClick={remove}>
            {busy ? 'Removing…' : 'Remove'}
          </button>
        </div>
      )}
    </li>
  );
}

function Invite({ me, known, onClose }: { me: Account; known: Person[]; onClose: () => void }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as { emails: string; role: AppRole };
    const { emails, wrong } = readEmails(f.emails);
    if (wrong.length) return reportError(`Not an email address: ${wrong.join(', ')}`);
    if (!emails.length) return reportError('Give at least one email address.');
    const blocked = emails.filter((a) => known.some((p) => p.email === a && p.banned));
    if (blocked.length) return reportError(`Blocked: ${blocked.join(', ')}. Unblock them first.`);
    // An invitation never takes a role away: that is done in the list, on purpose.
    const rank = (role: AppRole) => APP_ROLES.length - APP_ROLES.findIndex((r) => r.id === role);
    const higher = known.filter((p) => p.role === 'admin' || rank(p.role) > rank(f.role)).map((p) => p.email);
    for (const email of emails) if (!higher.includes(email)) void invite(me.email, email, f.role);
    onClose();
  };
  return (
    <Modal
      label="Invite people"
      onClose={onClose}
      footer={
        <button className="btn solid block" form="invite">
          Invite
        </button>
      }
    >
      <h2>Invite people</h2>
      <form id="invite" className="form" onSubmit={submit}>
        <label className="field">
          Google account emails, one or several
          <textarea name="emails" rows={3} />
        </label>
        <label className="field">
          Role
          <select name="role" defaultValue="user">
            {APP_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <ul className="small soft">
          {APP_ROLES.map((r) => (
            <li key={r.id}>
              <strong>{r.label}:</strong> {r.can}
            </li>
          ))}
        </ul>
        <p className="small soft">No email is sent. Tell them to sign in with that address.</p>
      </form>
    </Modal>
  );
}

function Requests({ me }: { me: Account }) {
  const list = useList<{ name: string; at: Timestamp; declined: boolean }>(() => collection(db, 'requests'));
  if (!list) return <p className="soft">Loading…</p>;
  const sorted = [...list].sort((a, b) => Number(a.declined) - Number(b.declined) || millis(b.at) - millis(a.at));
  return (
    <section className="panel stack">
      <h2>Requests</h2>
      {!list.length && <p className="soft">No one is waiting. Someone who signs in without an invitation can ask here.</p>}
      <ul className="list">
        {sorted.map((r) => (
          <li key={r.id} className="stack tight">
            <div className="row between">
              <strong>{r.name}</strong>
              {r.declined && <span className="tag">Declined</span>}
            </div>
            <p className="small soft">
              {r.id} · asked {ago(millis(r.at))}
            </p>
            <div className="row">
              <button type="button" className="btn solid small" onClick={() => invite(me.email, r.id, 'user')}>
                Let in
              </button>
              {r.declined ? (
                <button type="button" className="btn quiet small" onClick={() => forgetRequest(r.id)}>
                  Forget
                </button>
              ) : (
                <button type="button" className="btn quiet small" onClick={() => decline(me.email, r.id)}>
                  Decline
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Trips({ me }: { me: Account }) {
  const directory = useList<TripEntry>(() => collection(db, 'directory'));
  const access = useList<Access>(() => collectionGroup(db, 'access'));
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  if (!directory || !access) return <p className="soft">Loading…</p>;
  const rows = listTrips(directory, access);
  const join = async (t: TripRow) => {
    if (!(await ask({ title: `Add yourself to ${t.name}?`, text: 'You join as helper. The organizers are told, and it is written to the trip’s history.', yes: 'Add me' }))) return;
    setBusy(t.id);
    if (await joinTrip(t.id, t.name, me.email)) navigate(`/t/${t.id}`);
    setBusy('');
  };
  return (
    <section className="panel stack">
      <h2>Trips ({rows.length})</h2>
      <ul className="list">
        {rows.map((t) => (
          <li key={t.id} className="stack tight">
            <div className="row between">
              <strong>{t.name}</strong>
              {t.deleted && <span className="tag">Deleted</span>}
            </div>
            <p className="small soft">
              {t.organizers.join(', ') || 'No organizer'} · {t.people} {t.people === 1 ? 'person' : 'people'}
              {t.activeAt > 0 && ` · active ${ago(t.activeAt)}`}
            </p>
            {access.some((a) => a.tripId === t.id && a.email === me.email) ? (
              <OwnPlace me={me} trip={t} guests={access.filter((a) => a.tripId === t.id)} />
            ) : (
              <button type="button" className="btn quiet small" disabled={!!busy} onClick={() => join(t)}>
                {busy === t.id ? 'Adding…' : 'Add me'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The admin's own role in a trip they are on. It is here too, as not every role shows the trip's People. */
function OwnPlace({ me, trip, guests }: { me: Account; trip: TripRow; guests: Access[] }) {
  const mine = guests.find((a) => a.email === me.email)!;
  const onlyOne = manages(mine.role) && guests.filter((a) => manages(a.role)).length === 1;
  const record = async () => ({ ...(await getDoc(doc(db, 'trips', trip.id, 'members', mine.memberId))).data(), id: mine.memberId }) as Member;
  const needed = () => reportError('Make someone else organizer or helper first: a trip needs one.');
  const change = async (role: Role) => {
    if (onlyOne && !manages(role)) return needed();
    void changeOwnRole(trip.id, trip.name, me.email, await record(), role);
  };
  const leave = async () => {
    if (onlyOne) return needed();
    if (!(await ask({ title: `Leave ${trip.name}?`, text: 'The organizers are told. You can add yourself again.', yes: 'Leave', danger: true }))) return;
    void leaveTrip(trip.id, trip.name, me.email, await record());
  };
  return (
    <>
      <label className="field">
        Your role
        <select value={mine.role} onChange={(e) => change(e.target.value as Role)}>
          {ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <div className="row">
        <Link className="link small" to={`/t/${trip.id}`}>
          Open
        </Link>
        <button type="button" className="link small danger" onClick={leave}>
          Leave
        </button>
      </div>
    </>
  );
}

const DID: Record<string, (target: string, detail: string) => string> = {
  invite: (t, d) => `invited ${t} as ${roleName(d).toLowerCase()}`,
  role: (t, d) => `made ${t} ${roleName(d).toLowerCase()}`,
  ban: (t) => `blocked ${t}`,
  unban: (t) => `unblocked ${t}`,
  remove: (t) => `removed ${t} from the app`,
  decline: (t) => `declined the request of ${t}`,
  join: (_, d) => `added themselves to ${d || 'a trip'}`,
  leave: (_, d) => `left ${d || 'a trip'}`,
  'trip-role': (_, d) => `changed their own role in ${d || 'a trip'}`,
  'trip-remove': (t, d) => `removed ${t} from ${d || 'a trip'}`,
};

function Log() {
  const entries = useList<{ action: string; target: string; detail: string; by: string; at: Timestamp }>(() => query(collection(db, 'accessLog'), orderBy('at', 'desc'), limit(200)));
  if (!entries) return <p className="soft">Loading…</p>;
  return (
    <section className="panel stack">
      <h2>Log</h2>
      {!entries.length && <p className="soft">Changes to who may do what show here. Nobody can edit or delete them.</p>}
      <ul className="list">
        {entries.map((e) => (
          <li key={e.id} className="stack tight">
            <span>
              <strong>{e.by}</strong> {DID[e.action]?.(e.target, e.detail) ?? e.action}
            </span>
            <small className="soft">{new Date(millis(e.at)).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
