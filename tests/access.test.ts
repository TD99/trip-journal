// Who may use the app and what an admin may do to a trip. The trip's own roles are in rules.test.ts.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore, type WriteBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { withPermanentAdmins } from '../scripts/permanent-admins.ts';

const id = (email: string) => createHash('sha256').update(email).digest('hex');
const ROOT = 'root@example.com'; // named in the deployment
const ADA = 'ada@example.com'; // an ordinary admin
const COL = 'col@example.com'; // a collaborator
const ANA = 'ana@example.com'; // organizer of the trip
const BEN = 'ben@example.com'; // editor of the trip
const HAL = 'hal@example.com'; // helper of the trip
const EVE = 'eve@example.com'; // a stranger

let env: RulesTestEnvironment;
const clients = new Map<string, Firestore>();
const as = (email: string) => {
  const db = clients.get(email) ?? (env.authenticatedContext(email.split('@')[0], { email, email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore() as unknown as Firestore);
  clients.set(email, db);
  return db;
};
const member = (name: string, role: string) => ({ name, role, rsvp: 'none', joined: false, removed: false });
const access = (email: string, role: string, memberId = id(email)) => ({ email, tripId: 'alps', role, memberId });
const trip = (createdBy: string) => ({
  name: 'Alps',
  description: '',
  countries: [],
  timezone: 'Europe/Zurich',
  cover: { image: '', credit: '', creditUrl: '', accent: '#000' },
  windowStart: '2027-08-22',
  windowEnd: '2027-09-19',
  confirmedStart: null,
  confirmedEnd: null,
  route: [],
  createdBy,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-journal', firestore: { rules: withPermanentAdmins(readFileSync('firestore.rules', 'utf8'), ROOT) } });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'admins', ADA), {});
    await setDoc(doc(db, 'people', COL), { role: 'collaborator' });
    await setDoc(doc(db, 'trips/alps'), trip('seed'));
    for (const [email, role] of [
      [ANA, 'organizer'],
      [BEN, 'editor'],
      [HAL, 'helper'],
    ]) {
      await setDoc(doc(db, 'trips/alps/access', email), access(email, role));
      await setDoc(doc(db, 'trips/alps/members', id(email)), member(email, role));
    }
    await setDoc(doc(db, 'trips/alps/ideas/x'), { status: 'published', version: 1 });
  });
});

/* The app */

let serial = 0;
/** A change to someone's access, the way the app sends it: with its line in the log. */
function appChange(by: string, target: string, action: string, write: (b: WriteBatch, db: Firestore) => void) {
  const db = as(by);
  const batch = writeBatch(db);
  const h = `a${++serial}`;
  write(batch, db);
  batch.set(doc(db, 'accessLog', h), { action, target, detail: '', by, at: serverTimestamp() });
  batch.set(doc(db, 'appHead/log'), { id: h });
  return batch.commit();
}
const block = (by: string, target: string) => appChange(by, target, 'ban', (b, db) => b.set(doc(db, 'bans', target), { by, at: 0 }));
const makeAdmin = (by: string, target: string) => appChange(by, target, 'role', (b, db) => b.set(doc(db, 'admins', target), { by }));
const demote = (by: string, target: string) => appChange(by, target, 'role', (b, db) => b.delete(doc(db, 'admins', target)));

describe('admins', () => {
  it('are made and unmade by admins, with a line in the log', async () => {
    await assertFails(setDoc(doc(as(ADA), 'admins', EVE), { by: ADA }));
    await assertSucceeds(makeAdmin(ADA, EVE));
    await assertSucceeds(demote(ADA, EVE));
    for (const who of [ANA, COL, EVE]) await assertFails(makeAdmin(who, who));
  });
  it('cannot drop their own role, so one always remains', async () => {
    await assertFails(demote(ADA, ADA));
    await assertFails(block(ADA, ADA));
    await assertSucceeds(makeAdmin(ADA, EVE));
    await assertSucceeds(demote(EVE, ADA));
    await assertFails(demote(ADA, EVE));
  });
  it('named in the deployment can never be demoted, blocked or removed', async () => {
    await assertSucceeds(getDocs(collection(as(ROOT), 'admins')));
    await assertFails(demote(ADA, ROOT));
    await assertFails(block(ADA, ROOT));
    await assertFails(appChange(ADA, ROOT, 'remove', (b, db) => b.delete(doc(db, 'people', ROOT))));
    // Even a block written past the rules does not take.
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'bans', ROOT), {}));
    await assertSucceeds(getDocs(collection(as(ROOT), 'admins')));
  });
  it('lets only a permanent admin learn and say that they are one', async () => {
    await assertSucceeds(getDoc(doc(as(ROOT), 'permanent', ROOT)));
    await assertFails(getDoc(doc(as(ADA), 'permanent', ADA)));
    await assertFails(getDoc(doc(as(ADA), 'permanent', ROOT)));
    await assertSucceeds(setDoc(doc(as(ROOT), 'admins', ROOT), { permanent: true }));
    await assertFails(setDoc(doc(as(ADA), 'admins', ADA), { permanent: true }));
  });
});

describe('the app’s people', () => {
  it('are managed by admins only', async () => {
    const invite = (by: string) => appChange(by, EVE, 'invite', (b, db) => b.set(doc(db, 'people', EVE), { role: 'user', by, at: 0 }));
    for (const who of [ANA, COL, EVE]) await assertFails(invite(who));
    await assertSucceeds(invite(ADA));
    await assertSucceeds(getDocs(collection(as(ADA), 'people')));
    await assertFails(getDocs(collection(as(COL), 'people')));
    await assertFails(setDoc(doc(as(ADA), 'people', BEN), { role: 'user' })); // not logged
  });
  it('tells collaborators who the other collaborators are, and no one else', async () => {
    const others = (who: string) => getDocs(query(collection(as(who), 'people'), where('role', '==', 'collaborator')));
    await assertSucceeds(others(COL));
    await assertSucceeds(others(ADA));
    for (const who of [ANA, BEN, EVE]) await assertFails(others(who));
    await assertFails(getDocs(collection(as(COL), 'people')));
    for (const who of [COL, ANA]) await assertFails(getDocs(collection(as(who), 'admins')));
  });
  it('keeps the log for admins and never lets it change', async () => {
    await assertSucceeds(makeAdmin(ADA, EVE));
    const entry = doc(as(ADA), 'accessLog', `a${serial}`);
    await assertSucceeds(getDoc(entry));
    await assertFails(getDocs(collection(as(ANA), 'accessLog')));
    await assertFails(updateDoc(entry, { detail: 'nothing' }));
    await assertFails(deleteDoc(entry));
  });
  it('lets a blocked person do nothing but see that they are blocked', async () => {
    await assertSucceeds(getDoc(doc(as(BEN), 'trips/alps')));
    await assertSucceeds(block(ADA, BEN));
    await assertFails(getDoc(doc(as(BEN), 'trips/alps')));
    await assertFails(getDocs(collection(as(BEN), 'trips/alps/members')));
    await assertFails(setDoc(doc(as(BEN), 'trips/alps/availability', id(BEN)), { days: {} }));
    await assertFails(setDoc(doc(as(BEN), 'requests', BEN), { name: 'Ben', at: serverTimestamp(), declined: false }));
    await assertSucceeds(getDoc(doc(as(BEN), 'bans', BEN)));
    await assertSucceeds(appChange(ADA, BEN, 'unban', (b, db) => b.delete(doc(db, 'bans', BEN))));
    await assertSucceeds(getDoc(doc(as(BEN), 'trips/alps')));
  });
  it('keeps a blocked address off guest lists', async () => {
    await assertSucceeds(block(ADA, EVE));
    const db = as(ANA);
    const batch = writeBatch(db);
    batch.set(doc(db, 'trips/alps/members', id(EVE)), member('Eve', 'editor'));
    batch.set(doc(db, 'trips/alps/access', EVE), access(EVE, 'editor'));
    batch.set(doc(db, 'trips/alps/history/ban1'), { kind: 'person', action: 'add', target: id(EVE), label: 'Eve', before: null, after: null, by: id(ANA), at: serverTimestamp() });
    batch.set(doc(db, 'trips/alps/audit/head'), { id: 'ban1' });
    await assertFails(batch.commit());
  });
  it('lets a stranger ask to be let in, once', async () => {
    const ask = () => setDoc(doc(as(EVE), 'requests', EVE), { name: 'Eve', at: serverTimestamp(), declined: false });
    await assertFails(setDoc(doc(as(EVE), 'requests', ANA), { name: 'Eve', at: serverTimestamp(), declined: false }));
    await assertSucceeds(ask());
    await assertFails(getDocs(collection(as(ANA), 'requests')));
    await assertSucceeds(appChange(ADA, EVE, 'decline', (b, db) => b.update(doc(db, 'requests', EVE), { declined: true })));
    await assertFails(ask());
    await assertSucceeds(deleteDoc(doc(as(ADA), 'requests', EVE)));
    await assertSucceeds(ask());
  });
  it('lets people note that they were here, and only admins see it', async () => {
    await assertSucceeds(setDoc(doc(as(BEN), 'seen', BEN), { name: 'Ben', at: serverTimestamp() }));
    await assertFails(setDoc(doc(as(BEN), 'seen', ANA), { name: 'Ana', at: serverTimestamp() }));
    await assertFails(getDocs(collection(as(ANA), 'seen')));
    await assertSucceeds(getDocs(collection(as(ADA), 'seen')));
  });
});

describe('creating trips', () => {
  const found = (by: string, t: string) => {
    const db = as(by);
    const batch = writeBatch(db);
    const h = `f${++serial}`;
    batch.set(doc(db, 'trips', t), trip(by.split('@')[0]));
    batch.set(doc(db, 'trips', t, 'access', by), { ...access(by, 'organizer'), tripId: t });
    batch.set(doc(db, 'trips', t, 'members', id(by)), member('Me', 'organizer'));
    batch.set(doc(db, 'trips', t, 'history', h), { kind: 'trip', action: 'add', target: '', label: 'Alps', before: null, after: null, by: id(by), at: serverTimestamp() });
    batch.set(doc(db, 'trips', t, 'audit', 'head'), { id: h });
    return batch.commit();
  };
  it('is for admins and collaborators', async () => {
    for (const who of [ANA, BEN, EVE]) await assertFails(found(who, 'peru'));
    await assertSucceeds(found(COL, 'peru'));
    await assertSucceeds(found(ADA, 'chile'));
    await assertSucceeds(found(ROOT, 'cuba'));
  });
  it('does not let a collaborator take over a trip that exists', async () => {
    await assertFails(found(COL, 'alps'));
  });
});

/* Admins and trips */

type Over = { notice?: boolean; history?: boolean; log?: boolean };
/** What the app sends when an admin steps into a trip: the change, its history entry, the message and the log line, under one id. */
function stepIn(by: string, kind: string, about: string, write: (b: WriteBatch, db: Firestore) => void, over: Over = {}, signed = id(by)) {
  const db = as(by);
  const batch = writeBatch(db);
  const h = `s${++serial}`;
  write(batch, db);
  if (over.history !== false) {
    batch.set(doc(db, 'trips/alps/history', h), { kind: 'person', action: 'edit', target: about, label: '', before: null, after: null, by: signed, at: serverTimestamp() });
    batch.set(doc(db, 'trips/alps/audit/head'), { id: h });
  }
  if (over.notice !== false) batch.set(doc(db, 'trips/alps/notices', h), { kind, memberId: about, name: 'Ada', role: 'helper', actor: 'Ada', by: signed, at: serverTimestamp(), seen: [] });
  if (over.log !== false) batch.set(doc(db, 'accessLog', h), { action: 'join', target: by, detail: 'Alps', by, at: serverTimestamp() });
  return batch.commit();
}
const join = (who: string, role = 'helper', over: Over = {}) =>
  stepIn(
    who,
    'joined',
    id(who),
    (b, db) => {
      b.set(doc(db, 'trips/alps/members', id(who)), { ...member('Ada', role), admin: true });
      b.set(doc(db, 'trips/alps/access', who), access(who, role));
    },
    over,
  );
const ownRole = (who: string, role: string, over: Over = {}) =>
  stepIn(
    who,
    'role',
    id(who),
    (b, db) => {
      b.update(doc(db, 'trips/alps/members', id(who)), { role });
      b.update(doc(db, 'trips/alps/access', who), { role });
    },
    over,
  );
const leave = (who: string, over: Over = {}) =>
  stepIn(
    who,
    'left',
    id(who),
    (b, db) => {
      b.update(doc(db, 'trips/alps/members', id(who)), { removed: true });
      b.delete(doc(db, 'trips/alps/access', who));
    },
    over,
  );

describe('admins and trips', () => {
  it('see no trip they are not on, only the guest lists and the directory', async () => {
    for (const who of [ADA, ROOT]) {
      await assertFails(getDoc(doc(as(who), 'trips/alps')));
      await assertFails(getDocs(collection(as(who), 'trips')));
      for (const part of ['members', 'ideas', 'notes', 'history', 'availability', 'ballots', 'planning', 'notices']) await assertFails(getDocs(collection(as(who), 'trips/alps', part)));
      await assertSucceeds(getDocs(collectionGroup(as(who), 'access')));
      await assertSucceeds(getDocs(collection(as(who), 'directory')));
    }
    await assertFails(getDocs(collectionGroup(as(ANA), 'access')));
  });
  it('change nothing in it from outside', async () => {
    const db = as(ADA);
    await assertFails(stepIn(ADA, 'role', id(BEN), (b) => b.update(doc(db, 'trips/alps/members', id(BEN)), { role: 'viewer' })));
    await assertFails(stepIn(ADA, 'joined', id(EVE), (b) => b.set(doc(db, 'trips/alps/access', EVE), access(EVE, 'organizer', id(ANA)))));
    await assertFails(updateDoc(doc(db, 'trips/alps'), { name: 'Mine' }));
  });
  it('join as helper only, and never without the history entry, message and log line', async () => {
    await assertFails(join(ADA, 'organizer'));
    for (const over of [{ notice: false }, { history: false }, { log: false }]) await assertFails(join(ADA, 'helper', over));
    for (const who of [EVE, COL]) await assertFails(join(who));
    await assertSucceeds(join(ADA));
    await assertSucceeds(getDoc(doc(as(ADA), 'trips/alps')));
  });
  it('then switch to any role, leave and come back, announced each time', async () => {
    await assertSucceeds(join(ADA));
    await assertFails(ownRole(ADA, 'organizer', { notice: false }));
    await assertSucceeds(ownRole(ADA, 'viewer'));
    await assertSucceeds(ownRole(ADA, 'organizer'));
    await assertFails(leave(ADA, { notice: false }));
    await assertSucceeds(leave(ADA));
    await assertFails(getDoc(doc(as(ADA), 'trips/alps')));
    await assertSucceeds(getDoc(doc(as(ADA), 'trips/alps/members', id(ADA))));
    await assertSucceeds(
      stepIn(ADA, 'joined', id(ADA), (b, db) => {
        b.update(doc(db, 'trips/alps/members', id(ADA)), { removed: false, role: 'helper', admin: true });
        b.set(doc(db, 'trips/alps/access', ADA), access(ADA, 'helper'));
      }),
    );
  });
  it('can take someone out of a trip when removing them from the app, announced', async () => {
    const remove = (over: Over = {}) =>
      stepIn(
        ADA,
        'removed',
        id(BEN),
        (b, db) => {
          b.update(doc(db, 'trips/alps/members', id(BEN)), { removed: true });
          b.delete(doc(db, 'trips/alps/access', BEN));
        },
        over,
      );
    await assertFails(remove({ notice: false }));
    await assertSucceeds(remove());
  });
  it('shows the message to those who manage the trip, and lets each dismiss it for themselves', async () => {
    await assertSucceeds(join(ADA));
    const notice = `trips/alps/notices/s${serial}`;
    await assertFails(getDoc(doc(as(BEN), notice)));
    await assertFails(updateDoc(doc(as(ANA), notice), { seen: [id(HAL)] }));
    await assertFails(updateDoc(doc(as(ANA), notice), { name: 'Nobody' }));
    await assertSucceeds(updateDoc(doc(as(ANA), notice), { seen: [id(ANA)] }));
    await assertSucceeds(updateDoc(doc(as(HAL), notice), { seen: [id(ANA), id(HAL)] }));
    await assertFails(deleteDoc(doc(as(ADA), notice)));
  });
});

describe('helpers', () => {
  it('manage the trip like an organizer', async () => {
    const db = as(HAL);
    await assertSucceeds(getDocs(collection(db, 'trips/alps/access')));
    const batch = writeBatch(db);
    batch.update(doc(db, 'trips/alps'), { name: 'Alpen' });
    batch.set(doc(db, 'trips/alps/history/hal1'), { kind: 'trip', action: 'edit', target: '', label: '', before: null, after: null, by: id(HAL), at: serverTimestamp() });
    batch.set(doc(db, 'trips/alps/audit/head'), { id: 'hal1' });
    await assertSucceeds(batch.commit());
  });
  it('do not answer, mark days or vote', async () => {
    const db = as(HAL);
    await assertFails(updateDoc(doc(db, 'trips/alps/members', id(HAL)), { rsvp: 'coming' }));
    await assertFails(setDoc(doc(db, 'trips/alps/availability', id(HAL)), { days: { '2027-08-22': 'yes' } }));
    await assertFails(setDoc(doc(db, 'trips/alps/ballots', id(HAL)), { votes: { x: { c: 'yes', v: 1, t: serverTimestamp() } }, last: 'x' }));
    await assertSucceeds(updateDoc(doc(db, 'trips/alps/members', id(HAL)), { joined: true }));
  });
});

describe('the directory', () => {
  const entry = { name: 'Alps', organizers: ['Ana'], people: 3, activeAt: 1, deleted: false };
  it('is written by those who manage the trip, and its activity by anyone on it', async () => {
    await assertFails(setDoc(doc(as(BEN), 'directory/alps'), entry));
    await assertFails(setDoc(doc(as(ADA), 'directory/alps'), entry));
    await assertSucceeds(setDoc(doc(as(ANA), 'directory/alps'), entry));
    await assertSucceeds(updateDoc(doc(as(BEN), 'directory/alps'), { activeAt: 2 }));
    await assertFails(updateDoc(doc(as(BEN), 'directory/alps'), { name: 'Mine' }));
    await assertFails(getDoc(doc(as(EVE), 'directory/alps')));
  });
});
