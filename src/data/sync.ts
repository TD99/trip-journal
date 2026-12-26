import { useSyncExternalStore } from 'react';

/** A change on its way to the server. */
export interface Waiting { id: string; what: string; at: number }
interface SyncState { waiting: Waiting[]; error: string | null; online: boolean }

const KEY = 'waiting';
/** The list outlives the app being closed, as the writes themselves do in the on-device database. */
function stored(): Waiting[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Waiting[]; } catch { return []; }
}
let state: SyncState = { waiting: stored(), error: null, online: navigator.onLine };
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
export function save(write: Promise<unknown>, what: string): Promise<boolean> {
  const id = crypto.randomUUID();
  set({ waiting: [...state.waiting, { id, what, at: Date.now() }], error: null });
  return write.then(
    () => { set({ waiting: sent(new Set([id])) }); return true; },
    (e: { code?: string }) => {
      console.error(e);
      set({
        waiting: sent(new Set([id])),
        error: e.code === 'permission-denied'
          ? `${what} was not saved. You may no longer have access, or voting has closed.`
          : `${what} was not saved. Check your connection and try again.`,
      });
      return false;
    });
}

/** Writes from an earlier visit have no promise here: `flushed` settles once the server has them all. */
export function followLeftOver(flushed: Promise<void>) {
  if (leftOver.size) flushed.then(() => set({ waiting: sent(leftOver) }), () => {});
}
export const forgetWaiting = () => set({ waiting: [] });

export const reportError = (message: string) => set({ error: message });
export const clearError = () => set({ error: null });
export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
