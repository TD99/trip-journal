import { collection, type Timestamp } from 'firebase/firestore';
import { db } from '../data/firebase.ts';
import { useAccount } from '../data/account.tsx';
import { decline, forgetRequest, invite } from '../data/admin.ts';
import { millis, useList } from '../data/adminLists.ts';
import { Empty, Loading } from './AdminParts.tsx';
import { Avatar } from './bits.tsx';
import { ago } from './NetStatus.tsx';
import { PageHead } from './PageHead.tsx';

interface Request {
  id: string;
  name: string;
  at: Timestamp;
  declined: boolean;
}

export function AdminRequests() {
  const list = useList<Omit<Request, 'id'>>(() => collection(db, 'requests'));
  const sorted = [...(list ?? [])].sort((a, b) => millis(b.at) - millis(a.at));
  const waiting = sorted.filter((r) => !r.declined);
  const declined = sorted.filter((r) => r.declined);
  return (
    <div className="stack">
      <PageHead title="Requests" />
      {!list ? (
        <Loading />
      ) : (
        <>
          {waiting.length ? <Asking requests={waiting} /> : <Empty title="No one is waiting">Someone who signs in without an invitation can ask here.</Empty>}
          {declined.length > 0 && (
            <section className="stack tight">
              <h2>Declined</h2>
              <Asking requests={declined} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Asking({ requests }: { requests: Request[] }) {
  const me = useAccount()!.email;
  return (
    <ul className="asking">
      {requests.map((r) => (
        <li key={r.id} className="panel stack tight">
          <div className="who-head">
            <Avatar name={r.name} size={44} />
            <span>
              <strong>{r.name}</strong>
              <span className="small soft">{r.id}</span>
              <span className="small soft">Asked {ago(millis(r.at))}</span>
            </span>
          </div>
          <div className="two-up">
            {r.declined ? (
              <button type="button" className="btn quiet small" onClick={() => forgetRequest(r.id)}>
                Forget
              </button>
            ) : (
              <button type="button" className="btn quiet small" onClick={() => decline(me, r.id)}>
                Decline
              </button>
            )}
            <button type="button" className="btn solid small" onClick={() => invite(me, r.id, 'user')}>
              Let in
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
