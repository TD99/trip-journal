import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../data/firebase.ts';
import { useAccount } from '../data/account.tsx';
import { changeOwnRole, joinTrip, leaveTrip } from '../data/admin.ts';
import { useDirectoryList, useGuestLists } from '../data/adminLists.ts';
import { ask } from '../data/ask.ts';
import { reportError } from '../data/sync.ts';
import { listTrips, type TripRow } from '../domain/people.ts';
import { manages, ROLES, type Access, type Member, type Role } from '../domain/types.ts';
import { Empty, Loading, RolePick } from './AdminParts.tsx';
import { Icon, Modal } from './bits.tsx';
import { WindowGuard } from './Guard.tsx';
import { ago } from './NetStatus.tsx';
import { PageHead } from './PageHead.tsx';
import { useSheet } from './useSheet.ts';

const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export function AdminTrips() {
  const me = useAccount()!.email;
  const directory = useDirectoryList();
  const access = useGuestLists();
  const { sheet, who, hide } = useSheet();
  const trips = directory && access ? listTrips(directory, access) : null;
  const open = trips?.find((t) => t.id === who);
  return (
    <div className="stack">
      <PageHead title="Trips" />
      {sheet === 'trip' && open && access && (
        <WindowGuard part="a trip in the admin center" onClose={hide}>
          <TripSheet me={me} trip={open} guests={access.filter((a) => a.tripId === open.id)} onClose={hide} />
        </WindowGuard>
      )}
      {!trips ? (
        <Loading />
      ) : trips.length ? (
        <ul className="panel rows">
          {trips.map((t) => (
            <li key={t.id}>
              <Link to="?sheet=trip" state={{ opened: 'trip', who: t.id }}>
                <span className="row-icon">
                  <Icon name="pin" size={22} />
                </span>
                <span className="body">
                  <strong>{t.name}</strong>
                  <span className="small soft">{t.organizers.join(', ') || 'No organizer'}</span>
                  <span className="small soft">
                    {count(t.people)}
                    {t.activeAt > 0 && ` · active ${ago(t.activeAt)}`}
                  </span>
                </span>
                {t.deleted ? <span className="tag bad">Deleted</span> : access!.some((a) => a.tripId === t.id && a.email === me) && <span className="tag good">You’re on it</span>}
                <span className="go">
                  <Icon name="right" size={18} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No trips yet">Every trip shows here once it has been started.</Empty>
      )}
    </div>
  );
}

/** One trip: what an admin may know about it, and their own place there. */
function TripSheet({ me, trip, guests, onClose }: { me: string; trip: TripRow; guests: Access[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const mine = guests.find((a) => a.email === me);
  const onlyOne = !!mine && manages(mine.role) && guests.filter((a) => manages(a.role)).length === 1;
  const needed = () => reportError('Make someone else organizer or helper first: a trip needs one.');
  const record = async () => ({ ...(await getDoc(doc(db, 'trips', trip.id, 'members', mine!.memberId))).data(), id: mine!.memberId }) as Member;
  const join = async () => {
    setBusy(true);
    if (await joinTrip(trip.id, trip.name, me)) navigate(`/t/${trip.id}`);
    else setBusy(false);
  };
  const change = async (role: Role) => {
    if (onlyOne && !manages(role)) return needed();
    void changeOwnRole(trip.id, trip.name, me, await record(), role);
  };
  const leave = async () => {
    if (onlyOne) return needed();
    if (!(await ask({ title: `Leave ${trip.name}?`, text: 'The organizers are told. You can add yourself again.', yes: 'Leave', danger: true }))) return;
    void leaveTrip(trip.id, trip.name, me, await record());
  };
  return (
    <Modal
      label={trip.name}
      onClose={onClose}
      footer={
        mine ? (
          <div className="two-up">
            <button type="button" className="btn danger" onClick={leave}>
              Leave
            </button>
            <Link className="btn solid" to={`/t/${trip.id}`}>
              Open trip
            </Link>
          </div>
        ) : (
          <button type="button" className="btn solid block" disabled={busy} onClick={join}>
            {busy ? 'Adding…' : 'Add me as helper'}
          </button>
        )
      }
    >
      <h2>{trip.name}</h2>
      <dl className="detail-list">
        <div>
          <dt>Run by</dt>
          <dd>{trip.organizers.join(', ') || 'No one'}</dd>
        </div>
        <div>
          <dt>People</dt>
          <dd>{trip.people}</dd>
        </div>
        <div>
          <dt>Last activity</dt>
          <dd>{trip.activeAt > 0 ? ago(trip.activeAt) : 'Not known yet'}</dd>
        </div>
      </dl>
      {mine ? (
        <RolePick legend="Your role in this trip" options={ROLES} value={mine.role} onPick={change} />
      ) : (
        <div className="notice">
          <p>You cannot see inside until you are on it. Adding yourself is told to its organizers and written to its history.</p>
        </div>
      )}
    </Modal>
  );
}
