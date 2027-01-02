// What is shown where a part of the app has failed, from a single card to the whole screen. Each is
// drawn with as little as possible, so that it does not fail for the same reason.
import { useEffect, useState, type ReactNode } from 'react';
import { loadWithoutSaved, withoutSaved } from '../data/firebase.ts';
import { report, startWithoutSaved } from '../domain/failures.ts';
import { Boundary, type Caught } from './Boundary.tsx';
import { Icon, Modal } from './bits.tsx';
import { PageHead } from './PageHead.tsx';
import { dismissSplash } from './splash.ts';

interface Trouble extends Caught {
  /** Which part it was, for the report: "the route". */
  part: string;
}

/** For whoever is asked to help. */
function Details({ error, where, part }: Trouble) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(report({ error, where, part, path: location.pathname, version: __APP_VERSION__, browser: navigator.userAgent })).then(
      () => setCopied(true),
      () => {},
    );
  return (
    <>
      <button type="button" className="link small fail-details" onClick={copy}>
        {copied ? 'Copied' : 'Copy details'}
      </button>
      <span className="sr" role="status">
        {copied && 'Details copied'}
      </span>
    </>
  );
}

const Mark = () => (
  <span className="ask-mark fail-mark" aria-hidden="true">
    <Icon name="alert" size={28} />
  </span>
);

const reload = () => location.reload();

const RESTARTED = 'restarted-after-failure';

/** A fresh start from the trips. If that was just done and did not help, the saved copy is passed over too. */
function restart() {
  let without = false;
  try {
    without = startWithoutSaved(Number(sessionStorage.getItem(RESTARTED)), Date.now(), navigator.onLine) && !withoutSaved;
    sessionStorage.setItem(RESTARTED, String(Date.now()));
  } catch {
    // Storage is blocked: a plain restart.
  }
  // Where it failed may be what fails.
  history.replaceState(null, '', '/');
  if (without) loadWithoutSaved();
  else location.reload();
}

/** The one way on: first the failed part is drawn again, and where that did not help, something bigger. */
const Way = ({ tries, retry, next = reload, label = 'Reload the app' }: Caught & { next?: () => void; label?: string }) => (
  <button type="button" className="btn ask-yes" onClick={tries ? next : retry}>
    {tries ? label : 'Try again'}
  </button>
);

/** One card of a page, in the place of what it would have shown. */
function PartFailed(t: Trouble) {
  return (
    <section className="panel fail-part" role="alert">
      <span className="fail-icon" aria-hidden="true">
        <Icon name="alert" size={20} />
      </span>
      <div>
        <h3>Couldn’t show {t.part}</h3>
        <p className="small soft">{t.tries ? 'That didn’t help. Reloading the app might.' : 'Everything else still works.'}</p>
      </div>
      <button type="button" className="btn quiet small" onClick={t.tries ? reload : t.retry}>
        {t.tries ? 'Reload' : 'Try again'}
      </button>
    </section>
  );
}

/** A page within the app: the bar and the tabs around it stay. */
function PageFailed({ title, ...t }: Trouble & { title?: string }) {
  return (
    <div className="stack">
      {title && <PageHead title={title} />}
      <section className="panel ask fail-page" role="alert">
        <Mark />
        <h2>This page isn’t working</h2>
        <p>{t.tries ? 'That didn’t help. Reloading the app might.' : 'Something on it went wrong. The rest of the app still works.'}</p>
        <Way {...t} />
        <Details {...t} />
      </section>
    </div>
  );
}

/** A window over the page, which can always be put away. */
function WindowFailed({ onClose, ...t }: Trouble & { onClose: () => void }) {
  return (
    <Modal label="This didn’t open" focus=".ask-yes" onClose={onClose}>
      <div className="ask fail-window" role="alert">
        <Mark />
        <h2>This didn’t open</h2>
        <p>{t.tries ? 'That didn’t help. Reloading the app might.' : 'Something in this window went wrong.'}</p>
        <Way {...t} />
        <Details {...t} />
      </div>
    </Modal>
  );
}

/** Nothing else is left: the whole screen, whatever was on it. */
function ScreenFailed(t: Trouble) {
  // The launch screen waits for the app, which will not come. It may bring a newer version that works.
  useEffect(() => void dismissSplash(), []);
  return (
    <main className="page empty fail-screen" data-title="Trip Journal">
      <section className="panel ask" role="alert">
        <Mark />
        <h1>Something went wrong</h1>
        <p>Your trips are safe.</p>
        <Way {...t} next={restart} label="Restart the app" />
        <Details {...t} />
      </section>
    </main>
  );
}

/** One card or section. `part` completes "Couldn’t show …". */
export const PartGuard = ({ part, children }: { part: string; children: ReactNode }) => <Boundary fallback={(c) => <PartFailed {...c} part={part} />}>{children}</Boundary>;

/** What a page shows inside the app's frame. `title` heads it, as it would have itself. */
export const PageGuard = ({ on, title, children }: { on?: string; title?: string; children: ReactNode }) => (
  <Boundary on={on} fallback={(c) => <PageFailed {...c} part={title ?? 'page'} title={title} />}>
    {children}
  </Boundary>
);

/** A window over the page. */
export const WindowGuard = ({ on, part, onClose, children }: { on?: string; part: string; onClose: () => void; children: ReactNode }) => (
  <Boundary on={on} fallback={(c) => <WindowFailed {...c} part={part} onClose={onClose} />}>
    {children}
  </Boundary>
);

/** A button in the bar: a small one in its place, which tries again. */
export const ButtonGuard = ({ label, children }: { label: string; children: ReactNode }) => (
  <Boundary
    fallback={({ retry }) => (
      <button type="button" className="icon-btn fail-button" aria-label={`${label} isn’t working. Try again`} title={`${label} isn’t working. Try again`} onClick={retry}>
        <Icon name="alert" size={18} />
      </button>
    )}
  >
    {children}
  </Boundary>
);

/** What nobody misses: scenery, and work in the background. */
export const QuietGuard = ({ children }: { children: ReactNode }) => <Boundary fallback={() => null}>{children}</Boundary>;

/** Everything. `beside` is shown along with it, such as a newer version that may put it right. */
export const ScreenGuard = ({ on, part, beside, children }: { on?: string; part: string; beside?: ReactNode; children: ReactNode }) => (
  <Boundary
    on={on}
    fallback={(c) => (
      <>
        <ScreenFailed {...c} part={part} />
        {beside}
      </>
    )}
  >
    {children}
  </Boundary>
);
