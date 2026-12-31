// The settings of the whole app: who reads and changes them, and what each one makes the rules refuse.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const id = (email: string) => createHash('sha256').update(email).digest('hex');
const ADA = 'ada@example.com'; // an admin
const COL = 'col@example.com'; // a collaborator
const ANA = 'ana@example.com'; // organizer of the trip
const EVE = 'eve@example.com'; // a stranger
const BAD = 'bad@example.com'; // blocked

let env: RulesTestEnvironment;
const clients = new Map<string, Firestore>();
const as = (email: string) => {
  const db = clients.get(email) ?? (env.authenticatedContext(email.split('@')[0], { email, email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore() as unknown as Firestore);
  clients.set(email, db);
  return db;
};
const signedOut = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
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
  env = await initializeTestEnvironment({ projectId: 'demo-journal', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'admins', ADA), {});
    await setDoc(doc(db, 'people', COL), { role: 'collaborator' });
    await setDoc(doc(db, 'bans', BAD), {});
    await setDoc(doc(db, 'trips/alps'), trip('seed'));
    await setDoc(doc(db, 'trips/alps/access', ANA), { email: ANA, tripId: 'alps', role: 'organizer', memberId: id(ANA) });
    await setDoc(doc(db, 'trips/alps/members', id(ANA)), { name: 'Ana', role: 'organizer', rsvp: 'none', joined: false, removed: false });
  });
});

let serial = 0;
/** A change of settings the way the app sends it: with its line in the log. */
function change(by: string, part: string, patch: Record<string, unknown>, logged = true) {
  const db = as(by);
  const batch = writeBatch(db);
  const h = `c${++serial}`;
  batch.set(doc(db, 'settings', part), patch, { merge: true });
  if (logged) {
    batch.set(doc(db, 'accessLog', h), { action: 'setting', target: part, detail: 'x', by, at: serverTimestamp() });
    batch.set(doc(db, 'appHead/log'), { id: h });
  }
  return batch.commit();
}
const set = (part: string, data: Record<string, unknown>) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'settings', part), data));

function found(by: string, t: string) {
  const db = as(by);
  const batch = writeBatch(db);
  const h = `f${++serial}`;
  batch.set(doc(db, 'trips', t), trip(by.split('@')[0]));
  batch.set(doc(db, 'trips', t, 'access', by), { email: by, tripId: t, role: 'organizer', memberId: id(by) });
  batch.set(doc(db, 'trips', t, 'members', id(by)), { name: 'Me', role: 'organizer', rsvp: 'none', joined: false, removed: false });
  batch.set(doc(db, 'trips', t, 'history', h), { kind: 'trip', action: 'add', target: '', label: 'Alps', before: null, after: null, by: id(by), at: serverTimestamp() });
  batch.set(doc(db, 'trips', t, 'audit', 'head'), { id: h });
  return batch.commit();
}

describe('settings', () => {
  it('shows the public part to anyone, and the rest to those signed in and not blocked', async () => {
    await assertSucceeds(getDoc(doc(signedOut(), 'settings/public')));
    await assertFails(getDoc(doc(signedOut(), 'settings/app')));
    await assertSucceeds(getDoc(doc(as(ANA), 'settings/app')));
    await assertFails(getDoc(doc(as(BAD), 'settings/app')));
  });
  it('are changed by admins alone, always with a line in the log, and never deleted', async () => {
    for (const who of [ANA, COL, EVE]) await assertFails(change(who, 'public', { updates: 'ask' }));
    await assertFails(change(ADA, 'public', { updates: 'ask' }, false));
    await assertSucceeds(change(ADA, 'public', { updates: 'ask' }));
    await assertSucceeds(change(ADA, 'app', { announcement: { text: 'Hello', until: '2027-01-05' } }));
    await assertSucceeds(change(ADA, 'app', { announcement: null }));
    await assertFails(deleteDoc(doc(as(ADA), 'settings/public')));
  });
  it('refuse values that make no sense', async () => {
    for (const [part, patch] of [
      ['public', { updates: 'never' }],
      ['public', { minVersion: 'latest' }],
      ['public', { requests: 'no' }],
      ['public', { extra: true }],
      ['app', { maintenance: 'yes' }],
      ['app', { createTrips: 'everyone' }],
      ['app', { announcement: { text: '', until: '2027-01-05' } }],
      ['app', { announcement: { text: 'x'.repeat(201), until: '2027-01-05' } }],
      ['app', { announcement: { text: 'Hi', until: 'soon' } }],
      ['other', { maintenance: true }],
    ] as const)
      await assertFails(change(ADA, part, patch));
  });
});

describe('maintenance', () => {
  it('leaves everything readable and stops every change, an admin’s too', async () => {
    await assertSucceeds(change(ADA, 'app', { maintenance: true }));
    await assertSucceeds(getDoc(doc(as(ANA), 'trips/alps')));
    await assertFails(updateDoc(doc(as(ANA), 'trips/alps/members', id(ANA)), { rsvp: 'coming' }));
    await assertFails(setDoc(doc(as(ANA), 'trips/alps/availability', id(ANA)), { days: {} }));
    await assertFails(setDoc(doc(as(ANA), 'trips/alps/notes/n'), { memberId: id(ANA), target: 'trip', text: 'hi' }));
    await assertFails(found(ADA, 'peru'));
    await assertFails(setDoc(doc(as(EVE), 'requests', EVE), { name: 'Eve', at: serverTimestamp(), declined: false }));
    await assertFails(setDoc(doc(as(ANA), 'seen', ANA), { name: 'Ana', at: serverTimestamp() }));
  });
  it('can be ended by an admin, and only by an admin', async () => {
    await set('app', { maintenance: true });
    await assertFails(change(ANA, 'app', { maintenance: false }));
    await assertSucceeds(change(ADA, 'app', { maintenance: false }));
    await assertSucceeds(updateDoc(doc(as(ANA), 'trips/alps/members', id(ANA)), { rsvp: 'coming' }));
  });
});

describe('access settings', () => {
  it('can stop strangers asking to join', async () => {
    const ask = () => setDoc(doc(as(EVE), 'requests', EVE), { name: 'Eve', at: serverTimestamp(), declined: false });
    await set('public', { requests: false });
    await assertFails(ask());
    await set('public', { requests: true });
    await assertSucceeds(ask());
  });
  it('can keep starting trips to admins', async () => {
    await set('app', { createTrips: 'admins' });
    await assertFails(found(COL, 'peru'));
    await assertSucceeds(found(ADA, 'chile'));
    await set('app', { createTrips: 'collaborators' });
    await assertSucceeds(found(COL, 'peru'));
  });
});
