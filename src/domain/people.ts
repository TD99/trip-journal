// What the admin center shows, put together from the app's lists and the trips' guest lists.
import { manages, type Access } from './types.ts';

export type AppRole = 'admin' | 'collaborator' | 'user';
export const APP_ROLES: { id: AppRole; label: string; can: string }[] = [
  { id: 'admin', label: 'Admin', can: 'Manages people and roles, starts trips and can add themselves to any trip.' },
  { id: 'collaborator', label: 'Collaborator', can: 'Starts their own trips and invites people to them.' },
  { id: 'user', label: 'User', can: 'Takes part in the trips they are invited to.' },
];

export interface Person {
  email: string;
  name: string;
  role: AppRole;
  permanent: boolean;
  banned: boolean;
  /** When they last opened the app; 0 if never. */
  seenAt: number;
  trips: Access[];
}

export interface Lists {
  admins: { id: string; permanent?: boolean }[];
  people: { id: string; role: 'collaborator' | 'user' }[];
  bans: { id: string }[];
  seen: { id: string; name: string; at: number }[];
  access: Access[];
}

/** Everyone who may use the app or is blocked from it: invited by an admin or on a trip's guest list. */
export function listPeople({ admins, people, bans, seen, access }: Lists): Person[] {
  const emails = new Set([...admins, ...people, ...bans].map((x) => x.id).concat(access.map((a) => a.email)));
  return [...emails]
    .map((email) => {
      const admin = admins.find((a) => a.id === email);
      const was = seen.find((s) => s.id === email);
      return {
        email,
        // Before they have signed in, the address is all there is to go by.
        name: was?.name || email.split('@')[0].replace(/^./, (c) => c.toUpperCase()),
        role: admin ? 'admin' : (people.find((p) => p.id === email)?.role ?? 'user'),
        permanent: !!admin?.permanent,
        banned: bans.some((b) => b.id === email),
        seenAt: was?.at ?? 0,
        trips: access.filter((a) => a.email === email),
      } satisfies Person;
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email));
}

export interface TripEntry {
  name?: string;
  organizers?: string[];
  people?: number;
  activeAt?: number;
  deleted?: boolean;
}

export interface TripRow {
  id: string;
  name: string;
  organizers: string[];
  people: number;
  activeAt: number;
  deleted: boolean;
}

/** Every trip there is. One that nobody has opened since it could be listed shows what its guest list says. */
export function listTrips(directory: (TripEntry & { id: string })[], access: Access[]): TripRow[] {
  const ids = new Set(directory.map((d) => d.id).concat(access.map((a) => a.tripId)));
  return [...ids]
    .map((id) => {
      const entry = directory.find((d) => d.id === id);
      const list = access.filter((a) => a.tripId === id);
      return {
        id,
        name: entry?.name || 'Unnamed trip',
        organizers: entry?.organizers ?? list.filter((a) => manages(a.role)).map((a) => a.email),
        people: entry?.people ?? list.length,
        activeAt: entry?.activeAt ?? 0,
        deleted: !!entry?.deleted,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** The addresses in what was typed or pasted, once each, and whatever was not one. */
export function readEmails(text: string) {
  const parts = text
    .split(/[\s,;<>()]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const emails = [...new Set(parts.filter((p) => /^[^@"']+@[^@"']+\.[^@"'.]+$/.test(p)))];
  return { emails, wrong: parts.filter((p) => !emails.includes(p) && p.includes('@')) };
}
