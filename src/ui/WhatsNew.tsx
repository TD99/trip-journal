import { useEffect, useState } from 'react';
import { wasSignedIn } from '../data/firebase.ts';
import { unseen } from '../domain/releases.ts';
import { RELEASES } from '../releases.ts';
import { Icon, Modal } from './bits.tsx';
import { useSheet } from './useSheet.ts';

const KEY = 'seen-version';
const running = __APP_VERSION__.split(' ')[0];

// Read as the app starts, before signing in is noted: someone already signed in has used an earlier
// version, even one from before this was kept. Anyone else is new, and nothing is news to them.
const seen = localStorage.getItem(KEY) ?? (wasSignedIn() ? '1.0.0' : running);
localStorage.setItem(KEY, seen);

const Items = ({ releases }: { releases: typeof RELEASES }) => (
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

/** The row in the account menu that opens all past releases. */
export function WhatsNewSetting() {
  const { show } = useSheet();
  return (
    <button type="button" className="pop-item" onClick={() => show('news')}>
      What’s new
    </button>
  );
}

/** Every release up to the one running, newest first. */
export function PastReleases() {
  const { sheet, hide } = useSheet();
  if (sheet !== 'news') return null;
  return (
    <Modal label="What’s new" onClose={hide}>
      <h2>What’s new</h2>
      {unseen(RELEASES, '0.0.0', running).map((r) => (
        <section key={r.version} className="stack tight">
          <p className="small soft">Version {r.version}</p>
          <Items releases={[r]} />
        </section>
      ))}
    </Modal>
  );
}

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
      <Items releases={news} />
    </Modal>
  );
}

/** A dialog would cover the launch screen, so it waits for that to leave. */
function useSplashGone() {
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
