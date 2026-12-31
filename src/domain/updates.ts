// When a newer version is taken. The page decides: the browser only ever checks the script of the
// version it already has, which a newer deployment no longer serves (see vite.config.ts).
import type { Release } from '../releases.ts';
import { compare } from './releases.ts';
import type { PublicSettings } from './settings.ts';

/** What the site serves now, from /version.json. */
export interface Latest {
  version: string;
  /** Differs between any two builds, also of the same version. */
  build: string;
  /** The script of its service worker. */
  worker: string;
  releases: Release[];
}

export function readLatest(raw: unknown): Latest | null {
  const r = raw as Partial<Latest> | null;
  // The name goes into a script address, so nothing but a plain file name of ours passes.
  if (!r || typeof r.version !== 'string' || typeof r.build !== 'string' || typeof r.worker !== 'string' || !/^sw-[\w.-]+\.js$/.test(r.worker)) return null;
  return { version: r.version, build: r.build, worker: r.worker, releases: Array.isArray(r.releases) ? r.releases : [] };
}

/** Whether this version is too old to go on with, and the newer one would mend that. */
export const required = (minVersion: string, running: string, latest: string) => !!minVersion && compare(running, minVersion) < 0 && compare(latest, minVersion) >= 0;

export interface Situation {
  settings: PublicSettings;
  running: { version: string; build: string };
  latest: Latest | null;
  /** Until when "Later" was said. */
  quietUntil: number;
  now: number;
  /** The app is just starting, so nothing is being done that an update could interrupt. */
  launching: boolean;
  /** A phone or tablet, which shows a launch screen to update behind. */
  launchScreen: boolean;
}

/** `install` takes it at once, `ask` opens the question, `offer` shows the small notice. */
export type Step = 'none' | 'install' | 'ask' | 'offer';

export function nextStep({ settings, running, latest, quietUntil, now, launching, launchScreen }: Situation): Step {
  if (!latest || latest.build === running.build) return 'none';
  if (launching && required(settings.minVersion, running.version, latest.version)) return 'install';
  if (settings.updates === 'ask') return now < quietUntil ? 'none' : 'ask';
  return launching && launchScreen ? 'install' : 'offer';
}
