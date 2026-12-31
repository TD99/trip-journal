/**
 * Trusted one-time importer. Uses the Admin SDK, so it bypasses security rules:
 * run it only from your own machine.
 *
 *   npm run seed -- --organizer you@gmail.com [--dry-run] [--demo]
 *   npm run seed -- --organizer you@gmail.com --project my-firebase-project
 *
 * Without --project it writes to the local emulator. IDs are stable, so running
 * it again adds what is missing and leaves existing documents untouched.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentReference } from 'firebase-admin/firestore';
import { range } from '../src/domain/dates.ts';
import { findDuplicates, validate } from '../src/domain/ideas.ts';
import { type IdeaContent } from '../src/domain/types.ts';

// Real trip data is kept out of the repository; without it the made-up sample is used.
const PRIVATE = 'seed/sample.local.json';

const { values: args } = parseArgs({
  options: {
    organizer: { type: 'string' },
    name: { type: 'string' },
    project: { type: 'string' },
    file: { type: 'string', default: existsSync(PRIVATE) ? PRIVATE : 'seed/sample.json' },
    'dry-run': { type: 'boolean' },
    demo: { type: 'boolean' },
  },
});
const email = args.organizer?.trim().toLowerCase();
if (!email) throw new Error('Pass --organizer <google account email>.');
if (args.project && args.demo) throw new Error('--demo creates made-up travellers and only runs against the emulator.');
if (!args.project) process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';

const seed = JSON.parse(readFileSync(args.file!, 'utf8'));
const ideas: (IdeaContent & { id: string })[] = seed.ideas;

const report: string[] = [];
const seen: typeof ideas = [];
for (const idea of ideas) {
  for (const e of validate(idea)) report.push(`INVALID ${idea.id}: ${e}`);
  for (const d of findDuplicates(idea, seen)) report.push(`${d.level} duplicate? ${idea.id} / ${d.id} (${d.why})`);
  seen.push(idea);
}
console.log(`${ideas.length} ideas checked.\n${report.join('\n') || 'No problems found.'}`);
if (report.some((r) => r.startsWith('INVALID') || r.startsWith('exact'))) throw new Error('Fix the problems above first.');
if (args['dry-run']) process.exit(0);

initializeApp(args.project ? { projectId: args.project, credential: applicationDefault() } : { projectId: 'demo-journal' });
const db = getFirestore();
const idFor = (address: string) => createHash('sha256').update(address).digest('hex');
let written = 0;
const create = async (ref: DocumentReference, data: object) => {
  try {
    await ref.create(data);
    written++;
  } catch (e) {
    if ((e as { code?: number }).code !== 6) throw e;
  } // 6 = already exists
};

const trip = db.collection('trips').doc(seed.tripId);
const me = idFor(email);
await create(db.collection('admins').doc(email), {});
await create(trip, { ...seed.trip, createdBy: 'seed' });
const addMember = async (address: string, name: string, role: 'organizer' | 'editor', extra: object = {}) => {
  const memberId = idFor(address);
  await create(trip.collection('access').doc(address), { email: address, memberId, role, tripId: trip.id });
  await create(trip.collection('members').doc(memberId), { name, role, rsvp: 'none', joined: false, removed: false, ...extra });
  return memberId;
};
await addMember(email, args.name ?? email.split('@')[0], 'organizer');
await create(trip.collection('planning').doc('notes'), { text: seed.planningNotes });

for (const { id, ...idea } of ideas) {
  const ref = trip.collection('ideas').doc(id);
  const data = { ...idea, version: 1, status: 'published', createdBy: me, updatedBy: me };
  await create(ref, data);
  await create(ref.collection('versions').doc('v1'), { ...data, savedAt: FieldValue.serverTimestamp() });
}

if (args.demo) {
  // An admin who is on no trip, to try the admin center and adding oneself.
  await create(db.collection('admins').doc('admin@example.com'), {});
  await create(db.collection('directory').doc(trip.id), { name: seed.trip.name, organizers: [args.name ?? email.split('@')[0]], people: 4, activeAt: Date.now(), deleted: false });
  const voters: string[] = [];
  for (const [i, name] of ['Ana', 'Ben', 'Cleo'].entries()) {
    const id = await addMember(`${name.toLowerCase()}@example.com`, name, 'editor', { rsvp: (['coming', 'coming', 'maybe'] as const)[i], joined: true });
    voters.push(id);
    const dates = range(seed.trip.windowStart, seed.trip.windowEnd);
    const days = Object.fromEntries(dates.map((day, d) => [day, (i === 2 && d < 5) || (i === 1 && d >= dates.length - 8) ? 'no' : i === 2 ? 'maybe' : 'yes']));
    await create(trip.collection('availability').doc(id), { days });
  }
  const sample: string[] = seed.sample;
  const choices = ['yes', 'must', 'yes', 'no', 'skip', 'yes'];
  for (const [i, voter] of voters.entries()) {
    const votes = Object.fromEntries(sample.slice(0, 24 - i * 6).map((id, j) => [id, { c: choices[(j * (i + 2) + i) % choices.length], v: 1, t: FieldValue.serverTimestamp() }]));
    await create(trip.collection('ballots').doc(voter), { votes, last: Object.keys(votes).at(-1) });
  }
}
console.log(`Done. ${written} documents written to ${args.project ?? 'the local emulator'}.`);
