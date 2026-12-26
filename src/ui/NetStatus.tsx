import { useEffect, useState } from 'react';
import { useSync, type Waiting } from '../data/sync.ts';
import { Icon, Popover } from './bits.tsx';

/** Saving is silent while it is quick; this is how long a change may wait before it is worth a word. */
const SLOW = 2500;

const ago = (at: number) => {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : new Date(at).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};

/** The same change made several times over is one line. */
const grouped = (list: Waiting[]) => [...list.reduce((m, w) => m.set(w.what, { ...w, times: (m.get(w.what)?.times ?? 0) + 1 }), new Map<string, Waiting & { times: number }>()).values()];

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
    <Popover className={`net ${state} ${className}`} label={count ? `${title}, ${count} waiting` : title}
      button={<>{state === 'sending' ? <i className="net-spin" /> : <Icon name={state === 'off' ? 'offline' : 'check'} size={17} />}<span>{title}</span>{count > 0 && <b>{count}</b>}</>}>
      <p className="pop-note"><strong>{state === 'done' ? 'All sent' : state === 'off' ? 'You’re offline' : 'Sending your changes'}</strong>
        {count > 0 && <><br />{state === 'off' ? 'Saved here, sent when you reconnect.' : 'Waiting for the server.'}</>}</p>
      {count > 0
        ? <ul className="net-list">{grouped(waiting).map((w) => (
          <li key={w.what}><Icon name="share" size={18} /><span>{w.what}<small>{ago(w.at)}</small></span>{w.times > 1 && <b>×{w.times}</b>}</li>
        ))}</ul>
        : <p className="net-none">Nothing waiting to be sent.</p>}
    </Popover>
  );
}
