// Questions the app puts to the person in its own window, never the browser's.
import { useSyncExternalStore } from 'react';

export interface Question {
  title: string; text?: string;
  yes: string;
  /** Null where there is nothing to decide, only something to take note of. */
  no?: string | null;
  /** Something is lost or removed by saying yes. */
  danger?: boolean;
}
type Open = Question & { id: number; answer: (yes: boolean) => void };

let open: Open | null = null;
let count = 0;
const listeners = new Set<() => void>();
const show = (next: Open | null) => { open = next; listeners.forEach((l) => l()); };

/** Resolves to whether the person said yes. A newer question answers the one before it with no. */
export function ask(q: Question): Promise<boolean> {
  open?.answer(false);
  return new Promise((resolve) => {
    const id = ++count;
    show({ ...q, id, answer: (yes) => { if (open?.id === id) show(null); resolve(yes); } });
  });
}
export const useQuestion = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
