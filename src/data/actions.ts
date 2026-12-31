import { collection, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db } from './firebase.ts';
import { save } from './sync.ts';
import { commit } from './commit.ts';
import { paused } from './settings.ts';
import type { Availability, Choice, Day, DayStatus, Decision, Idea, IdeaContent, Member, Role, Rsvp, Trip } from '../domain/types.ts';
import type { Action, Change, Values } from '../domain/history.ts';
import { isMaterialChange } from '../domain/ideas.ts';
import { addDays, fmt, fmtRange } from '../domain/dates.ts';

export async function memberIdFor(email: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const RSVP = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'No answer' };
const VOTE = { yes: 'Yes', must: 'Must-do', no: 'No', skip: 'Skipped' };
const DAY_STATUS = { yes: 'free', maybe: 'tentative', no: 'can’t' };
const excerpt = (text: string) => (text.length > 90 ? `${text.slice(0, 89).trimEnd()}…` : text);

/** “24–26 Aug, 2 Sept”: days that follow each other are one stretch. */
function spans(days: Day[]) {
  const runs: [Day, Day][] = [];
  for (const d of [...days].sort()) {
    const last = runs.at(-1);
    if (last && addDays(last[1], 1) === d) last[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([from, to]) => fmtRange(from, to)).join(', ');
}

function daysSaid(days: Record<Day, DayStatus | null>) {
  const by = new Map<string, Day[]>();
  for (const [d, s] of Object.entries(days)) {
    const word = s ? DAY_STATUS[s] : 'cleared';
    by.set(word, [...(by.get(word) ?? []), d]);
  }
  return [...by].map(([word, list]) => `${spans(list)}: ${word}`).join('; ');
}

const travelSaid = (t: Partial<Availability>) => [
  'arriveFrom' in t && (t.arriveFrom ? `You land ${fmt(t.arriveFrom)}` : 'Landing date cleared'),
  'leaveFrom' in t && (t.leaveFrom ? `You fly home ${fmt(t.leaveFrom)}` : 'Flight home cleared'),
  'origin' in t && (t.origin ? `Flying from ${t.origin}` : 'Flying from cleared'),
].filter(Boolean).join('; ');

/** Stop by stop, what is different. */
function routeSaid(before: Trip['route'], after: Trip['route']) {
  const was = new Map(before.map((b) => [b.id, b]));
  const said = after.flatMap((b) => {
    const old = was.get(b.id);
    if (!old) return [`Added ${b.name}, ${fmtRange(b.start, b.end)}`];
    return [
      old.name !== b.name && `${old.name} renamed to ${b.name}`,
      (old.start !== b.start || old.end !== b.end) && `${b.name}: now ${fmtRange(b.start, b.end)}`,
      old.color && old.color !== b.color && `${b.name}: new colour`,
    ].filter((x): x is string => !!x);
  });
  said.push(...before.filter((b) => !after.some((a) => a.id === b.id)).map((b) => `Removed ${b.name}`));
  return said.join('; ') || 'Order of the stops';
}

const SETTING: Partial<Record<keyof Trip, string>> = { name: 'Name', description: 'Description', countries: 'Countries', timezone: 'Timezone', windowStart: 'Earliest day', windowEnd: 'Latest day', confirmedStart: 'Confirmed start', confirmedEnd: 'Confirmed end', cover: 'Cover picture', showFiles: 'Files tab', folders: 'Folders', deleted: 'Deleted' };
function settingsSaid(patch: Partial<Trip>) {
  return Object.entries(patch).map(([key, value]) => {
    const label = SETTING[key as keyof Trip] ?? key;
    if (key === 'deleted') return value ? 'Trip deleted' : 'Trip restored';
    if (key === 'folders') return `Folders: ${(value as { name: string }[]).map((x) => x.name).join(', ') || 'none'}`;
    if (typeof value === 'boolean') return `${label}: ${value ? 'on' : 'off'}`;
    return typeof value === 'string' && value ? `${label}: ${/^\d{4}-\d\d-\d\d$/.test(value) ? fmt(value) : excerpt(value)}` : `${label} changed`;
  }).join('; ');
}

const tdoc = (t: string, ...path: string[]) => doc(db, 'trips', t, ...path);
const tcol = (t: string, ...path: string[]) => collection(db, 'trips', t, ...path);

/** Who changes are signed with. The rules refuse any other name. */
let actor = '';
export const setActor = (memberId: string) => { actor = memberId; };

/** Firestore refuses undefined, and the log must not hold live objects. */
const frozen = (v: Values | null) => (v ? (JSON.parse(JSON.stringify(v)) as Values) : null);

/**
 * Puts the audit entry in the same batch as the change, so neither happens without the other.
 * The head document lets the rules check that a shared change came with a new entry. One per batch.
 */
function log(batch: WriteBatch, t: string, c: Change) {
  const ref = doc(tcol(t, 'history'));
  batch.set(ref, { ...c, before: frozen(c.before), after: frozen(c.after), by: actor, at: serverTimestamp() });
  batch.set(tdoc(t, 'audit', 'head'), { id: ref.id });
}

/** One logged write. */
function logged(t: string, c: Change, write: (b: WriteBatch) => void) {
  const batch = writeBatch(db);
  write(batch);
  log(batch, t, c);
  return commit(batch);
}

const pick = (from: object, keys: string[]) => Object.fromEntries(keys.map((k) => [k, (from as Values)[k] ?? null]));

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
    setActor(memberId);
    log(batch, tripRef.id, { kind: 'trip', action: 'add', target: '', label: data.name, before: null, after: null });
    await commit(batch);
  })();
  return { id: tripRef.id, done: save(done, 'The trip', data.name, 'plus') };
}

export const updateTrip = (before: Trip, patch: Partial<Omit<Trip, 'id' | 'createdBy'>>, action: Action = 'edit') => {
  const t = before.id;
  // The admins' list of trips. The trip screen keeps it in step, but deleting leaves that screen at once.
  if ('deleted' in patch && !paused()) void setDoc(doc(db, 'directory', t), { name: before.name, deleted: !!patch.deleted }, { merge: true }).catch(() => {});
  return save(logged(t, {
    kind: 'route' in patch ? 'route' : 'folders' in patch ? 'files' : 'trip', action, target: '', label: '',
    before: pick(before, Object.keys(patch)), after: patch,
  }, (b) => b.update(tdoc(t), patch)), 'route' in patch ? 'The route' : 'Trip settings',
  patch.route ? routeSaid(before.route, patch.route) : settingsSaid(patch), 'route' in patch ? 'pin' : 'gear');
};

/** Adds a person to the trip. Without an email they are listed but cannot sign in until one is added. */
export function addPerson(t: string, { name, email, role, rsvp }: { name: string; email: string; role: Role; rsvp: Rsvp }) {
  return save((async () => {
    const address = email.trim().toLowerCase();
    if (address && (await getDoc(tdoc(t, 'access', address))).exists()) throw new Error('That email is already on this trip.');
    const own = address ? await memberIdFor(address) : '';
    const known = own ? await getDoc(tdoc(t, 'members', own)) : null;
    // Adding a removed person again brings their record back. If someone else now holds that record, start a new one.
    const back = !!known?.exists() && known.data().removed;
    const memberId = own && (!known!.exists() || back) ? own : crypto.randomUUID();
    const member = tdoc(t, 'members', memberId);
    const batch = writeBatch(db);
    if (back) batch.update(member, { removed: false, role });
    else batch.set(member, { name: (name.trim() || address.split('@')[0]).slice(0, 60), role, rsvp, joined: false, removed: false });
    if (address) batch.set(tdoc(t, 'access', address), { email: address, memberId, role, tripId: t });
    const shown = back ? known!.data().name : name.trim() || address.split('@')[0];
    log(batch, t, { kind: 'person', action: 'add', target: memberId, label: shown, before: null, after: { role, rsvp } });
    await commit(batch);
  })(), 'The new person', name.trim() || email.trim(), 'people');
}

/** Adds, changes or (with '') removes the email someone signs in with. Their days, votes and notes stay theirs. */
export function setEmail(t: string, m: Member, from: string, to: string) {
  return save((async () => {
    const address = to.trim().toLowerCase();
    if (address === from) return;
    if (address && (await getDoc(tdoc(t, 'access', address))).exists()) throw new Error('That email is already on this trip.');
    const batch = writeBatch(db);
    if (from) batch.delete(tdoc(t, 'access', from));
    if (address) batch.set(tdoc(t, 'access', address), { email: address, memberId: m.id, role: m.role, tripId: t });
    // The new account has not signed in yet.
    if (m.joined) batch.update(tdoc(t, 'members', m.id), { joined: false });
    // Addresses stay out of the log: everyone on the trip can read it.
    log(batch, t, { kind: 'person', action: 'edit', target: m.id, label: m.name, before: null, after: { signInEmail: !from ? 'added' : !address ? 'removed' : 'changed' } });
    await commit(batch);
  })(), 'The email', m.name, 'people');
}

export function setRole(t: string, m: Member, email: string, role: Role) {
  return save(logged(t, { kind: 'person', action: 'edit', target: m.id, label: m.name, before: { role: m.role }, after: { role } }, (b) => {
    b.update(tdoc(t, 'members', m.id), { role });
    if (email) b.update(tdoc(t, 'access', email), { role });
  }), 'The role', `${m.name} is now ${role}`, 'people');
}

/** Access ends at once; past votes stay on record under the member's name. */
export function revoke(t: string, email: string, m: Member) {
  return save(logged(t, { kind: 'person', action: 'remove', target: m.id, label: m.name, before: { role: m.role }, after: null }, (b) => {
    if (email) b.delete(tdoc(t, 'access', email));
    b.update(tdoc(t, 'members', m.id), { removed: true });
  }), 'The removal', m.name, 'people');
}

/** Keeps the member's own name and picture in step with their Google account. */
export const saveProfile = (t: string, m: Member, name: string, photo: string) =>
  save(updateDoc(tdoc(t, 'members', m.id), {
    joined: true, name: name.slice(0, 60) || m.name, photo: photo.startsWith('https://') ? photo.slice(0, 500) : '',
  }), 'Your profile', 'Name and picture', 'people');

export const setRsvp = (t: string, m: Member, rsvp: Rsvp) =>
  save(logged(t, { kind: 'rsvp', action: 'edit', target: m.id, label: m.name, before: { rsvp: m.rsvp }, after: { rsvp } },
    (b) => b.update(tdoc(t, 'members', m.id), { rsvp })), m.id === actor ? 'Your answer' : `${m.name}’s answer`, `${RSVP[m.rsvp]} → ${RSVP[rsvp]}`, 'ticket');

export const savePlanningNotes = (t: string, text: string, before: string, action: Action = 'edit') =>
  save(logged(t, { kind: 'planning', action, target: '', label: '', before: { text: before }, after: { text } },
    (b) => b.set(tdoc(t, 'planning', 'notes'), { text })), 'Planning notes', excerpt(text.trim()) || 'Cleared', 'pen');

/* Calendar */

export type AvailabilityPatch = Partial<Omit<Availability, 'days'>> & { days?: Record<Day, DayStatus | null> };

/** A null day goes back to unknown. Merging keeps edits from two devices. */
export function saveAvailability(t: string, memberId: string, patch: AvailabilityPatch, before: Availability, action: Action = 'edit') {
  const { days, ...travel } = patch;
  const data: Record<string, unknown> = { ...travel };
  if (days) data.days = Object.fromEntries(Object.entries(days).map(([d, s]) => [d, s ?? deleteField()]));
  const was: Values = pick(before, Object.keys(travel));
  if (days) was.days = pick(before.days, Object.keys(days));
  return save(logged(t, { kind: 'calendar', action, target: memberId, label: '', before: was, after: patch as Values },
    (b) => b.set(tdoc(t, 'availability', memberId), data, { merge: true })),
    memberId === actor ? 'Your calendar' : 'Someone’s calendar', [days && daysSaid(days), travelSaid(travel)].filter(Boolean).join('; '), 'calendar');
}

/* Notes: visible to everyone on the trip, writable by their author */

/** `before` is the stored text, or '' if there is no note yet. */
export function saveNote(t: string, memberId: string, target: string, text: string, before: string, action?: Action) {
  const ref = tdoc(t, 'notes', `${memberId}_${target}`.replace(/\//g, '-'));
  const next = text.trim();
  // Deleting a note that does not exist is refused by the rules.
  if (!next && !before) return Promise.resolve(true);
  return save(logged(t, {
    kind: 'note', action: action ?? (!before ? 'add' : next ? 'edit' : 'remove'), target, label: '',
    before: before ? { text: before } : null, after: next ? { text: next } : null,
  }, (b) => (next ? b.set(ref, { memberId, target, text: next }) : b.delete(ref))), 'Your note', excerpt(next) || 'Removed', 'pen');
}

/* Voting */

/** The log says that someone answered, never what: answers stay hidden until you give your own. */
const answered = (t: string, ideaId: string, title: string, action: Action, write: (b: WriteBatch) => void) =>
  logged(t, { kind: 'vote', action, target: ideaId, label: title, before: null, after: null }, write);

export const castVote = (t: string, idea: Idea, memberId: string, c: Choice) =>
  save(answered(t, idea.id, idea.title, 'edit', (b) => b.set(tdoc(t, 'ballots', memberId),
    { votes: { [idea.id]: { c, v: idea.version, t: serverTimestamp() } }, last: idea.id },
    { merge: true })), `Your vote on ${idea.title}`, VOTE[c], 'star');

export const clearVote = (t: string, memberId: string, idea: Idea) =>
  save(answered(t, idea.id, idea.title, 'remove', (b) => b.set(tdoc(t, 'ballots', memberId), { votes: { [idea.id]: deleteField() }, last: idea.id }, { merge: true })), 'The undo', idea.title, 'undo');

/* Ideas */

/** Writes the current version, its stored snapshot and the log entry together. */
export function saveIdeas(t: string, memberId: string, list: { draft: IdeaContent; existing?: Idea }[], action?: Action) {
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
  const one = list.length === 1 ? list[0] : null;
  log(batch, t, {
    kind: 'idea', action: action ?? (one?.existing ? 'edit' : 'add'), target: one ? ids[0] : '',
    label: one ? one.draft.title.trim() : `${list.length} ideas`,
    before: one?.existing ? { ...content(one.existing) } : null,
    after: one ? { ...content(one.draft) } : { titles: list.map((x) => x.draft.title) },
  });
  return { ids, done: save(commit(batch), list.length > 1 ? 'The ideas' : 'The idea', one ? one.draft.title.trim() : `${list.length} ideas`, 'cards') };
}

export const archiveIdea = (t: string, memberId: string, idea: Idea, status: Idea['status']) =>
  save(logged(t, { kind: 'idea', action: status === 'archived' ? 'remove' : 'restore', target: idea.id, label: idea.title, before: { status: idea.status }, after: { status } },
    (b) => b.update(tdoc(t, 'ideas', idea.id), { status, updatedBy: memberId })), status === 'archived' ? 'Removing an idea' : 'Restoring an idea', idea.title, 'cards');

export const decide = (t: string, idea: { id: string; title: string }, by: string, decision: Decision | null, before: Decision | null, action: Action = 'edit') =>
  save(logged(t, { kind: 'decision', action, target: idea.id, label: idea.title, before: { decision: before }, after: { decision } },
    (b) => (decision ? b.set(tdoc(t, 'decisions', idea.id), { decision, by }) : b.delete(tdoc(t, 'decisions', idea.id)))), 'The decision', idea.title, 'check');
