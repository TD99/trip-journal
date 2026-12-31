// What someone sees who is signed in but may not use the app.
import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, signOut } from '../data/firebase.ts';
import { save } from '../data/sync.ts';

export function Blocked({ email }: { email: string }) {
  return (
    <main className="page empty">
      <h1>Access blocked</h1>
      <p>An admin has blocked {email}. Your trips are not deleted.</p>
      <button type="button" className="btn" onClick={signOut}>
        Sign out
      </button>
    </main>
  );
}

export function NotInvited({ email, name }: { email: string; name: string }) {
  const [request, setRequest] = useState<{ declined: boolean } | null | undefined>(undefined);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'requests', email),
        (s) => setRequest(s.exists() ? (s.data() as { declined: boolean }) : null),
        () => setRequest(null),
      ),
    [email],
  );
  const ask = () => save(setDoc(doc(db, 'requests', email), { name: name.slice(0, 80), at: serverTimestamp(), declined: false }), 'Your request', email, 'people');
  return (
    <main className="page empty">
      <h1>You’re not invited yet</h1>
      <p>{email} may not use this app. If someone invited another address of yours, sign in with that one.</p>
      {request === null && (
        <button type="button" className="btn solid" onClick={ask}>
          Ask for access
        </button>
      )}
      {request && <p role="status">{request.declined ? 'Your request was declined.' : 'Request sent. This page opens by itself once an admin lets you in.'}</p>}
      <button type="button" className="btn quiet" onClick={signOut}>
        Sign out
      </button>
    </main>
  );
}
