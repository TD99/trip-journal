// The small word beside a name that says what someone is in the app. Admins are marked for admins,
// collaborators for collaborators and admins; to everyone else they are simply people.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, onSnapshot, query, where, type Query } from 'firebase/firestore';
import { db } from './firebase.ts';
import { useAccount } from './account.tsx';
import { memberIdFor } from './actions.ts';

export type Mark = 'Admin' | 'Collaborator';
type Marks = Record<string, Mark>;

/** Who is on a list, by email and by the id they usually have in a trip. */
function useMarked(mark: Mark, make: (() => Query) | null) {
  const [marks, setMarks] = useState<Marks>({});
  useEffect(() => {
    if (!make) return setMarks({});
    return onSnapshot(
      make(),
      async (s) => {
        const emails = s.docs.map((d) => d.id);
        const ids = await Promise.all(emails.map(memberIdFor));
        setMarks(Object.fromEntries([...emails, ...ids].map((key) => [key, mark])));
      },
      () => setMarks({}),
    );
  }, [!make]); // eslint-disable-line react-hooks/exhaustive-deps
  return marks;
}

const Ctx = createContext<Marks>({});

export function MarksProvider({ children }: { children: ReactNode }) {
  const account = useAccount();
  const admins = useMarked('Admin', account?.admin ? () => collection(db, 'admins') : null);
  const collaborators = useMarked('Collaborator', account?.admin || account?.collaborator ? () => query(collection(db, 'people'), where('role', '==', 'collaborator')) : null);
  // An admin who was a collaborator before is an admin.
  return <Ctx.Provider value={{ ...collaborators, ...admins }}>{children}</Ctx.Provider>;
}

/** The mark for a member of a trip. Their email finds those whose id there is not the usual one. */
export function useMarks() {
  const marks = useContext(Ctx);
  return (memberId: string, email?: string): Mark | undefined => marks[memberId] ?? (email ? marks[email] : undefined);
}
