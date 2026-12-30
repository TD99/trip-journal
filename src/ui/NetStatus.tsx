import { useEffect, useState } from 'react';
import { notify, useSync, type Waiting } from '../data/sync.ts';
import { retrySend } from '../data/firebase.ts';
import { Icon, Popover, type IconName } from './bits.tsx';

/** Saving is silent while it is quick; this is how long a change may wait before it is worth a word. */
const SLOW = 2500;

export const ago = (at: number) => {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : new Date(at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};

/** The very same change made several times over is one line; the newest first. */
const grouped = (list: Waiting[]) =>
  [
    ...list
      .reduce((m, w) => {
        const key = `${w.what}|${w.detail ?? ''}`;
        return m.set(key, { ...w, key, times: (m.get(key)?.times ?? 0) + 1 });
      }, new Map<string, Waiting & { key: string; times: number }>())
      .values(),
  ].sort((a, b) => b.at - a.at);

/** Asks for a new connection now, and says so if that did not help. */
function Retry() {
  const [state, setState] = useState<'idle' | 'trying' | 'failed'>('idle');
  const { waiting } = useSync();
  useEffect(() => {
    if (state !== 'trying') return;
    const t = setTimeout(() => setState('failed'), 5000);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    if (!waiting.length && state !== 'idle') notify('All changes sent');
  }, [waiting.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="net-retry">
      {state === 'failed' && <p role="status">Still no answer from the server. Your changes are kept.</p>}
      {/* Pressing it must not close the panel it is in. */}
      <button
        type="button"
        className="btn solid block"
        disabled={state === 'trying'}
        onClick={(e) => {
          e.stopPropagation();
          setState('trying');
          void retrySend().catch(() => setState('failed'));
        }}
      >
        {state === 'trying' ? (
          <>
            <i className="net-spin" />
            Trying…
          </>
        ) : (
          <>
            <Icon name="update" size={18} />
            Retry now
          </>
        )}
      </button>
    </div>
  );
}

/** Beside the account button: offline or slow to send, with what is still to go behind it. */
export function NetStatus({ className = 'right' }: { className?: string }) {
  const { online, waiting } = useSync();
  const [slow, setSlow] = useState(false);
  const first = waiting[0]?.at;
  useEffect(() => {
    if (first === undefined) return setSlow(false);
    const t = setTimeout(() => setSlow(true), Math.max(0, first + SLOW - Date.now()));
    return () => clearTimeout(t);
  }, [first]);
  const trouble = !online || (slow && waiting.length > 0);
  // Says once that it is over, then leaves.
  const [was, setWas] = useState(trouble);
  if (trouble && !was) setWas(true);
  useEffect(() => {
    if (trouble || !was) return;
    const t = setTimeout(() => setWas(false), 3500);
    return () => clearTimeout(t);
  }, [trouble, was]);
  if (!trouble && !was) return null;
  const state = !online ? 'off' : trouble ? 'sending' : 'done';
  const title = { off: 'Offline', sending: 'Sending', done: 'All sent' }[state];
  const count = waiting.length;
  return (
    <Popover
      className={`net ${state} ${className}`}
      label={count ? `${title}, ${count} waiting` : title}
      button={
        <>
          {state === 'sending' ? <i className="net-spin" /> : <Icon name={state === 'off' ? 'offline' : 'check'} size={17} />}
          <span>{title}</span>
          {count > 0 && <b>{count}</b>}
        </>
      }
    >
      <p className="net-head">
        <strong>{state === 'done' ? 'All sent' : state === 'off' ? 'You’re offline' : 'Sending your changes'}</strong>
      </p>
      {count > 0 && (
        <>
          <ul className="net-list">
            {grouped(waiting).map((w) => (
              <li key={w.key}>
                <i>
                  <Icon name={(w.icon ?? 'share') as IconName} size={18} />
                </i>
                <span>
                  <b>{w.what}</b>
                  {w.detail && <em>{w.detail}</em>}
                  <small>
                    {ago(w.at)}
                    {w.times > 1 && `, ${w.times} times`}
                  </small>
                </span>
              </li>
            ))}
          </ul>
          <Retry />
        </>
      )}
    </Popover>
  );
}
