// The admin center: who may use the app and as what. It shows nothing of what a trip holds.
// It is laid out like a trip: its sections in the bar below on phones, in the sidebar on wide screens.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, useLocation } from 'react-router-dom';
import { useAccount } from '../data/account.tsx';
import { AdminLog } from './AdminLog.tsx';
import { AdminPeople } from './AdminPeople.tsx';
import { AdminRequests } from './AdminRequests.tsx';
import { AdminSettings } from './AdminSettings.tsx';
import { Banners } from './Banners.tsx';
import { AdminTrips } from './AdminTrips.tsx';
import { Icon, type IconName } from './bits.tsx';
import { DraftNotice } from './drafts.tsx';
import { NetStatus } from './NetStatus.tsx';
import { NoticeBell, useRequestCount } from './Notices.tsx';
import { BarSlot } from './PageHead.tsx';
import { useScrolled } from './native.ts';

const SECTIONS: { path: string; label: string; icon: IconName; Page: () => ReactNode }[] = [
  { path: '', label: 'People', icon: 'people', Page: AdminPeople },
  { path: 'requests', label: 'Requests', icon: 'ticket', Page: AdminRequests },
  { path: 'trips', label: 'Trips', icon: 'pin', Page: AdminTrips },
  { path: 'log', label: 'Log', icon: 'history', Page: AdminLog },
  { path: 'settings', label: 'Settings', icon: 'gear', Page: AdminSettings },
];

export function Admin({ userMenu }: { userMenu: (className: string) => ReactNode }) {
  const account = useAccount()!;
  const asking = useRequestCount();
  const { pathname } = useLocation();
  const at = Math.max(
    0,
    SECTIONS.findIndex((s) => pathname.replace(/\/$/, '') === (s.path ? `/admin/${s.path}` : '/admin')),
  );
  // The page comes in from the side its tab is on.
  const shown = useRef({ at, from: '' });
  if (shown.current.at !== at) shown.current = { at, from: at > shown.current.at ? 'from-right' : 'from-left' };
  useEffect(() => {
    document.title = 'Admin center';
    scrollTo({ top: 0, behavior: 'instant' });
  }, [at]);
  const scrolled = useScrolled(44);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  if (!account.admin) return <Navigate to="/" replace />;
  const { Page } = SECTIONS[at];
  return (
    <div className="app">
      <header className={`top ${scrolled ? 'scrolled' : ''}`}>
        <Link className="icon-btn top-back" to="/" aria-label="Back to your trips">
          <Icon name="back" size={20} />
        </Link>
        <div className="bar-slot" key={at} ref={setSlot} />
        <div className="head-end">
          <NetStatus />
          <NoticeBell email={account.email} />
          <DraftNotice />
          {userMenu('right')}
        </div>
      </header>
      <BarSlot.Provider value={slot}>
        <main className={`page ${shown.current.from}`} key={at} data-title="Admin center">
          <Banners />
          <Page />
        </main>
      </BarSlot.Provider>
      <nav className="tabs" aria-label="Admin center">
        {/* Built like a trip's switcher, so every theme dresses it the same. It leads back out. */}
        <div className="side-only">
          <div className="pop switcher">
            <Link className="pop-button" to="/" title="Back to your trips">
              <Icon name="back" size={20} />
              <span>Admin center</span>
            </Link>
          </div>
        </div>
        {SECTIONS.map((s, i) => (
          <NavLink key={s.label} className="tab" to={s.path ? `/admin/${s.path}` : '/admin'} end>
            <Icon name={s.icon} />
            <span>{s.label}</span>
            {i === 1 && asking > 0 && (
              <b className="tab-count" aria-label={`${asking} waiting`}>
                {asking}
              </b>
            )}
          </NavLink>
        ))}
        <div className="side-only side-foot">
          <NetStatus className="up" />
          <NoticeBell email={account.email} className="up" />
          <DraftNotice className="up" />
          {userMenu('up')}
        </div>
      </nav>
    </div>
  );
}
