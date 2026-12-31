// Beside the account button: what waits for a word from you. Admins' changes to trips you run, and
// for admins, people asking to be let in. Like drafts, it waits there and never gets in the way.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../data/firebase.ts';
import { useAccount } from '../data/account.tsx';
import { dismissNotice, useNotices, type TripNotice } from '../data/notices.ts';
import { ROLES } from '../domain/types.ts';
import { Icon, Popover } from './bits.tsx';
import { ago } from './NetStatus.tsx';

const role = (id: string) => ROLES.find((r) => r.id === id)?.label.toLowerCase() ?? id;

function said(n: TripNotice) {
  const who = `${n.actor} (admin)`;
  switch (n.kind) {
    case 'joined':
      return `${who} added themselves to ${n.tripName} as ${role(n.role)}.`;
    case 'role':
      return `${who} changed their role in ${n.tripName} to ${role(n.role)}.`;
    case 'left':
      return `${who} left ${n.tripName}.`;
    case 'removed':
      return `${who} removed ${n.name} from the app, and so from ${n.tripName}.`;
  }
}

/** How many people are waiting for an admin to answer. */
export function useRequestCount() {
  const admin = !!useAccount()?.admin;
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!admin) return setCount(0);
    return onSnapshot(
      collection(db, 'requests'),
      (s) => setCount(s.docs.filter((d) => !d.data().declined).length),
      () => setCount(0),
    );
  }, [admin]);
  return count;
}

export function NoticeBell({ email, className = 'right' }: { email: string; className?: string }) {
  const notices = useNotices(email);
  const asking = useRequestCount();
  const navigate = useNavigate();
  const count = notices.length + (asking ? 1 : 0);
  if (!count) return null;
  const label = `${count} message${count === 1 ? '' : 's'}`;
  return (
    <Popover
      className={`drafts ${className}`}
      label={label}
      button={
        <>
          <Icon name="info" size={17} />
          <span>News</span>
          <b>{count}</b>
        </>
      }
    >
      <p className="net-head">
        <strong>Messages</strong>
      </p>
      <ul className="draft-list">
        {asking > 0 && (
          <li>
            <button type="button" className="draft-open" onClick={() => navigate('/admin?tab=requests')}>
              <i>
                <Icon name="people" size={18} />
              </i>
              <span>
                <b>{asking === 1 ? 'Someone asks for access' : `${asking} people ask for access`}</b>
                <small>Open the admin center</small>
              </span>
            </button>
          </li>
        )}
        {notices.map((n) => (
          <li key={`${n.tripId}/${n.id}`}>
            <button type="button" className="draft-open" onClick={() => navigate(`/t/${n.tripId}`)}>
              <i>
                <Icon name="people" size={18} />
              </i>
              <span>
                <b>{said(n)}</b>
                <small>{ago(n.at)}</small>
              </span>
            </button>
            {/* Dismissing one must not close the list of the others. */}
            <button
              type="button"
              className="draft-drop"
              aria-label="Dismiss"
              title="Dismiss"
              onClick={(e) => {
                e.stopPropagation();
                dismissNotice(n);
              }}
            >
              <Icon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </Popover>
  );
}
