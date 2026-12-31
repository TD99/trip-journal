// The settings an admin changes for the whole app, without a release. Anything missing or
// unreadable counts as the default, so a half-written or older document never breaks a device.
import { isDay } from './dates.ts';
import type { Day } from './types.ts';

export type UpdateMode = 'launch' | 'ask';
export type Creators = 'admins' | 'collaborators';
export interface Announcement {
  text: string;
  /** The last day it shows. */
  until: Day;
}

/** Readable by anyone: needed before signing in. */
export interface PublicSettings {
  updates: UpdateMode;
  /** Anything older updates on launch, whatever `updates` says. '' for none. */
  minVersion: string;
  /** Whether someone who is not invited may ask to be let in. */
  requests: boolean;
}

/** Readable by those who are signed in. */
export interface AppSettings {
  announcement: Announcement | null;
  /** The app can be read but not changed. */
  maintenance: boolean;
  createTrips: Creators;
}

export const PUBLIC: PublicSettings = { updates: 'launch', minVersion: '', requests: true };
export const APP: AppSettings = { announcement: null, maintenance: false, createTrips: 'collaborators' };
export const ANNOUNCEMENT_MAX = 200;

const isVersion = (v: unknown): v is string => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v);

export function readPublic(raw: unknown): PublicSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    updates: r.updates === 'ask' ? 'ask' : PUBLIC.updates,
    minVersion: isVersion(r.minVersion) ? r.minVersion : PUBLIC.minVersion,
    requests: typeof r.requests === 'boolean' ? r.requests : PUBLIC.requests,
  };
}

export function readApp(raw: unknown): AppSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const a = r.announcement as Partial<Announcement> | null | undefined;
  return {
    announcement: a && typeof a.text === 'string' && a.text && typeof a.until === 'string' && isDay(a.until) ? { text: a.text, until: a.until } : null,
    maintenance: r.maintenance === true,
    createTrips: r.createTrips === 'admins' ? 'admins' : APP.createTrips,
  };
}

/** Whether an announcement still shows on a day. */
export const current = (a: Announcement | null, today: Day) => (a && a.until >= today ? a : null);

/** Tells one announcement from the next, so that dismissing one does not hide the one after. */
export const announcementId = (a: Announcement) => `${a.until}|${a.text}`;
