// Every change to the database goes through here, so that nothing is written during maintenance,
// not even to the copy on this device, where it would show and then vanish.
import type { WriteBatch } from 'firebase/firestore';
import { paused } from './settings.ts';
import { PAUSED, reportError } from './sync.ts';

export const commit = (batch: WriteBatch) => (paused() ? Promise.reject({ code: 'paused' }) : batch.commit());

/** For a form about to give up its draft: says why nothing will happen, so that the typing is kept. */
export function refusePaused() {
  if (paused()) reportError(PAUSED);
  return paused();
}
