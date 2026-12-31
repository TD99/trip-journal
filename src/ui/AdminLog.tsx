// Who changed which access, in the same day-by-day ledger as a trip's history.
import { useState } from 'react';
import { collection, limit, orderBy, query, type Timestamp } from 'firebase/firestore';
import { db } from '../data/firebase.ts';
import { millis, useList, useSeen } from '../data/adminLists.ts';
import { Empty, Loading, roleName } from './AdminParts.tsx';
import { Avatar, Icon, type IconName } from './bits.tsx';
import { dayName, time } from './History.tsx';
import { PageHead } from './PageHead.tsx';

interface Entry {
  id: string;
  action: string;
  target: string;
  detail: string;
  by: string;
  at: Timestamp;
}

const KINDS = [
  { id: 'all', label: 'Everything' },
  { id: 'app', label: 'Access' },
  { id: 'trip', label: 'Trips' },
  { id: 'setting', label: 'Settings' },
];

const kindOf = (action: string) => (action === 'setting' ? 'setting' : ['join', 'leave', 'trip-role', 'trip-remove'].includes(action) ? 'trip' : 'app');

const DID: Record<string, { icon: IconName; said: (who: string, detail: string) => string }> = {
  invite: { icon: 'plus', said: (who, d) => `invited ${who} as ${roleName(d).toLowerCase()}` },
  role: { icon: 'gear', said: (who, d) => `made ${who} ${roleName(d).toLowerCase()}` },
  ban: { icon: 'x', said: (who) => `blocked ${who}` },
  unban: { icon: 'undo', said: (who) => `unblocked ${who}` },
  remove: { icon: 'out', said: (who) => `removed ${who} from the app` },
  decline: { icon: 'x', said: (who) => `declined ${who}’s request` },
  join: { icon: 'pin', said: (_, trip) => `added themselves to ${trip || 'a trip'}` },
  leave: { icon: 'pin', said: (_, trip) => `left ${trip || 'a trip'}` },
  'trip-role': { icon: 'pin', said: (_, trip) => `changed their own role in ${trip || 'a trip'}` },
  'trip-remove': { icon: 'pin', said: (who, trip) => `removed ${who} from ${trip || 'a trip'}` },
  setting: { icon: 'gear', said: (_, what) => what },
};

const STEP = 100;

export function AdminLog() {
  const [count, setCount] = useState(STEP);
  const [kind, setKind] = useState('all');
  const fresh = useList<Omit<Entry, 'id'>>(() => query(collection(db, 'accessLog'), orderBy('at', 'desc'), limit(count)), [count]);
  const seen = useSeen();
  const name = (email: string) => seen?.find((s) => s.id === email)?.name || email;
  const entries = (fresh ?? []).filter((e) => kind === 'all' || kindOf(e.action) === kind);
  const now = Date.now();
  const days = [...new Set(entries.map((e) => dayName(millis(e.at), now)))];
  return (
    <div className="stack">
      <PageHead title="Log" />
      <div className="chips scroll" role="group" aria-label="Kind of change">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      {!fresh || !seen ? (
        <Loading />
      ) : entries.length ? (
        days.map((day) => (
          <section key={day} className="stack tight">
            <h3 className="log-day">{day}</h3>
            <ol className="log">
              {entries
                .filter((e) => dayName(millis(e.at), now) === day)
                .map((e) => (
                  <li key={e.id}>
                    <Avatar name={name(e.by)} size={32} />
                    <div className="log-head">
                      <span className="log-text">
                        <strong>{name(e.by)}</strong> {DID[e.action]?.said(name(e.target), e.detail) ?? e.action}
                        <span className="log-meta">
                          <Icon name={DID[e.action]?.icon ?? 'history'} size={14} />
                          {time(millis(e.at))}
                        </span>
                      </span>
                    </div>
                  </li>
                ))}
            </ol>
          </section>
        ))
      ) : (
        <Empty title="Nothing yet">Changes to who may do what, and to the settings, show here. Nobody can edit or delete them.</Empty>
      )}
      {fresh && fresh.length >= count && (
        <button type="button" className="btn quiet" onClick={() => setCount(count + STEP)}>
          Show older changes
        </button>
      )}
    </div>
  );
}
