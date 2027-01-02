import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, type Location } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, clearStorage, followPending, misconfigured, rememberSignIn, signOut, wasSignedIn } from '../data/firebase.ts';
import { TripProvider, useMyTrips, useTrip } from '../data/trip.tsx';
import { AccountProvider, markSeen, useAccount } from '../data/account.tsx';
import { useDirectory } from '../data/directory.ts';
import { MarksProvider } from '../data/marks.tsx';
import { manages } from '../domain/types.ts';
import { Admin } from './Admin.tsx';
import { Blocked, NotInvited } from './Gate.tsx';
import { memberIdFor, saveProfile, setActor, updateTrip } from '../data/actions.ts';
import { clearNotice, useSync, type Notice, notify, reportError } from '../data/sync.ts';
import { fmtRange, today } from '../domain/dates.ts';
import type { Trip } from '../domain/types.ts';
import { Avatar, download, Icon, Popover } from './bits.tsx';
import { Home } from './Home.tsx';
import { Landing } from './Landing.tsx';
import { Calendar } from './Calendar.tsx';
import { Discover } from './Discover.tsx';
import { Results } from './Results.tsx';
import { Files } from './Files.tsx';
import { Organise } from './Organise.tsx';
import { IdeaPage } from './Idea.tsx';
import { IdeaEdit } from './IdeaForm.tsx';
import { BlossomSetting } from './Petals.tsx';
import { buzz } from './haptics.ts';
import { Skeleton } from './Skeleton.tsx';
import { BarSlot } from './PageHead.tsx';
import { useSwipeTabs, touch, useInstall, useScrolled } from './native.ts';
import { useKeepOffline } from '../data/offline.ts';
import { BarStatus } from './BarStatus.tsx';
import { ButtonGuard, PageGuard, PartGuard, QuietGuard, ScreenGuard, WindowGuard } from './Guard.tsx';
import { checkForUpdate } from './update.ts';
import { Asker } from './Asker.tsx';
import { useExit } from './exit.ts';
import { NewTrip } from './NewTrip.tsx';
import { Banners } from './Banners.tsx';
import { useSettings } from '../data/settings.ts';
import { useSheet } from './useSheet.ts';
import { useTripMorph } from './tripMorph.ts';
import { dismissSplash } from './splash.ts';
import { UpdateNotice } from './UpdateNotice.tsx';
import { Install } from './Install.tsx';
import { WhatsNew } from './WhatsNew.tsx';
import { ThemePicker, ThemeSetting } from '../theming/ThemePicker.tsx';

/** A newer version and what comes of it: also shown when all else has failed, as it may put that right. */
const Updates = () => (
  <QuietGuard>
    <UpdateNotice />
  </QuietGuard>
);

export const App = () => (
  <ScreenGuard
    part="the app"
    beside={
      <>
        <Toast />
        <Updates />
      </>
    }
  >
    <Start />
  </ScreenGuard>
);

function Start() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        // Without a connection a lost sign-in is not taken as signing out.
        if (u || navigator.onLine) rememberSignIn(!!u);
        if (u) followPending();
        setUser(u);
      }),
    [],
  );
  const { online } = useSync();
  useEffect(() => {
    if (user !== undefined || misconfigured) void dismissSplash();
  }, [user]);
  // Anyone may read how to install, so it does not wait to know who is there.
  if (location.pathname.replace(/\/$/, '') === '/install')
    return (
      <>
        <Install />
        <Updates />
      </>
    );
  if (misconfigured)
    return (
      <main className="page empty">
        <h1>Not set up yet</h1>
        <p>This build has no Firebase project configured. See the README.</p>
      </main>
    );
  // On a phone this waits behind the splash.
  if (user === undefined) return <Loading />;
  if (!user?.email)
    return (
      <>
        {!online && wasSignedIn() ? <NoConnection /> : <Landing />}
        <Updates />
      </>
    );
  const email = user.email.toLowerCase();
  return (
    <BrowserRouter>
      <AccountProvider key={email} email={email}>
        <MarksProvider>
          <Gate email={email} user={user}>
            <Screens>
              <Route path="/" element={<Trips email={email} user={user} />} />
              <Route
                path="/admin/*"
                element={
                  <Admin
                    userMenu={(className) => (
                      <ButtonGuard label="Account menu">
                        <UserMenu className={className} name={user.displayName ?? email.split('@')[0]} photo={user.photoURL ?? undefined} email={email} />
                      </ButtonGuard>
                    )}
                  />
                }
              />
              <Route path="/t/:tripId/*" element={<TripRoute email={email} user={user} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Screens>
            <QuietGuard>
              <WhatsNew />
            </QuietGuard>
            <QuietGuard>
              <KeepOffline email={email} />
            </QuietGuard>
          </Gate>
        </MarksProvider>
      </AccountProvider>
      <Toast />
      <Asker />
      <QuietGuard>
        <ThemePicker />
      </QuietGuard>
      <Updates />
    </BrowserRouter>
  );
}

/** The routes, each failing on its own: going back, or on to another one, leaves the trouble behind. */
function Screens({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ScreenGuard on={pathname} part="a screen">
      <Routes>{children}</Routes>
    </ScreenGuard>
  );
}

const Loading = () => <Skeleton />;

/** Offline and unable to tell who this is: say that, rather than asking for a sign-in that cannot work. */
function NoConnection() {
  useEffect(() => {
    const again = () => location.reload();
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, []);
  return (
    <main className="page empty">
      <h1>You’re offline</h1>
      <p>Your trips will be back with the connection.</p>
      <button className="btn" onClick={() => location.reload()}>
        Try again
      </button>
    </main>
  );
}

/** Only who may use the app gets further: invited by an admin, or on the guest list of a trip. */
function Gate({ email, user, children }: { email: string; user: User; children: ReactNode }) {
  const account = useAccount();
  const trips = useMyTrips(email);
  const { online } = useSync();
  const name = user.displayName ?? email.split('@')[0];
  // Without a connection nobody is turned away: what is saved here may simply not say yet.
  const stranger = !!account && !account.invited && trips?.length === 0 && online;
  const inside = !!account && !account.banned && (account.invited || !!trips?.length);
  useEffect(() => {
    if (inside) markSeen(email, name);
  }, [inside, email, name]);
  if (!account) return <Loading />;
  if (account.banned) return <Blocked email={email} />;
  if (!account.invited && !trips) return <Loading />;
  if (stranger) return <NotInvited email={email} name={name} />;
  return children;
}

function KeepOffline({ email }: { email: string }) {
  useKeepOffline(email);
  return null;
}

function Toast() {
  const { notice } = useSync();
  useEffect(() => {
    if (!notice) return;
    if (notice.tone === 'bad') return buzz('error');
    const t = setTimeout(clearNotice, 3200);
    return () => clearTimeout(t);
  }, [notice]);
  return notice ? <Note key={notice.id} notice={notice} /> : null;
}

/** In the top layer, so a dialog does not cover it. */
function Note({ notice }: { notice: Notice }) {
  const ref = useRef<HTMLDivElement>(null);
  useExit(ref);
  useLayoutEffect(() => {
    ref.current!.showPopover?.();
  }, []);
  return (
    <div ref={ref} className={`toast ${notice.tone}`} role={notice.tone === 'bad' ? 'alert' : 'status'} popover="manual">
      <i>
        <Icon name={notice.tone === 'bad' ? 'alert' : 'check'} size={18} />
      </i>
      <span>{notice.text}</span>
      <button type="button" aria-label="Dismiss" onClick={clearNotice}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}

/** The version running, with a button to look for a newer one. */
function Version() {
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    const found = await checkForUpdate();
    setBusy(false);
    if (found === 'new') notify('A newer version is ready');
    else if (found === 'latest') notify('You have the latest version');
    else reportError('Couldn’t check for updates. Check your connection.');
  };
  return (
    <div className="app-version">
      <small>Version {__APP_VERSION__}</small>
      <button type="button" className={busy ? 'busy' : ''} aria-label="Check for updates" title="Check for updates" disabled={busy} onClick={check}>
        <Icon name="update" size={16} />
      </button>
    </div>
  );
}

/** Name and picture, with the account actions behind them. */
function UserMenu({ name, photo, email, className = '', children }: { name: string; photo?: string; email: string; className?: string; children?: ReactNode }) {
  const { how, install } = useInstall();
  return (
    <Popover
      className={`user ${className}`}
      label={`Account menu for ${name}`}
      button={
        <>
          <Avatar name={name} photo={photo} />
          <span className="user-name">{name}</span>
        </>
      }
    >
      <p className="pop-note">
        <strong>{name}</strong>
        <br />
        {email}
      </p>
      {how === 'prompt' && (
        <button className="pop-item" onClick={install}>
          Install app
        </button>
      )}
      {how === 'share' && (
        <p className="pop-note">
          <strong>Install app</strong>
          <br />
          Share, then Add to Home Screen
        </p>
      )}
      {children}
      <ThemeSetting />
      <BlossomSetting />
      <button className="pop-item" onClick={clearStorage}>
        Clear offline data
      </button>
      <button className="pop-item" onClick={signOut}>
        Sign out
      </button>
      <Version />
    </Popover>
  );
}

function Trips({ email, user }: { email: string; user: User }) {
  const trips = useMyTrips(email);
  const account = useAccount();
  const canCreate = !!account?.canCreate;
  const { maintenance, createTrips } = useSettings().app;
  const { sheet, show, hide } = useSheet();
  const name = user.displayName ?? email.split('@')[0];
  const [chosen, setChosen] = useState(lastTab);
  const scrolled = useScrolled(8);
  const hasDeleted = !!trips?.some((t) => t.trip.deleted && manages(t.role));
  const ids: TripTab[] = hasDeleted ? ['upcoming', 'past', 'deleted'] : ['upcoming', 'past'];
  const swipe = useSwipeTabs(ids, ids.includes(chosen) ? chosen : 'upcoming', (id) => {
    lastTab = id;
    setChosen(id);
  });
  if (!trips) return <Loading />;
  const choose = (id: TripTab) => {
    lastTab = id;
    setChosen(id);
  };
  const ended = (t: Trip) => (t.confirmedEnd ?? t.windowEnd) < today(t.timezone, Date.now());
  const live = trips.filter((t) => !t.trip.deleted);
  // Only those who may bring a trip back see that it was deleted.
  const deleted = trips.filter((t) => t.trip.deleted && manages(t.role));
  const tabs: [TripTab, string][] = [['upcoming', 'Upcoming'], ['past', 'Past'], ...(deleted.length ? [['deleted', 'Deleted'] as [TripTab, string]] : [])];
  const tab = tabs.some(([id]) => id === chosen) ? chosen : 'upcoming';
  const shown = tab === 'deleted' ? deleted : tab === 'past' ? live.filter((t) => ended(t.trip)).reverse() : live.filter((t) => !ended(t.trip));
  return (
    <main className="page stack" ref={swipe} data-title="Your trips">
      <div className={`page-head stick ${scrolled ? 'scrolled' : ''}`}>
        <h1>Your trips</h1>
        <div className="head-end">
          {account?.admin && (
            <Link className="btn quiet small admin-link" to="/admin">
              <Icon name="shield" size={18} />
              <span>Admin center</span>
            </Link>
          )}
          <BarStatus email={email} />
          <ButtonGuard label="Account menu">
            <UserMenu className="right" name={name} photo={user.photoURL ?? undefined} email={email} />
          </ButtonGuard>
        </div>
      </div>
      <Banners />
      <div className="segment" role="group" aria-label="Which trips">
        {tabs.map(([id, label]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => choose(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="stack swap" key={tab}>
        {shown.map(({ trip, memberId }) =>
          tab !== 'deleted' ? (
            <PartGuard key={trip.id} part={String(trip.name || 'this trip')}>
              <TripCard trip={trip} />
            </PartGuard>
          ) : (
            <div key={trip.id} className="cover trip-cover gone" style={coverStyle(trip)}>
              <CoverText trip={trip} />
              <button
                className="btn restore"
                aria-label={`Restore ${trip.name}`}
                onClick={async () => {
                  setActor(memberId);
                  updateTrip(trip, { deleted: false }, 'restore');
                }}
              >
                <Icon name="undo" size={18} />
                Restore
              </button>
            </div>
          ),
        )}
        {!shown.length && (
          <div className="panel empty">
            {trips.length ? (
              <h2>No {tab} trips</h2>
            ) : !navigator.onLine ? (
              <>
                <h2>Not on this device yet</h2>
                <p>Your trips will show once you are online.</p>
              </>
            ) : (
              <>
                <h2>No trips yet</h2>
                <p>
                  {email} is not on any trip’s guest list. {canCreate ? 'Start one below, or ask an organizer to invite you.' : 'Ask an organizer to invite this exact address.'}
                </p>
              </>
            )}
          </div>
        )}
        {tab === 'upcoming' && (
          <>
            <button className="btn" disabled={!canCreate || maintenance} onClick={() => show('new-trip')}>
              <Icon name="plus" />
              Start a new trip
            </button>
            {!canCreate && <p className="small soft center">Only admins{createTrips === 'collaborators' && ' and collaborators'} can start a trip.</p>}
          </>
        )}
      </div>
      {sheet === 'new-trip' && canCreate && (
        <WindowGuard part="a new trip" onClose={hide}>
          <NewTrip email={email} name={name} onClose={hide} />
        </WindowGuard>
      )}
    </main>
  );
}

type TripTab = 'upcoming' | 'past' | 'deleted';
/** Coming back to the list shows the tab you left from. */
let lastTab: TripTab = 'upcoming';

const coverStyle = (trip: Trip) => ({ backgroundImage: trip.cover.image ? `url("${trip.cover.image}")` : undefined, backgroundColor: trip.cover.accent });
const CoverText = ({ trip }: { trip: Trip }) => (
  <span>
    <h2>{trip.name}</h2>
    <p>
      {fmtRange(trip.confirmedStart ?? trip.windowStart, trip.confirmedEnd ?? trip.windowEnd)} {(trip.confirmedEnd ?? trip.windowEnd).slice(0, 4)}
    </p>
  </span>
);

function TripCard({ trip }: { trip: Trip }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useTripMorph(ref, trip.id, (path) => path === `/t/${trip.id}`);
  return (
    <Link ref={ref} to={`/t/${trip.id}`} className="cover trip-cover" data-image={trip.cover.image} data-color={trip.cover.accent} style={coverStyle(trip)}>
      <CoverText trip={trip} />
    </Link>
  );
}

function TripRoute({ email, user }: { email: string; user: User }) {
  const { tripId } = useParams();
  const [memberId, setMemberId] = useState('');
  useEffect(() => {
    memberIdFor(email).then(setMemberId);
  }, [email]);
  const { online } = useSync();
  if (!memberId) return <Loading />;
  return (
    <TripProvider
      key={tripId}
      tripId={tripId!}
      me={{ email, memberId }}
      loading={<Loading />}
      missing={
        <main className="page empty">
          <h2>This trip is not available</h2>
          <p>{online ? `It does not exist, or ${email} is not on its guest list.` : 'It is not saved on this device yet. It will open once you are online.'}</p>
          <Link className="btn" to="/">
            Your trips
          </Link>
        </main>
      }
    >
      <Shell email={email} user={user} />
    </TripProvider>
  );
}

function TripSwitcher({ email }: { email: string }) {
  const { trip } = useTrip();
  const trips = useMyTrips(email);
  return (
    <Popover
      className="switcher"
      button={
        <>
          <span>{trip.name}</span>
          <Icon name="down" size={20} />
        </>
      }
    >
      {(trips ?? [])
        .filter((t) => !t.trip.deleted || t.trip.id === trip.id)
        .map((t) => (
          <Link key={t.trip.id} className="pop-item" to={`/t/${t.trip.id}`} aria-current={t.trip.id === trip.id || undefined}>
            <i className="dot" style={{ background: t.trip.cover.accent }} />
            {t.trip.name}
            {t.trip.id === trip.id && <Icon name="check" size={18} />}
          </Link>
        ))}
      <Link className="pop-item" to="/">
        All trips
      </Link>
    </Popover>
  );
}

function Shell({ email, user }: { email: string; user: User }) {
  const { trip, me, canEdit, availability, notes, ballots } = useTrip();
  useDirectory();
  const name = user.displayName ?? me.name;
  const photo = user.photoURL ?? undefined;
  const paused = useSettings().app.maintenance;
  useEffect(() => {
    if (!paused && (!me.joined || (photo && me.photo !== photo))) saveProfile(trip.id, me, name, photo ?? '');
  }, [trip.id, me.joined, me.photo, photo, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.title = trip.name;
    document.documentElement.style.setProperty('--accent', trip.cover.accent);
  }, [trip.name, trip.cover.accent]);
  const tabs = [
    ['', 'Home', 'home'],
    ['calendar', 'Calendar', 'calendar'],
    ['discover', 'Discover', 'cards'],
    ['results', 'Results', 'results'],
    ...(trip.showFiles && (canEdit || trip.folders?.length) ? [['files', 'Files', 'folder'] as const] : []),
    ...(canEdit ? [['organise', 'Organize', 'gear'] as const] : []),
  ] as const;
  const exportMine = () =>
    download(
      'my-trip-data.json',
      'application/json',
      JSON.stringify(
        {
          trip: trip.name,
          me: { name: me.name, email, rsvp: me.rsvp },
          availability: availability[me.id],
          notes: notes.filter((n) => n.memberId === me.id),
          votes: ballots[me.id] ?? {},
        },
        null,
        2,
      ),
    );
  const userMenu = (className: string) => (
    <ButtonGuard label="Account menu">
      <UserMenu className={className} name={me.name} photo={photo} email={email}>
        {!touch() && (
          <button className="pop-item" onClick={exportMine}>
            Download my data
          </button>
        )}
      </UserMenu>
    </ButtonGuard>
  );
  const switcher = (
    <ButtonGuard label="Trip menu">
      <TripSwitcher email={email} />
    </ButtonGuard>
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
  // The phone's bar holds five. With more, the last ones move behind More; the sidebar lists them all.
  const spilled = tabs.length > 5 ? tabs.slice(4) : [];
  const at = Math.max(
    0,
    tabs.findIndex(([path]) => screen === (path ? `${base}/${path}` : base)),
  );
  // Each tab keeps its own place, as in an app.
  const places = useRef<Record<string, number>>({});
  const shown = useRef({ screen, at, from: '' });
  if (shown.current.screen !== screen) shown.current = { screen, at, from: at > shown.current.at ? 'from-right' : 'from-left' };
  useEffect(() => {
    const keep = () => {
      if (!document.querySelector('dialog[open]')) places.current[screen] = scrollY;
    };
    scrollTo({ top: places.current[screen] ?? 0, behavior: 'instant' });
    addEventListener('scroll', keep, { passive: true });
    return () => removeEventListener('scroll', keep);
  }, [screen]);
  const scrolled = useScrolled(44);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // Every step is its own history entry, so Back undoes one at a time. The tab you are on only scrolls up.
  const goTab = (e: React.MouseEvent, to: string) => {
    if (screen !== to || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <div className={`app ${screen === base ? 'on-home' : ''}`}>
      <header className={`top ${scrolled ? 'scrolled' : ''}`}>
        {screen === base ? switcher : <div className="bar-slot" key={screen} ref={setSlot} />}
        <div className="head-end">
          <BarStatus email={email} />
          {userMenu('right')}
        </div>
      </header>
      <BarSlot.Provider value={slot}>
        <main className={`page ${shown.current.from}`} key={screen} data-title={trip.name}>
          <Banners />
          <PageGuard on={page.current.search} title={at ? tabs[at][1] : undefined}>
            <Routes location={dialog ? page.current : location}>
              <Route index element={<Home />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="discover" element={<Discover />} />
              <Route path="results" element={<Results />} />
              <Route path="files" element={trip.showFiles ? <Files /> : <Navigate to={base} replace />} />
              <Route path="organise" element={canEdit ? <Organise /> : <Navigate to={base} replace />} />
              <Route path="*" element={<Navigate to={base} replace />} />
            </Routes>
          </PageGuard>
        </main>
      </BarSlot.Provider>
      {dialog && (
        <WindowGuard on={location.pathname} part="an idea" onClose={close}>
          <Routes>
            <Route path="idea/new" element={<IdeaEdit onClose={close} />} />
            <Route path="idea/:ideaId" element={<IdeaPage onClose={close} answers={!!screen?.endsWith('/results')} />} />
            <Route path="idea/:ideaId/edit" element={<IdeaEdit onClose={close} />} />
          </Routes>
        </WindowGuard>
      )}
      <nav className="tabs" aria-label="Trip">
        <div className="side-only">{switcher}</div>
        {tabs.map(([path, label, icon]) => (
          <NavLink
            key={label}
            className={`tab ${spilled.some(([p]) => p === path) ? 'spilled' : ''}`}
            to={path ? `${base}/${path}` : base}
            end={!path}
            onClick={(e) => goTab(e, path ? `${base}/${path}` : base)}
          >
            <Icon name={icon} />
            <span>{label}</span>
          </NavLink>
        ))}
        {spilled.length > 0 && (
          <Popover
            className={`more-tab up right ${spilled.some(([p]) => screen === `${base}/${p}`) ? 'on' : ''}`}
            button={
              <>
                <Icon name="more" />
                <span>More</span>
              </>
            }
          >
            {spilled.map(([path, label, icon]) => (
              <NavLink key={label} className="pop-item go" to={`${base}/${path}`} onClick={(e) => goTab(e, `${base}/${path}`)}>
                <Icon name={icon} />
                {label}
              </NavLink>
            ))}
          </Popover>
        )}
        <div className="side-only side-foot">
          <BarStatus email={email} className="up" />
          {userMenu('up')}
        </div>
      </nav>
    </div>
  );
}
