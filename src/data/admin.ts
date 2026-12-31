// What admins do: decide who may use the app, and step into a trip. Every change is written together
// with its log entry, which the rules insist on; in a trip also with a message to those who run it.
import { collection, doc, getDoc, serverTimestamp, setDoc, writeBatch, type WriteBatch } from 'firebase/firestore';
import { auth, db } from './firebase.ts';
import { memberIdFor, revoke, setActor } from './actions.ts';
import { commit } from './commit.ts';
import { paused } from './settings.ts';
import { save } from './sync.ts';
import type { AppRole, Person } from '../domain/people.ts';
import type { Member, Role } from '../domain/types.ts';

/** What the signed-in admin is called. */
const myName = (email: string) => (auth.currentUser?.displayName || email.split('@')[0]).slice(0, 60);

type LogAction = 'invite' | 'role' | 'ban' | 'unban' | 'remove' | 'decline' | 'join' | 'leave' | 'trip-role' | 'trip-remove';

function change(by: string, target: string, action: LogAction, detail: string, write: (b: WriteBatch) => void) {
  const batch = writeBatch(db);
  const entry = doc(collection(db, 'accessLog'));
  write(batch);
  batch.set(entry, { action, target, detail, by, at: serverTimestamp() });
  batch.set(doc(db, 'appHead', 'log'), { id: entry.id });
  return commit(batch);
}

/** A setting of the whole app. The one change that maintenance lets through, or nothing could end it. */
export function changeSetting(by: string, part: 'public' | 'app', patch: Record<string, unknown>, said: string) {
  const batch = writeBatch(db);
  const entry = doc(collection(db, 'accessLog'));
  batch.set(doc(db, 'settings', part), patch, { merge: true });
  batch.set(entry, { action: 'setting', target: part, detail: said.slice(0, 200), by, at: serverTimestamp() });
  batch.set(doc(db, 'appHead', 'log'), { id: entry.id });
  return save(batch.commit(), 'The setting', said, 'gear');
}

const entry = (by: string, role: AppRole) => ({ role: role === 'collaborator' ? 'collaborator' : 'user', by, at: serverTimestamp() });

export const invite = (by: string, email: string, role: AppRole) =>
  save(
    change(by, email, 'invite', role, (b) => {
      b.set(doc(db, 'people', email), entry(by, role));
      if (role === 'admin') b.set(doc(db, 'admins', email), { by });
      b.delete(doc(db, 'requests', email));
    }),
    'The invitation',
    email,
    'people',
  );

export const setAppRole = (by: string, person: Person, role: AppRole) =>
  save(
    change(by, person.email, 'role', role, (b) => {
      b.set(doc(db, 'people', person.email), entry(by, role));
      if (role === 'admin') b.set(doc(db, 'admins', person.email), { by });
      else if (person.role === 'admin') b.delete(doc(db, 'admins', person.email));
    }),
    'The role',
    `${person.name}: ${role}`,
    'people',
  );

/** Ends all access at once and keeps everything. A blocked admin stops being one. */
export const block = (by: string, person: Person) =>
  save(
    change(by, person.email, 'ban', '', (b) => {
      b.set(doc(db, 'bans', person.email), { by, at: serverTimestamp() });
      if (person.role === 'admin') b.delete(doc(db, 'admins', person.email));
    }),
    'The block',
    person.name,
    'people',
  );

export const unblock = (by: string, person: Person) => save(change(by, person.email, 'unban', '', (b) => b.delete(doc(db, 'bans', person.email))), 'The unblocking', person.name, 'people');

export const decline = (by: string, email: string) => save(change(by, email, 'decline', '', (b) => b.update(doc(db, 'requests', email), { declined: true })), 'The answer', email, 'people');

/** Lets someone who was declined ask again. */
export const forgetRequest = (email: string) => save(commit(writeBatch(db).delete(doc(db, 'requests', email))), 'The request', email, 'people');

/* In a trip */

interface Me {
  email: string;
  /** Who the trip's history names: their member id there, or the id of their email before they join. */
  id: string;
}

/** An admin's change to a guest list: with its history entry, message to the organizers and log line, under one id. */
function stepIn(
  t: string,
  tripName: string,
  me: Me,
  about: { email: string; memberId: string; name: string },
  kind: 'joined' | 'role' | 'left' | 'removed',
  before: Role | null,
  after: Role | null,
  write: (b: WriteBatch) => void,
) {
  const batch = writeBatch(db);
  const id = doc(collection(db, 'trips', t, 'history')).id;
  const at = serverTimestamp();
  write(batch);
  batch.set(doc(db, 'trips', t, 'history', id), {
    kind: 'person',
    action: kind === 'joined' ? 'add' : kind === 'role' ? 'edit' : 'remove',
    target: about.memberId,
    label: about.name,
    before: before ? { role: before } : null,
    after: after ? { role: after, ...(kind === 'joined' ? { admin: true } : {}) } : null,
    by: me.id,
    at,
  });
  batch.set(doc(db, 'trips', t, 'audit', 'head'), { id });
  batch.set(doc(db, 'trips', t, 'notices', id), { kind, memberId: about.memberId, name: about.name, role: after ?? before ?? '', actor: myName(me.email), by: me.id, at, seen: [] });
  const action = { joined: 'join', role: 'trip-role', left: 'leave', removed: 'trip-remove' }[kind];
  batch.set(doc(db, 'accessLog', id), { action, target: about.email, detail: tripName.slice(0, 200), by: me.email, at });
  return commit(batch);
}

/** Adds the admin to a trip as its helper. Their earlier record there is brought back. */
export function joinTrip(t: string, tripName: string, email: string) {
  const name = myName(email);
  return save(
    (async () => {
      if ((await getDoc(doc(db, 'trips', t, 'access', email))).exists()) return;
      const own = await memberIdFor(email);
      const record = await getDoc(doc(db, 'trips', t, 'members', own));
      // Their id can belong to someone who now signs in with another address: then they get a new one.
      const memberId = record.exists() && !record.data().removed ? crypto.randomUUID() : own;
      const member = doc(db, 'trips', t, 'members', memberId);
      setActor(own);
      await stepIn(t, tripName, { email, id: own }, { email, memberId, name }, 'joined', null, 'helper', (b) => {
        b.set(doc(db, 'trips', t, 'access', email), { email, memberId, role: 'helper', tripId: t });
        if (record.exists() && memberId === own) b.update(member, { removed: false, role: 'helper', admin: true });
        else b.set(member, { name, role: 'helper', rsvp: 'none', joined: false, removed: false, admin: true });
      });
    })(),
    'Adding yourself',
    tripName,
    'people',
  );
}

export const changeOwnRole = (t: string, tripName: string, email: string, me: Member, role: Role) =>
  save(
    stepIn(t, tripName, { email, id: me.id }, { email, memberId: me.id, name: me.name }, 'role', me.role, role, (b) => {
      b.update(doc(db, 'trips', t, 'members', me.id), { role });
      b.update(doc(db, 'trips', t, 'access', email), { role });
    }),
    'Your role',
    role,
    'people',
  );

export const leaveTrip = (t: string, tripName: string, email: string, me: Member) =>
  save(
    stepIn(t, tripName, { email, id: me.id }, { email, memberId: me.id, name: me.name }, 'left', me.role, null, (b) => {
      b.update(doc(db, 'trips', t, 'members', me.id), { removed: true });
      b.delete(doc(db, 'trips', t, 'access', email));
    }),
    'Leaving',
    tripName,
    'people',
  );

/** A trip of a person being removed, and how the admin stands in it. */
export interface Seat {
  tripId: string;
  tripName: string;
  memberId: string;
  role: Role;
  /** The admin's own place there, if any. */
  mine?: { memberId: string; manages: boolean };
}

/**
 * Takes someone out of every trip and then out of the app. What they answered stays on record and is no
 * longer counted. Where the admin runs the trip it is an ordinary removal, elsewhere it is announced.
 */
export async function removePerson(by: string, person: Person, seats: Seat[]) {
  const own = await memberIdFor(by);
  for (const seat of seats) {
    const t = seat.tripId;
    // Keeps the trip in the admins' list even when nobody is left on it.
    if (!paused()) await setDoc(doc(db, 'directory', t), {}, { merge: true }).catch(() => {});
    let done: boolean;
    if (seat.mine?.manages) {
      setActor(seat.mine.memberId);
      const record = await getDoc(doc(db, 'trips', t, 'members', seat.memberId));
      done = await revoke(t, person.email, { id: seat.memberId, name: person.name, role: seat.role, ...record.data() } as Member);
    } else {
      const id = seat.mine?.memberId ?? own;
      setActor(id);
      done = await save(
        stepIn(t, seat.tripName, { email: by, id }, { email: person.email, memberId: seat.memberId, name: person.name.slice(0, 60) }, 'removed', seat.role, null, (b) => {
          b.delete(doc(db, 'trips', t, 'access', person.email));
          b.update(doc(db, 'trips', t, 'members', seat.memberId), { removed: true });
        }),
        'The removal',
        person.name,
        'people',
      );
    }
    // Leaving them in the app is better than losing track of a trip they are still on.
    if (!done) return false;
  }
  return save(
    change(by, person.email, 'remove', '', (b) => {
      for (const c of ['people', 'seen', 'requests']) b.delete(doc(db, c, person.email));
      if (person.role === 'admin') b.delete(doc(db, 'admins', person.email));
    }),
    'The removal',
    person.name,
    'people',
  );
}
