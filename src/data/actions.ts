import { collection, deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase.ts';
import { save } from './sync.ts';
import type { Availability, Choice, Day, DayStatus, Decision, Idea, IdeaContent, Member, Role, Rsvp, Trip } from '../domain/types.ts';
import { isMaterialChange } from '../domain/ideas.ts';

export async function memberIdFor(email: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const tdoc = (t: string, ...path: string[]) => doc(db, 'trips', t, ...path);
const tcol = (t: string, ...path: string[]) => collection(db, 'trips', t, ...path);

/** Only the content fields, so stray properties never reach the database. */
export const content = (c: IdeaContent): IdeaContent => ({
  title: c.title.trim(), summary: c.summary.trim(), category: c.category, tags: c.tags, region: c.region.trim(),
  facts: c.facts, sources: c.sources, verification: c.verification, lastChecked: c.lastChecked,
  image: c.image, provenance: c.provenance,
});

/* Trips and people */

export function createTrip(data: Omit<Trip, 'id'>, me: { email: string; name: string }) {
  const tripRef = doc(collection(db, 'trips'));
  const done = (async () => {
    const memberId = await memberIdFor(me.email);
    const batch = writeBatch(db);
    batch.set(tripRef, data);
    batch.set(tdoc(tripRef.id, 'access', me.email), { email: me.email, memberId, role: 'organizer', tripId: tripRef.id });
    batch.set(tdoc(tripRef.id, 'members', memberId), { name: me.name, role: 'organizer', rsvp: 'none', joined: false, removed: false });
    await batch.commit();
  })();
  return { id: tripRef.id, done: save(done, 'The trip') };
}

export const updateTrip = (t: string, patch: Partial<Omit<Trip, 'id' | 'createdBy'>>) =>
  save(updateDoc(tdoc(t), patch), 'Trip settings');

export function invite(t: string, email: string, name: string, role: Role = 'member') {
  return save((async () => {
    const address = email.trim().toLowerCase();
    const memberId = await memberIdFor(address);
    const member = tdoc(t, 'members', memberId);
    const exists = (await getDoc(member)).exists();
    const batch = writeBatch(db);
    batch.set(tdoc(t, 'access', address), { email: address, memberId, role, tripId: t });
    if (exists) batch.update(member, { removed: false, role });
    else batch.set(member, { name: name.trim() || address.split('@')[0], role, rsvp: 'none', joined: false, removed: false });
    await batch.commit();
  })(), 'The invitation');
}

/** Access ends at once; past votes stay on record under the member's name. */
export function revoke(t: string, email: string, memberId: string) {
  const batch = writeBatch(db);
  batch.delete(tdoc(t, 'access', email));
  batch.update(tdoc(t, 'members', memberId), { removed: true });
  return save(batch.commit(), 'The removal');
}

/** Keeps the member's own name and picture in step with their Google account. */
export const saveProfile = (t: string, m: Member, name: string, photo: string) =>
  save(updateDoc(tdoc(t, 'members', m.id), {
    joined: true, name: name.slice(0, 60) || m.name, photo: photo.startsWith('https://') ? photo.slice(0, 500) : '',
  }), 'Your profile');

export const setRsvp = (t: string, memberId: string, rsvp: Rsvp) =>
  save(updateDoc(tdoc(t, 'members', memberId), { rsvp }), 'Your answer');

export const savePlanningNotes = (t: string, text: string) => save(setDoc(tdoc(t, 'planning', 'notes'), { text }), 'Planning notes');

/* Calendar */

export type AvailabilityPatch = Partial<Omit<Availability, 'days'>> & { days?: Record<Day, DayStatus | null> };

/** A null day goes back to unknown. Merging keeps edits from two devices. */
export function saveAvailability(t: string, memberId: string, { days, ...travel }: AvailabilityPatch) {
  const data: Record<string, unknown> = { ...travel };
  if (days) data.days = Object.fromEntries(Object.entries(days).map(([d, s]) => [d, s ?? deleteField()]));
  return save(setDoc(tdoc(t, 'availability', memberId), data, { merge: true }), 'Your calendar');
}

/* Notes: visible to everyone on the trip, writable by their author */

export function saveNote(t: string, memberId: string, target: string, text: string, exists: boolean) {
  const ref = tdoc(t, 'notes', `${memberId}_${target}`.replace(/\//g, '-'));
  if (text.trim()) return save(setDoc(ref, { memberId, target, text: text.trim() }), 'Your note');
  // Deleting a note that does not exist is refused by the rules.
  return exists ? save(deleteDoc(ref), 'Your note') : Promise.resolve(true);
}

/* Voting */

export const castVote = (t: string, idea: Idea, memberId: string, c: Choice) =>
  save(setDoc(tdoc(t, 'ballots', memberId),
    { votes: { [idea.id]: { c, v: idea.version, t: serverTimestamp() } }, last: idea.id },
    { merge: true }), `Your vote on ${idea.title}`);

export const clearVote = (t: string, memberId: string, ideaId: string) =>
  save(setDoc(tdoc(t, 'ballots', memberId), { votes: { [ideaId]: deleteField() }, last: ideaId }, { merge: true }), 'The undo');

/* Ideas */

/** Writes the current version and its history entry together. */
export function saveIdeas(t: string, memberId: string, list: { draft: IdeaContent; existing?: Idea }[]) {
  const batch = writeBatch(db);
  const ids: string[] = [];
  for (const { draft, existing } of list) {
    const ref = existing ? tdoc(t, 'ideas', existing.id) : doc(tcol(t, 'ideas'));
    const data = {
      ...content(draft),
      version: existing ? existing.version + (isMaterialChange(existing, draft) ? 1 : 0) : 1,
      status: existing?.status ?? 'published', createdBy: existing?.createdBy ?? memberId, updatedBy: memberId,
    };
    batch.set(ref, data);
    batch.set(doc(collection(ref, 'versions')), { ...data, savedAt: serverTimestamp() });
    ids.push(ref.id);
  }
  return { ids, done: save(batch.commit(), list.length > 1 ? 'The ideas' : 'The idea') };
}

export const archiveIdea = (t: string, memberId: string, idea: Idea, status: Idea['status']) =>
  save(updateDoc(tdoc(t, 'ideas', idea.id), { status, updatedBy: memberId }), 'The change');

export const decide = (t: string, ideaId: string, by: string, decision: Decision | null) =>
  save(decision ? setDoc(tdoc(t, 'decisions', ideaId), { decision, by }) : deleteDoc(tdoc(t, 'decisions', ideaId)), 'The decision');
