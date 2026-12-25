import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, type Location } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, misconfigured, signOut } from '../data/firebase.ts';
import { TripProvider, useIsAdmin, useMyTrips, useTrip } from '../data/trip.tsx';
import { createTrip, memberIdFor, saveProfile } from '../data/actions.ts';
import { clearError, reportError, useSync } from '../data/sync.ts';
import { fmtRange } from '../domain/dates.ts';
import { Avatar, download, Icon, Popover } from './bits.tsx';
import { Home } from './Home.tsx';
import { Landing } from './Landing.tsx';
import { Calendar } from './Calendar.tsx';
import { Discover } from './Discover.tsx';
import { Results } from './Results.tsx';
import { Organise } from './Organise.tsx';
import { IdeaPage } from './Idea.tsx';
import { IdeaEdit } from './IdeaForm.tsx';
import { BlossomSetting } from './Petals.tsx';
import { buzz } from './haptics.ts';
import { Skeleton } from './Skeleton.tsx';
import { touch, useInstall, useScrolled } from './native.ts';

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (misconfigured) return <main className="page empty"><h1>Not set up yet</h1><p>This build has no Firebase project configured. See the README.</p></main>;
  if (user === undefined) return <Loading />;
  if (!user?.email) return <Landing />;
  const email = user.email.toLowerCase();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Trips email={email} user={user} />} />
        <Route path="/t/:tripId/*" element={<TripRoute email={email} user={user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toast />
    </BrowserRouter>
  );
}

const Loading = () => <Skeleton />;

function Toast() {
  const { error } = useSync();
  useEffect(() => { if (error) buzz('error'); }, [error]);
  if (!error) return null;
  return <div className="toast" role="alert"><span>{error}</span><button onClick={clearError}>Dismiss</button></div>;
}

/** Name and picture, with the account actions behind them. */
function UserMenu({ name, photo, email, className = '', children }: { name: string; photo?: string; email: string; className?: string; children?: ReactNode }) {
  const { how, install } = useInstall();
  return (
    <Popover className={`user ${className}`} label={`Account menu for ${name}`} button={<><Avatar name={name} photo={photo} /><span className="user-name">{name}</span></>}>
      <p className="pop-note"><strong>{name}</strong><br />{email}</p>
      {how === 'prompt' && <button className="pop-item" onClick={install}>Install app</button>}
      {how === 'share' && <p className="pop-note"><strong>Install app</strong><br />Share, then Add to Home Screen</p>}
      {children}
      <BlossomSetting />
      <button className="pop-item" onClick={signOut}>Sign out</button>
    </Popover>
  );
}

function Trips({ email, user }: { email: string; user: User }) {
  const trips = useMyTrips(email);
  const canCreate = !!useIsAdmin(email);
  const [creating, setCreating] = useState(false);
  const name = user.displayName ?? email.split('@')[0];
  if (!trips) return <Loading />;
  return (
    <main className="page stack">
      <div className="page-head"><h1>Your trips</h1><UserMenu className="right" name={name} photo={user.photoURL ?? undefined} email={email} /></div>
      {trips.map(({ trip }) => (
        <Link key={trip.id} to={`/t/${trip.id}`} className="cover trip-cover" style={{ backgroundImage: trip.cover.image ? `url("${trip.cover.image}")` : undefined, backgroundColor: trip.cover.accent }}>
          <span><h2>{trip.name}</h2>{fmtRange(trip.confirmedStart ?? trip.windowStart, trip.confirmedEnd ?? trip.windowEnd)} {trip.windowStart.slice(0, 4)}</span>
        </Link>
      ))}
      {!trips.length && <div className="panel empty"><h2>No trips yet</h2><p>{email} is not on any trip’s guest list. Ask the organizer to invite this exact address, or sign in with another account.</p></div>}
      {creating
        ? <NewTrip email={email} name={name} onClose={() => setCreating(false)} />
        : <>
          <button className="btn" disabled={!canCreate} onClick={() => setCreating(true)}><Icon name="plus" />Start a new trip</button>
          {!canCreate && <p className="small soft center">Only website admins can start a trip.</p>}
        </>}
    </main>
  );
}

function NewTrip({ email, name, onClose }: { email: string; name: string; onClose: () => void }) {
  const navigate = useNavigate();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (f.windowStart > f.windowEnd) return reportError('The last possible day is before the first.');
    const { id, done } = createTrip({
      name: f.name.trim(), description: f.description.trim(), countries: f.countries.split(',').map((c) => c.trim()).filter(Boolean),
      timezone: f.timezone, cover: { image: '', credit: '', creditUrl: '', accent: f.accent },
      windowStart: f.windowStart, windowEnd: f.windowEnd, confirmedStart: null, confirmedEnd: null, route: [], createdBy: auth.currentUser!.uid,
    }, { email, name });
    done.then((ok) => ok && navigate(`/t/${id}`));
  };
  return (
    <form className="panel form" onSubmit={submit}>
      <h2>New trip</h2>
      <label className="field">Trip name<input name="name" required maxLength={80} autoFocus={!touch()} /></label>
      <label className="field">What is it about?<textarea name="description" maxLength={600} /></label>
      <label className="field">Countries or destinations, separated by commas<input name="countries" /></label>
      <label className="field">Timezone at the destination
        <select name="timezone" defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone}>{Intl.supportedValuesOf('timeZone').map((z) => <option key={z}>{z}</option>)}</select>
      </label>
      <div className="grid2">
        <label className="field">Earliest possible day<input type="date" name="windowStart" required /></label>
        <label className="field">Latest possible day<input type="date" name="windowEnd" required /></label>
      </div>
      <label className="field">Cover colour<input type="color" name="accent" defaultValue="#1d735d" /></label>
      <div className="row"><button className="btn solid">Create trip</button><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div>
    </form>
  );
}

function TripRoute({ email, user }: { email: string; user: User }) {
  const { tripId } = useParams();
  const [memberId, setMemberId] = useState('');
  useEffect(() => { memberIdFor(email).then(setMemberId); }, [email]);
  if (!memberId) return <Loading />;
  return (
    <TripProvider key={tripId} tripId={tripId!} me={{ email, memberId }} loading={<Loading />}
      missing={<main className="page empty"><h2>This trip is not available</h2><p>It does not exist, or {email} is not on its guest list.</p><Link className="btn" to="/">Your trips</Link></main>}>
      <Shell email={email} user={user} />
    </TripProvider>
  );
}

/** Saving is silent; only being offline is worth saying. */
function SyncStatus() {
  const { pending, online } = useSync();
  return <span className="sync" role="status">{online ? '' : pending ? `Offline, ${pending} to send` : 'Offline'}</span>;
}

function TripSwitcher({ email }: { email: string }) {
  const { trip } = useTrip();
  const trips = useMyTrips(email);
  return (
    <Popover className="switcher" button={<><span>{trip.name}</span><Icon name="down" size={20} /></>}>
      {(trips ?? []).map((t) => (
        <Link key={t.trip.id} className="pop-item" to={`/t/${t.trip.id}`} aria-current={t.trip.id === trip.id || undefined}>
          <i className="dot" style={{ background: t.trip.cover.accent }} />{t.trip.name}{t.trip.id === trip.id && <Icon name="check" size={18} />}
        </Link>
      ))}
      <Link className="pop-item" to="/">All trips</Link>
    </Popover>
  );
}

function Shell({ email, user }: { email: string; user: User }) {
  const { trip, me, takesPart, canEdit, availability, notes, ballots } = useTrip();
  const name = user.displayName ?? me.name;
  const photo = user.photoURL ?? undefined;
  useEffect(() => {
    if (takesPart && (!me.joined || (photo && me.photo !== photo))) saveProfile(trip.id, me, name, photo ?? '');
  }, [trip.id, me.joined, me.photo, photo]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = trip.name; document.documentElement.style.setProperty('--accent', trip.cover.accent); }, [trip.name, trip.cover.accent]);
  const tabs = [['', 'Home', 'home'], ['calendar', 'Calendar', 'calendar'], ['discover', 'Discover', 'cards'], ['results', 'Results', 'results'],
    ...(canEdit ? [['organise', 'Organize', 'gear'] as const] : [])] as const;
  const exportMine = () => download('my-trip-data.json', 'application/json', JSON.stringify({
    trip: trip.name, me: { name: me.name, email, rsvp: me.rsvp },
    availability: availability[me.id], notes: notes.filter((n) => n.memberId === me.id), votes: ballots[me.id] ?? {},
  }, null, 2));
  const userMenu = (className: string) => (
    <UserMenu className={className} name={me.name} photo={photo} email={email}>
      <button className="pop-item" onClick={exportMine}>Download my data</button>
    </UserMenu>
  );
  const base = `/t/${trip.id}`;
  // Ideas open as a dialog over whichever page you were on.
  const location = useLocation();
  const navigate = useNavigate();
  const dialog = location.pathname.startsWith(`${base}/idea/`);
  const page = useRef<Partial<Location>>({ pathname: `${base}/discover` });
  if (!dialog) page.current = location;
  // Step back to it where there is history, so Back does not land on the same page twice.
  const close = () => (history.state?.idx > 0 ? navigate(-1) : navigate(page.current, { replace: true }));
  const screen = page.current.pathname ?? base;
  const at = Math.max(0, tabs.findIndex(([path]) => screen === (path ? `${base}/${path}` : base)));
  // Each tab keeps its own place, as in an app.
  const places = useRef<Record<string, number>>({});
  const shown = useRef({ screen, at, from: '' });
  if (shown.current.screen !== screen) shown.current = { screen, at, from: at > shown.current.at ? 'from-right' : 'from-left' };
  useEffect(() => {
    const keep = () => { if (!document.querySelector('dialog[open]')) places.current[screen] = scrollY; };
    scrollTo({ top: places.current[screen] ?? 0, behavior: 'instant' });
    addEventListener('scroll', keep, { passive: true });
    return () => removeEventListener('scroll', keep);
  }, [screen]);
  const scrolled = useScrolled(44);
  /**
   * Tabs do not pile up in the history: Back goes from any tab to Home, and from Home leaves the app.
   */
  const goTab = (e: React.MouseEvent, to: string) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (screen === to) return scrollTo({ top: 0, behavior: 'smooth' });
    if (screen === base) return navigate(to, { state: { overHome: true } });
    const overHome = !!(history.state?.usr as { overHome?: boolean } | null)?.overHome;
    if (to === base && overHome) return navigate(-1);
    navigate(to, { replace: true, state: overHome ? { overHome } : undefined });
  };
  return (
    <div className={`app ${screen === base ? 'on-home' : ''}`}>
      <header className={`top ${scrolled ? 'scrolled' : ''}`}>
        <TripSwitcher email={email} />
        {/* Once the page heading has scrolled away, the bar names the screen; a tap goes back to the top. */}
        <button type="button" className="top-title" tabIndex={-1} aria-hidden="true" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}>{screen === base ? trip.name : tabs[at][1]}</button>
        <div className="row" style={{ flexWrap: 'nowrap' }}><SyncStatus />{userMenu('right')}</div>
      </header>
      <main className={`page ${shown.current.from}`} key={screen}>
        <Routes location={dialog ? page.current : location}>
          <Route index element={<Home />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="discover" element={<Discover />} />
          <Route path="results" element={<Results />} />
          <Route path="organise" element={canEdit ? <Organise /> : <Navigate to={base} replace />} />
          <Route path="*" element={<Navigate to={base} replace />} />
        </Routes>
      </main>
      {dialog && (
        <Routes>
          <Route path="idea/new" element={<IdeaEdit onClose={close} />} />
          <Route path="idea/:ideaId" element={<IdeaPage onClose={close} answers={!!screen?.endsWith('/results')} />} />
          <Route path="idea/:ideaId/edit" element={<IdeaEdit onClose={close} />} />
        </Routes>
      )}
      <nav className="tabs" aria-label="Trip">
        <div className="side-only"><TripSwitcher email={email} /></div>
        {tabs.map(([path, label, icon]) => <NavLink key={label} className="tab" to={path ? `${base}/${path}` : base} end={!path}
          onClick={(e) => goTab(e, path ? `${base}/${path}` : base)}><Icon name={icon} /><span>{label}</span></NavLink>)}
        <div className="side-only side-foot"><SyncStatus />{userMenu('up')}</div>
      </nav>
    </div>
  );
}
