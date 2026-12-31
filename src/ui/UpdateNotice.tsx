import { useState } from 'react';
import { useSettings } from '../data/settings.ts';
import { reportError } from '../data/sync.ts';
import { unseen } from '../domain/releases.ts';
import { nextStep, type Latest } from '../domain/updates.ts';
import { Icon, Modal } from './bits.tsx';
import { updateNow } from './splash.ts';
import { putOff, quietUntil, running, useUpdate } from './update.ts';
import { markTold, News, useSplashGone } from './WhatsNew.tsx';

/** Says that a newer version is there; taking it is up to the person. How much it says is a setting. */
export function UpdateNotice() {
  const latest = useUpdate();
  const { pub } = useSettings();
  const [dismissed, setDismissed] = useState('');
  const [busy, setBusy] = useState(false);
  // While the launch screen is up, it does the updating.
  const started = useSplashGone();
  if (!latest || !started) return null;
  const step = nextStep({ settings: pub, running, latest, quietUntil: quietUntil(), now: Date.now(), launching: false, launchScreen: false });
  if (step === 'none' || (step === 'offer' && dismissed === latest.build)) return null;
  const later = () => {
    if (step === 'ask') putOff();
    setDismissed(latest.build);
  };
  const update = async () => {
    setBusy(true);
    try {
      if (step === 'ask') markTold(latest.version);
      await updateNow(latest);
    } catch {
      setBusy(false);
      reportError('Couldn’t update. Check your connection and try again.');
    }
  };
  if (step === 'ask') return <Ask latest={latest} busy={busy} onUpdate={update} onLater={later} />;
  return (
    <div className="update" role="status">
      <span className={busy ? 'update-icon busy' : 'update-icon'}>
        <Icon name="update" size={20} />
      </span>
      <span className="update-text">
        <strong>{busy ? 'Updating' : 'Update available'}</strong>
        <small>Takes a few seconds</small>
      </span>
      <button type="button" className="btn solid small" disabled={busy} onClick={update}>
        Update
      </button>
      <button type="button" className="icon-btn" aria-label="Later" title="Later" disabled={busy} onClick={later}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}

/** "Ask first": what the newer version brings, and the choice. */
function Ask({ latest, busy, onUpdate, onLater }: { latest: Latest; busy: boolean; onUpdate: () => void; onLater: () => void }) {
  const news = unseen(latest.releases, running.version, latest.version);
  return (
    <Modal
      label="Update available"
      onClose={busy ? undefined : onLater}
      footer={
        <div className="two-up">
          <button type="button" className="btn quiet" disabled={busy} onClick={onLater}>
            Later
          </button>
          <button type="button" className="btn solid ask-yes" disabled={busy} onClick={onUpdate}>
            {busy ? 'Updating…' : 'Update'}
          </button>
        </div>
      }
    >
      <h2>Update available</h2>
      {news.length ? <News releases={news} /> : <p>Fixes and small improvements.</p>}
    </Modal>
  );
}
