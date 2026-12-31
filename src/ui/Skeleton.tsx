// What a screen looks like before its data arrives: the same shapes, in the same places, so nothing jumps when it does.
import { useEffect, useState } from 'react';
import { loadWithoutSaved, withoutSaved } from '../data/firebase.ts';
import { loading } from '../data/sync.ts';
import { Modal } from './bits.tsx';

const Box = ({ h, w, r, className = '' }: { h: number; w?: number | string; r?: number; className?: string }) => <i className={`sk ${className}`} style={{ height: h, width: w, borderRadius: r }} />;

const many = (n: number) => Array.from({ length: n }, (_, i) => i);
const head = (
  <div className="page-head">
    <Box h={34} w={170} />
    <Box h={40} w={84} r={999} />
  </div>
);
export const rows = (n: number) =>
  many(n).map((i) => (
    <div key={i} className="sk-row">
      <Box h={60} w={60} r={14} />
      <span>
        <Box h={16} w={`${70 - (i % 3) * 12}%`} />
        <Box h={12} w="40%" />
      </span>
    </div>
  ));

function Home() {
  return (
    <div className="stack">
      <Box h={260} r={28} />
      <div className="panel stack">
        <Box h={24} w={140} />
        {many(4).map((i) => (
          <div key={i} className="sk-row bare">
            <Box h={28} w={28} r={99} />
            <span>
              <Box h={16} w="55%" />
              <Box h={12} w="35%" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Calendar() {
  return (
    <div className="stack">
      <Box h={34} w={170} />
      <Box h={52} r={14} />
      <Box h={64} r={22} />
      <Box h={20} w={150} />
      <div className="week">
        {many(35).map((i) => (
          <Box key={i} h={60} r={10} />
        ))}
      </div>
    </div>
  );
}

function Discover() {
  return (
    <div className="stack tight">
      {head}
      <Box h={14} w={120} />
      <Box h={6} />
      <div className="deck">
        <i className="sk fill" />
      </div>
      <div className="sk-answers">
        {[52, 66, 52].map((s, i) => (
          <Box key={i} h={s} w={s} r={99} />
        ))}
      </div>
    </div>
  );
}

function Results() {
  return (
    <div className="stack">
      {head}
      <Box h={52} r={14} />
      <Box h={240} r={22} />
      <div className="grid2">
        <Box h={180} r={22} />
        <Box h={180} r={22} />
      </div>
      {rows(3)}
    </div>
  );
}

function Admin() {
  return (
    <div className="stack">
      {head}
      <Box h={46} r={14} />
      {rows(4)}
    </div>
  );
}

const SCREENS: Record<string, () => React.ReactNode> = { calendar: Calendar, discover: Discover, results: Results };

const PATIENCE = 8_000;

/** Waiting this long is not normal: say what for, and give a way on. */
function Stuck() {
  const [report, setReport] = useState<{ step: string; server: string } | null>(null);
  useEffect(() => {
    let gone = false;
    const wait = setTimeout(async () => {
      const server = !navigator.onLine
        ? 'offline'
        : await fetch('https://firestore.googleapis.com/', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(
            () => 'reachable',
            () => 'not reachable',
          );
      if (gone) return;
      // With the server there to ask, it is the copy on this device that hangs: go past it.
      if (server === 'reachable' && !withoutSaved && loading.step !== 'your sign-in') return loadWithoutSaved();
      setReport({ step: loading.step, server });
    }, PATIENCE);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, []);
  if (!report) return null;
  return (
    <Modal label="This is taking too long" focus=".ask-yes">
      <div className="ask stuck">
        <h2>This is taking too long</h2>
        <button type="button" className="btn ask-yes" onClick={() => location.reload()}>
          Try again
        </button>
        {!withoutSaved && (
          <button type="button" className="btn quiet" onClick={loadWithoutSaved}>
            Try without saved data
          </button>
        )}
        {/* For whoever is asked to help: a screenshot says where it hangs. */}
        <small>{[report.step, `server ${report.server}`, __APP_VERSION__].join(' · ')}</small>
      </div>
    </Modal>
  );
}

/** Picks the shape from the address, since nothing else is known yet. */
export function Skeleton() {
  const [, kind, , screen = ''] = location.pathname.split('/');
  const status = (
    <p className="sr" role="status">
      Loading
    </p>
  );
  if (kind !== 't' && kind !== 'admin') {
    return (
      <main className="page stack sk-screen">
        {status}
        <Stuck />
        <div aria-hidden="true" className="stack">
          {head}
          <Box h={170} r={28} />
          <Box h={170} r={28} />
        </div>
      </main>
    );
  }
  const Screen = kind === 'admin' ? Admin : (SCREENS[screen] ?? Home);
  return (
    <div className="app sk-screen">
      {status}
      <Stuck />
      <header className="top" aria-hidden="true">
        <Box h={26} w={140} />
        <Box h={32} w={32} r={99} />
      </header>
      <main className="page" aria-hidden="true">
        <Screen />
      </main>
      <div className="tabs" aria-hidden="true">
        <div className="side-only">
          <Box h={26} w={140} />
        </div>
        {many(4).map((i) => (
          <div key={i} className="tab">
            <Box h={22} w={22} r={7} />
            <Box h={10} w={46} />
          </div>
        ))}
      </div>
    </div>
  );
}
