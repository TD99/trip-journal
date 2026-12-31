import { useEffect, useState } from 'react';
import { wasSignedIn } from '../data/firebase.ts';
import { unseen } from '../domain/releases.ts';
import { RELEASES, type Release } from '../releases.ts';
import { Icon, Modal } from './bits.tsx';

const KEY = 'seen-version';
const running = __APP_VERSION__.split(' ')[0];

// Read as the app starts, before signing in is noted: someone already signed in has used an earlier
// version, even one from before this was kept. Anyone else is new, and nothing is news to them.
const seen = localStorage.getItem(KEY) ?? (wasSignedIn() ? '1.0.0' : running);
localStorage.setItem(KEY, seen);

/** After an update, says once what changed. */
export function WhatsNew() {
  const [news, setNews] = useState(() => unseen(RELEASES, localStorage.getItem(KEY) ?? seen, running));
  const clear = useSplashGone();
  const done = () => {
    localStorage.setItem(KEY, running);
    setNews([]);
  };
  // Fix releases without an entry pass quietly.
  useEffect(() => {
    if (!news.length) localStorage.setItem(KEY, running);
  }, [news.length]);
  if (!clear || !news.length) return null;
  return (
    <Modal
      label="What’s new"
      onClose={done}
      footer={
        <button type="button" className="btn solid block" onClick={done}>
          Continue
        </button>
      }
    >
      <h2>What’s new</h2>
      <News releases={news} />
    </Modal>
  );
}

/** What changed, release by release. Also asked about before an update is taken. */
export function News({ releases }: { releases: Release[] }) {
  return (
    <ul className="news">
      {releases.flatMap((r) =>
        r.items.map((item) => (
          <li key={`${r.version} ${item.title}`}>
            <span aria-hidden="true">
              <Icon name={item.icon} />
            </span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          </li>
        )),
      )}
    </ul>
  );
}

/** For someone who has just read what a version brings: it need not be said again after updating. */
export const markTold = (version: string) => localStorage.setItem(KEY, version);

/** A dialog would cover the launch screen, so it waits for that to leave. */
export function useSplashGone() {
  const [gone, setGone] = useState(() => !document.getElementById('splash'));
  useEffect(() => {
    if (gone) return;
    const watch = new MutationObserver(() => {
      if (!document.getElementById('splash')) setGone(true);
    });
    watch.observe(document.body, { childList: true });
    return () => watch.disconnect();
  }, [gone]);
  return gone;
}
