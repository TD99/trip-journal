import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const id = (email: string) => createHash('sha256').update(email).digest('hex');
const ANA = 'ana@example.com',
  BEN = 'ben@example.com',
  EVE = 'eve@example.com',
  OTTO = 'otto@example.com';
const VERA = 'vera@example.com',
  ROOT = 'root@example.com';

/** One instance per identity, so that a batch and the references in it always belong together. */
const clients = new Map<string, Firestore>();
const as = (email: string, extra: Record<string, unknown> = {}) => {
  const key = email + JSON.stringify(extra);
  const db =
    clients.get(key) ??
    (env
      .authenticatedContext(email.split('@')[0], {
        email,
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' },
        ...extra,
      })
      .firestore() as unknown as Firestore);
  clients.set(key, db);
  return db;
};

const trip = (createdBy: string) => ({
  name: 'Alps',
  description: '',
  countries: ['Alps'],
  timezone: 'Pacific/Auckland',
  cover: { image: '', credit: '', creditUrl: '', accent: '#000' },
  windowStart: '2027-08-22',
  windowEnd: '2027-09-19',
  confirmedStart: null,
  confirmedEnd: null,
  route: [],
  createdBy,
});
const member = (name: string, role = 'editor') => ({ name, role, rsvp: 'none', joined: false, removed: false });
const access = (tripId: string, email: string, role = 'editor') => ({ email, tripId, role, memberId: id(email) });
const idea = (by: string, over: Record<string, unknown> = {}) => ({
  title: 'Night boat',
  summary: 'A cruise on the canal.',
  category: 'activities',
  tags: [],
  region: 'Eastvale',
  facts: {},
  sources: [],
  verification: 'unchecked',
  lastChecked: null,
  image: null,
  provenance: 'member',
  version: 1,
  status: 'published',
  createdBy: id(by),
  updatedBy: id(by),
  ...over,
});
const vote = (ideaId: string, c = 'yes', v = 1) => ({ votes: { [ideaId]: { c, v, t: serverTimestamp() } }, last: ideaId });
const ballot = (db: Firestore, email: string) => doc(db, 'trips/alps/ballots', id(email));

/** A shared change the way the app sends it: with its audit entry and the head that points at it. */
let serial = 0;
function withLog(db: Firestore, email: string, kind: string, write: (b: WriteBatch) => void, t = 'alps', over: Record<string, unknown> = {}) {
  const batch = writeBatch(db);
  const h = `h${++serial}`;
  write(batch);
  batch.set(doc(db, 'trips', t, 'history', h), { kind, action: 'edit', target: '', label: '', before: null, after: null, by: id(email), at: serverTimestamp(), ...over });
  batch.set(doc(db, 'trips', t, 'audit', 'head'), { id: h });
  return batch.commit();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-journal', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'admins', ROOT), {});
    for (const [t, people] of [
      [
        'alps',
        [
          [ANA, 'organizer'],
          [BEN, 'editor'],
          [VERA, 'viewer'],
        ],
      ],
      ['italy', [[OTTO, 'organizer']]],
    ] as const) {
      await setDoc(doc(db, 'trips', t), trip('seed'));
      for (const [email, role] of people) {
        await setDoc(doc(db, 'trips', t, 'access', email), access(t, email, role));
        await setDoc(doc(db, 'trips', t, 'members', id(email)), member(email, role));
      }
    }
    await setDoc(doc(db, 'trips/alps/notes/n1'), { memberId: id(BEN), target: 'trip', text: 'hello' });
    await setDoc(doc(db, 'trips/alps/planning/notes'), { text: 'plan' });
    for (const i of ['x', 'y']) await setDoc(doc(db, 'trips/alps/ideas', i), idea(ANA));
    await setDoc(doc(db, 'trips/alps/ideas/gone'), idea(ANA, { status: 'archived' }));
  });
});

describe('privacy', () => {
  it('lets members read their trip and find it', async () => {
    await assertSucceeds(getDoc(doc(as(BEN), 'trips/alps')));
    await assertSucceeds(getDocs(query(collectionGroup(as(BEN), 'access'), where('email', '==', BEN))));
    await assertSucceeds(getDocs(collection(as(BEN), 'trips/alps/members')));
  });
  it('refuses uninvited accounts and members of other trips', async () => {
    for (const who of [EVE, OTTO]) {
      await assertFails(getDoc(doc(as(who), 'trips/alps')));
      await assertFails(getDocs(collection(as(who), 'trips/alps/members')));
      await assertFails(getDocs(collection(as(who), 'trips/alps/ideas')));
      await assertFails(getDocs(collection(as(who), 'trips/alps/notes')));
      await assertFails(getDoc(ballot(as(who), BEN)));
      await assertFails(setDoc(ballot(as(who), who), vote('x')));
    }
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore() as unknown as Firestore, 'trips/alps')));
  });
  it('requires a verified Google identity', async () => {
    await assertFails(getDoc(doc(as(BEN, { email_verified: false }), 'trips/alps')));
    await assertFails(getDoc(doc(as(BEN, { firebase: { sign_in_provider: 'password' } }), 'trips/alps')));
  });
  it('keeps the allowlist hidden and lets every member read all notes', async () => {
    await assertFails(getDocs(collection(as(BEN), 'trips/alps/access')));
    await assertSucceeds(getDocs(collection(as(ANA), 'trips/alps/notes')));
    await assertSucceeds(getDoc(doc(as(BEN), 'trips/alps/planning/notes')));
    await assertSucceeds(getDocs(collection(as(BEN), 'trips/alps/planning')));
    await assertSucceeds(withLog(as(BEN), BEN, 'planning', (b) => b.set(doc(as(BEN), 'trips/alps/planning/notes'), { text: 'mine' })));
    await assertFails(withLog(as(BEN), BEN, 'planning', (b) => b.set(doc(as(BEN), 'trips/alps/planning/notes'), { text: 'x'.repeat(4001) })));
    await assertFails(withLog(as(BEN), BEN, 'planning', (b) => b.set(doc(as(BEN), 'trips/alps/planning/notes'), { text: 'a', extra: true })));
  });
  it('lets only the author change a note', async () => {
    await assertFails(setDoc(doc(as(ANA), 'trips/alps/notes/n1'), { memberId: id(ANA), target: 'trip', text: 'taken' }));
    await assertFails(setDoc(doc(as(ANA), 'trips/alps/notes/n2'), { memberId: id(BEN), target: 'trip', text: 'forged' }));
    await assertSucceeds(setDoc(doc(as(BEN), 'trips/alps/notes/n1'), { memberId: id(BEN), target: 'trip', text: 'edited' }));
  });
});

describe('roles', () => {
  it('blocks self-escalation', async () => {
    await assertFails(withLog(as(BEN), BEN, 'person', (b) => b.set(doc(as(BEN), 'trips/alps/access', BEN), access('alps', BEN, 'organizer'))));
    await assertFails(withLog(as(BEN), BEN, 'person', (b) => b.update(doc(as(BEN), 'trips/alps/members', id(BEN)), { role: 'organizer' })));
    await assertFails(withLog(as(BEN), BEN, 'person', (b) => b.set(doc(as(BEN), 'trips/alps/access', EVE), access('alps', EVE))));
    await assertFails(withLog(as(BEN), BEN, 'trip', (b) => b.update(doc(as(BEN), 'trips/alps'), { name: 'Mine' })));
    await assertSucceeds(withLog(as(BEN), BEN, 'route', (b) => b.update(doc(as(BEN), 'trips/alps'), { windowStart: '2027-08-22', windowEnd: '2027-09-19' })));
    await assertFails(withLog(as(BEN), BEN, 'trip', (b) => b.update(doc(as(BEN), 'trips/alps'), { timezone: 'Europe/Zurich' })));
    await assertSucceeds(withLog(as(BEN), BEN, 'route', (b) => b.update(doc(as(BEN), 'trips/alps'), { route: [{ id: 'a', name: 'Northport', start: '2027-08-22', end: '2027-08-30' }] })));
    await assertFails(withLog(as(BEN), BEN, 'trip', (b) => b.update(doc(as(BEN), 'trips/alps'), { createdBy: 'someone-else' })));
  });
  it('lets only organizers delete and restore a trip', async () => {
    const set = (who: string, deleted: unknown) => withLog(as(who), who, 'trip', (b) => b.update(doc(as(who), 'trips/alps'), { deleted }));
    for (const who of [BEN, VERA, EVE]) await assertFails(set(who, true));
    await assertSucceeds(set(ANA, true));
    await assertFails(set(BEN, false));
    await assertSucceeds(set(ANA, false));
    await assertSucceeds(set(ANA, null));
    await assertFails(set(ANA, 'yes'));
    await assertFails(deleteDoc(doc(as(ANA), 'trips/alps')));
  });
  it('lets only organizers switch Files on', async () => {
    const set = (who: string, showFiles: unknown) => withLog(as(who), who, 'trip', (b) => b.update(doc(as(who), 'trips/alps'), { showFiles }));
    await assertFails(set(BEN, true));
    await assertSucceeds(set(ANA, true));
    await assertFails(set(ANA, 'yes'));
  });
  it('lets only organizers set the days around a trip, within limits', async () => {
    const set = (who: string, extraDays: unknown) => withLog(as(who), who, 'trip', (b) => b.update(doc(as(who), 'trips/alps'), { extraDays }));
    for (const who of [BEN, VERA]) await assertFails(set(who, 10));
    await assertSucceeds(set(ANA, 0));
    await assertSucceeds(set(ANA, 30));
    for (const wrong of [-1, 31, 2.5, '7']) await assertFails(set(ANA, wrong));
  });
  it('lets editors arrange folders, and viewers not', async () => {
    const set = (who: string, kind: string, folders: unknown) => withLog(as(who), who, kind, (b) => b.update(doc(as(who), 'trips/alps'), { folders }));
    const list = [{ id: 'a', name: 'Bookings', link: 'https://drive.google.com/drive/folders/abc' }];
    await assertSucceeds(set(BEN, 'files', list));
    await assertSucceeds(set(BEN, 'files', null));
    await assertFails(set(VERA, 'files', list));
    await assertFails(set(BEN, 'files', 'not a list'));
    await assertFails(set(BEN, 'files', Array(21).fill(list[0])));
  });
  it('lets an organizer set answers, but not days or votes, for someone else', async () => {
    await assertSucceeds(withLog(as(ANA), ANA, 'person', (b) => b.update(doc(as(ANA), 'trips/alps/members', id(BEN)), { rsvp: 'coming' })));
    await assertFails(withLog(as(ANA), ANA, 'person', (b) => b.update(doc(as(ANA), 'trips/alps/members', id(BEN)), { joined: true })));
    await assertFails(setDoc(doc(as(ANA), 'trips/alps/availability', id(BEN)), { days: { '2027-08-22': 'yes' } }));
    await assertFails(setDoc(ballot(as(ANA), BEN), vote('x')));
  });
  it('lets an organizer add someone without an email and give them one later', async () => {
    const db = as(ANA);
    await assertSucceeds(withLog(db, ANA, 'person', (b) => b.set(doc(db, 'trips/alps/members/pending'), { ...member('Oli'), rsvp: 'maybe' })));
    await assertFails(withLog(as(BEN), BEN, 'person', (b) => b.set(doc(as(BEN), 'trips/alps/members/pending2'), member('Nope'))));
    await assertFails(withLog(db, ANA, 'person', (b) => b.set(doc(db, 'trips/alps/access', EVE), { ...access('alps', EVE), memberId: 'nobody' })));
    await assertSucceeds(withLog(db, ANA, 'person', (b) => b.set(doc(db, 'trips/alps/access', EVE), { ...access('alps', EVE), memberId: 'pending' })));
    await assertSucceeds(setDoc(doc(as(EVE), 'trips/alps/availability/pending'), { days: { '2027-08-22': 'yes' } }));
    await assertFails(setDoc(doc(as(EVE), 'trips/alps/availability', id(EVE)), { days: {} }));
    // Changing the email hands the same person to the new account and locks out the old one.
    await assertSucceeds(
      withLog(db, ANA, 'person', (move) => {
        move.delete(doc(db, 'trips/alps/access', EVE));
        move.set(doc(db, 'trips/alps/access', OTTO), { ...access('alps', OTTO), memberId: 'pending' });
      }),
    );
    await assertFails(getDoc(doc(as(EVE), 'trips/alps')));
    await assertSucceeds(setDoc(doc(as(OTTO), 'trips/alps/availability/pending'), { days: { '2027-08-23': 'yes' } }, { merge: true }));
  });
  it('lets a viewer change their own things and nothing shared', async () => {
    const db = as(VERA);
    await assertSucceeds(updateDoc(doc(db, 'trips/alps/members', id(VERA)), { rsvp: 'coming' }));
    await assertSucceeds(setDoc(doc(db, 'trips/alps/availability', id(VERA)), { days: { '2027-08-22': 'yes' } }));
    await assertSucceeds(setDoc(ballot(db, VERA), vote('x'), { merge: true }));
    await assertSucceeds(setDoc(doc(db, 'trips/alps/notes/v'), { memberId: id(VERA), target: 'trip', text: 'hi' }));
    await assertFails(withLog(db, VERA, 'person', (b) => b.update(doc(db, 'trips/alps/members', id(VERA)), { role: 'editor' })));
    await assertFails(withLog(db, VERA, 'person', (b) => b.update(doc(db, 'trips/alps/members', id(BEN)), { rsvp: 'no' })));
    await assertFails(withLog(db, VERA, 'route', (b) => b.update(doc(db, 'trips/alps'), { route: [] })));
    await assertFails(withLog(db, VERA, 'planning', (b) => b.set(doc(db, 'trips/alps/planning/notes'), { text: 'no' })));
    await assertFails(withLog(db, VERA, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/new'), idea(VERA))));
  });
  it('gives a website admin organizer rights on every trip', async () => {
    const db = as(ROOT);
    await assertSucceeds(getDocs(collection(db, 'trips')));
    await assertFails(getDocs(collection(as(ANA), 'trips')));
    await assertSucceeds(withLog(db, ROOT, 'trip', (b) => b.update(doc(db, 'trips/italy'), { name: 'Italia' }), 'italy'));
    await assertSucceeds(withLog(db, ROOT, 'person', (b) => b.update(doc(db, 'trips/alps/members', id(BEN)), { role: 'viewer' })));
    await assertSucceeds(withLog(db, ROOT, 'person', (b) => b.set(doc(db, 'trips/alps/access', BEN), access('alps', BEN, 'viewer'))));
    await assertSucceeds(withLog(db, ROOT, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/new'), idea(ROOT))));
    await assertFails(setDoc(doc(as(ANA), 'admins', ANA), {}));
  });
  it('lets an organizer invite, and an admin found a second trip', async () => {
    const db = as(ANA);
    await assertSucceeds(withLog(db, ANA, 'person', (b) => b.set(doc(db, 'trips/alps/members', id(EVE)), member('Eve'))));
    await assertSucceeds(withLog(db, ANA, 'person', (b) => b.set(doc(db, 'trips/alps/access', EVE), access('alps', EVE))));
    const root = as(ROOT);
    await assertSucceeds(
      withLog(
        root,
        ROOT,
        'trip',
        (b) => {
          b.set(doc(root, 'trips/peru'), trip('root'));
          b.set(doc(root, 'trips/peru/access', ROOT), access('peru', ROOT, 'organizer'));
          b.set(doc(root, 'trips/peru/members', id(ROOT)), member('Root', 'organizer'));
        },
        'peru',
      ),
    );
    await assertFails(setDoc(doc(as(ANA), 'trips/chile'), trip('ana')));
  });
  it('does not let others create trips or take one over', async () => {
    await assertFails(setDoc(doc(as(EVE), 'trips/new'), trip('eve')));
    const db = as(EVE);
    const b = writeBatch(db);
    b.set(doc(db, 'trips/alps/access', EVE), access('alps', EVE, 'organizer'));
    await assertFails(b.commit());
  });
});

describe('own data', () => {
  it('accepts own availability and rejects invented states', async () => {
    const ref = doc(as(BEN), 'trips/alps/availability', id(BEN));
    await assertSucceeds(setDoc(ref, { days: { '2027-08-22': 'yes' } }, { merge: true }));
    await assertSucceeds(setDoc(ref, { days: { '2027-08-23': 'maybe' } }, { merge: true }));
    await assertFails(setDoc(ref, { days: { '2027-08-24': 'probably' } }, { merge: true }));
  });
  it('lets a member set their own name and picture, not an unsafe one', async () => {
    const ref = doc(as(BEN), 'trips/alps/members', id(BEN));
    await assertSucceeds(updateDoc(ref, { photo: 'https://example.com/me.jpg', joined: true }));
    await assertFails(updateDoc(ref, { photo: 'javascript:alert(1)' }));
  });
});

describe('ideas', () => {
  it('lets any member add and edit without approval', async () => {
    const db = as(BEN);
    await assertSucceeds(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/new'), idea(BEN))));
    await assertSucceeds(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/x'), idea(ANA, { title: 'Better title', updatedBy: id(BEN) }))));
    await assertSucceeds(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/x'), idea(ANA, { region: 'Eastvale', version: 2, updatedBy: id(BEN) }))));
  });
  it('keeps authorship honest and links safe', async () => {
    const db = as(BEN);
    await assertFails(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/new'), idea(ANA))));
    await assertFails(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/x'), idea(BEN))));
    await assertFails(withLog(db, BEN, 'idea', (b) => b.set(doc(db, 'trips/alps/ideas/x'), idea(ANA, { updatedBy: id(BEN), image: { url: 'https://a.test/i.jpg', page: 'javascript:alert(1)' } }))));
    await assertSucceeds(withLog(db, BEN, 'idea', (b) => b.update(doc(db, 'trips/alps/ideas/x'), { status: 'archived', updatedBy: id(BEN) })));
  });
});

describe('voting', () => {
  it('records, changes and undoes one vote per idea', async () => {
    const ref = ballot(as(BEN), BEN);
    await assertSucceeds(setDoc(ref, vote('x'), { merge: true }));
    await assertSucceeds(setDoc(ref, vote('y', 'skip'), { merge: true }));
    await assertSucceeds(setDoc(ref, vote('x', 'no'), { merge: true }));
    await assertSucceeds(setDoc(ref, { votes: { x: deleteField() }, last: 'x' }, { merge: true }));
  });
  it('rejects unknown or removed ideas, choices, versions and backdated times', async () => {
    const ref = ballot(as(BEN), BEN);
    await assertFails(setDoc(ref, vote('zzz')));
    await assertFails(setDoc(ref, vote('gone')));
    await assertFails(setDoc(ref, vote('x', 'love')));
    await assertFails(setDoc(ref, vote('x', 'yes', 2)));
    await assertFails(setDoc(ref, { votes: { x: { c: 'yes', v: 1, t: Timestamp.fromMillis(0) } }, last: 'x' }));
    await assertFails(setDoc(ref, { votes: { x: { c: 'yes', v: 1, t: serverTimestamp() }, y: { c: 'yes', v: 1, t: serverTimestamp() } }, last: 'x' }));
  });
});

describe('audit log', () => {
  const planning = (db: Firestore) => doc(db, 'trips/alps/planning/notes');
  it('refuses a shared change that does not come with a new entry', async () => {
    const ben = as(BEN);
    await assertFails(setDoc(planning(as(BEN)), { text: 'silent' }));
    await assertFails(updateDoc(doc(as(ANA), 'trips/alps'), { name: 'Silent' }));
    await assertFails(setDoc(doc(as(BEN), 'trips/alps/ideas/new'), idea(BEN)));
    await assertFails(setDoc(doc(as(BEN), 'trips/alps/decisions/x'), { decision: 'accepted', by: id(BEN) }));
    const decideX = () => withLog(ben, BEN, 'decision', (b) => b.set(doc(ben, 'trips/alps/decisions/x'), { decision: 'accepted', by: id(BEN) }));
    await assertFails(decideX());
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'trips/alps'), { decisionsOpen: true }));
    await assertSucceeds(decideX());
    // The entry from the last change cannot be used again.
    await assertFails(deleteDoc(doc(ben, 'trips/alps/decisions/x')));
    await assertSucceeds(withLog(ben, BEN, 'decision', (b) => b.delete(doc(ben, 'trips/alps/decisions/x'))));
  });
  it('cannot be forged, backdated, edited or removed', async () => {
    const db = as(BEN);
    const write = (b: WriteBatch) => b.set(planning(db), { text: 'x' });
    await assertFails(withLog(db, BEN, 'planning', write, 'alps', { by: id(ANA) }));
    await assertFails(withLog(db, BEN, 'planning', write, 'alps', { at: Timestamp.fromMillis(0) }));
    await assertSucceeds(withLog(db, BEN, 'planning', write, 'alps', { before: { text: 'plan' }, after: { text: 'x' } }));
    const entry = doc(db, 'trips/alps/history', `h${serial}`);
    await assertFails(updateDoc(entry, { label: 'nothing happened' }));
    await assertFails(deleteDoc(entry));
    await assertSucceeds(getDocs(collection(as(VERA), 'trips/alps/history')));
    await assertFails(getDocs(collection(as(EVE), 'trips/alps/history')));
  });
  it('lets people log their own things, but not claim changes they cannot make', async () => {
    const db = as(VERA);
    await assertSucceeds(withLog(db, VERA, 'note', (b) => b.set(doc(db, 'trips/alps/notes/v'), { memberId: id(VERA), target: 'trip', text: 'hi' })));
    await assertFails(withLog(db, VERA, 'route', () => {}));
    await assertFails(withLog(as(BEN), BEN, 'person', () => {}));
  });
});
