import { useSyncExternalStore } from 'react';

/** A change on its way to the server. */
export interface Waiting { id: string; what: string; at: number; /** What exactly changed. */ detail?: string; icon?: string }
export interface Notice { id: number; text: string; tone: 'bad' | 'good' }
interface SyncState { waiting: Waiting[]; notice: Notice | null; online: boolean }

const KEY = 'waiting';
/** The list outlives the app being closed, as the writes themselves do in the on-device database. */
function stored(): Waiting[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Waiting[]; } catch { return []; }
}
let state: SyncState = { waiting: stored(), notice: null, online: navigator.onLine };
let notices = 0;
/** What was still waiting when the app was opened. */
const leftOver = new Set(state.waiting.map((w) => w.id));
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  if (patch.waiting) try { localStorage.setItem(KEY, JSON.stringify(patch.waiting)); } catch { /* storage full or blocked */ }
  listeners.forEach((l) => l());
};
addEventListener('online', () => set({ online: true }));
addEventListener('offline', () => set({ online: false }));
const sent = (ids: Set<string>) => state.waiting.filter((w) => !ids.has(w.id));

/**
 * Every write goes through here so nothing fails silently. Firestore resolves a
 * write only once the server has it, so "waiting" also covers being offline.
 */
export function save(write: Promise<unknown>, what: string, detail?: string, icon?: string): Promise<boolean> {
  const id = crypto.randomUUID();
  set({ waiting: [...state.waiting, { id, what, detail, icon, at: Date.now() }], notice: state.notice?.tone === 'bad' ? null : state.notice });
  return write.then(
    () => { set({ waiting: sent(new Set([id])) }); return true; },
    (e: { code?: string }) => {
      console.error(e);
      set({ waiting: sent(new Set([id])) });
      reportError(e.code === 'paused' ? PAUSED : e.code === 'permission-denied'
        ? `${what} was not saved. You may no longer have access, or voting has closed.`
        : `${what} was not saved. Check your connection and try again.`);
      return false;
    });
}

/** Writes from an earlier visit have no promise here: `flushed` settles once the server has them all. */
export function followLeftOver(flushed: Promise<void>) {
  if (leftOver.size) flushed.then(() => set({ waiting: sent(leftOver) }), () => {});
}
/** What is said when maintenance keeps a change from being made. */
export const PAUSED = 'Changes are paused for maintenance. Nothing was saved.';
export const forgetWaiting = () => set({ waiting: [] });

/** Something worth a word: what went wrong stays until it is read, what went right leaves by itself. */
export const notify = (text: string, tone: Notice['tone'] = 'good') => set({ notice: { id: ++notices, text, tone } });
export const reportError = (message: string) => notify(message, 'bad');
export const clearNotice = () => set({ notice: null });
/** What the loading screen is still waiting for, to name it if that takes too long. */
export const loading = { step: 'your sign-in' };

export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
