import { useSyncExternalStore } from 'react';

interface SyncState { pending: number; error: string | null; savedAt: number; online: boolean }
let state: SyncState = { pending: 0, error: null, savedAt: 0, online: navigator.onLine };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
addEventListener('online', () => set({ online: true }));
addEventListener('offline', () => set({ online: false }));

/**
 * Every write goes through here so nothing fails silently. Firestore resolves a
 * write only once the server has it, so "pending" also covers being offline.
 */
export function save(write: Promise<unknown>, what: string): Promise<boolean> {
  set({ pending: state.pending + 1, error: null });
  return write.then(
    () => { set({ pending: state.pending - 1, savedAt: Date.now() }); return true; },
    (e: { code?: string }) => {
      console.error(e);
      set({
        pending: state.pending - 1,
        error: e.code === 'permission-denied'
          ? `${what} was not saved. You may no longer have access, or voting has closed.`
          : `${what} was not saved. Check your connection and try again.`,
      });
      return false;
    });
}

export const reportError = (message: string) => set({ error: message });
export const clearError = () => set({ error: null });
export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
