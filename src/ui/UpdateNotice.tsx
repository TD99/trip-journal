import { useState } from 'react';
import { Icon } from './bits.tsx';
import { useUpdate } from './update.ts';
import { updateNow } from './splash.ts';

/** Says that a newer version is ready; taking it is up to the person. */
export function UpdateNotice() {
  const worker = useUpdate();
  const [later, setLater] = useState<ServiceWorker | null>(null);
  const [busy, setBusy] = useState(false);
  // While the launch screen is up, it does the updating.
  if (!worker || worker === later || document.getElementById('splash')?.classList.contains('updating')) return null;
  return (
    <div className="update" role="status">
      <span className={busy ? 'update-icon busy' : 'update-icon'}>
        <Icon name="update" size={20} />
      </span>
      <span className="update-text">
        <strong>{busy ? 'Updating' : 'Update available'}</strong>
        <small>Takes a few seconds</small>
      </span>
      <button
        type="button"
        className="btn solid small"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void updateNow(worker);
        }}
      >
        Update
      </button>
      <button type="button" className="icon-btn" aria-label="Later" title="Later" disabled={busy} onClick={() => setLater(worker)}>
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}
