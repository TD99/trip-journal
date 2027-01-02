import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { updateTrip } from '../data/actions.ts';
import { reportError, useSync } from '../data/sync.ts';
import { ask } from '../data/ask.ts';
import { driveFolder } from '../domain/drive.ts';
import { tidyLink } from '../domain/links.ts';
import type { Folder } from '../domain/types.ts';
import { Icon, Modal } from './bits.tsx';
import { phone } from './native.ts';
import { Fab } from './Fab.tsx';
import { WindowGuard } from './Guard.tsx';
import { PageHead } from './PageHead.tsx';
import { discardQuestion, PickedUp, useDraft, useKeepDraft } from './drafts.tsx';
import { useSheet } from './useSheet.ts';
import { stable } from '../domain/drafts.ts';

/**
 * Folders are named and arranged here; only the files inside one are shown by
 * Google. Who sees what in them is decided by each folder's sharing in Drive.
 */
export function Files() {
  const { trip, canEdit } = useTrip();
  const { online } = useSync();
  const [params, setParams] = useSearchParams();
  const { sheet, show, hide } = useSheet();
  const folders = trip.folders ?? [];
  const open = folders.find((f) => f.id === params.get('folder')) ?? folders[0];
  const id = driveFolder(open?.link);
  const url = (folder: string) => `https://drive.google.com/drive/folders/${folder}`;
  // Google's embedded view is unusable on a narrow screen, so phones go to the Drive app.
  const narrow = phone();
  return (
    <div className="stack files">
      <PageHead title="Files">
        {id && !narrow && (
          <a className="icon-btn" href={url(id)} target="_blank" rel="noreferrer noopener" aria-label="Open in Drive" title="Open in Drive">
            <Icon name="out" size={18} />
          </a>
        )}
        {canEdit && <Fab label="Edit folders" icon="pen" onClick={() => show('folders')} />}
      </PageHead>
      {!folders.length ? (
        <div className="panel empty">
          <h2>No folders yet</h2>
        </div>
      ) : narrow ? (
        <ul className="panel folder-list">
          {folders.map((f) => (
            <li key={f.id}>
              <a href={url(driveFolder(f.link) ?? '')} target="_blank" rel="noreferrer noopener">
                <Icon name="folder" />
                <span>{f.name}</span>
                <Icon name="out" size={16} />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="chips scroll" role="group" aria-label="Folders">
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip"
                aria-pressed={f.id === open?.id}
                onClick={() => {
                  if (f.id !== open?.id) setParams({ folder: f.id });
                }}
              >
                {f.name}
              </button>
            ))}
          </div>
          {!online ? (
            <div className="panel empty">
              <h2>Files need a connection</h2>
            </div>
          ) : (
            id && <iframe key={id} title={`Files in ${open!.name}`} src={`https://drive.google.com/embeddedfolderview?id=${id}#grid`} />
          )}
        </>
      )}
      {sheet === 'folders' && canEdit && (
        <WindowGuard part="editing the folders" onClose={hide}>
          <FolderEditor onClose={hide} />
        </WindowGuard>
      )}
    </div>
  );
}

const DISCARD = discardQuestion(undefined, 'The folders stay as they were.');
const blank = () => ({ id: crypto.randomUUID(), name: '', link: '' });

function FolderEditor({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip();
  const kept = useDraft<Folder[]>(trip.id, 'folders', trip.folders ?? []);
  const [before, setBefore] = useState(() => kept.base());
  const stored = () => (trip.folders?.length ? trip.folders : [blank()]);
  const [draft, setDraft] = useState<Folder[]>(() => kept.value ?? stored());
  const typed = stable(draft) !== before && draft.some((f) => f.name || f.link);
  useKeepDraft(kept, typed ? draft : null);
  const close = () => {
    kept.clear();
    onClose();
  };
  const set = (id: string, patch: Partial<Folder>) => setDraft((d) => d.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const discard = async () => {
    if (!typed || (await ask(DISCARD))) close();
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (draft.some((f) => !f.name.trim())) return reportError('Each folder needs a name.');
    if (draft.some((f) => !driveFolder(tidyLink(f.link)))) return reportError('Each folder needs a Google Drive folder link.');
    if (stable(trip.folders ?? []) !== before && !(await ask({ title: 'Replace their folders?', text: 'Someone else changed the folders while you were editing.', yes: 'Replace with mine' }))) return;
    updateTrip(trip, { folders: draft.map((f) => ({ ...f, name: f.name.trim(), link: tidyLink(f.link) })) });
    close();
  };
  return (
    <Modal
      label="Edit folders"
      onClose={discard}
      footer={
        <button className="btn solid block" form="folder-form">
          Save folders
        </button>
      }
    >
      <h2>Edit folders</h2>
      <PickedUp
        draft={kept}
        question={DISCARD}
        onStartOver={() => {
          setBefore(stable(trip.folders ?? []));
          setDraft(stored());
        }}
      />
      <form id="folder-form" className="form" onSubmit={submit}>
        {draft.map((f) => (
          <fieldset key={f.id} className="stop">
            <div className="stop-name">
              <input aria-label="Folder name" placeholder="Folder name" required maxLength={40} value={f.name} onChange={(e) => set(f.id, { name: e.target.value })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${f.name || 'folder'}`} title="Remove folder" onClick={() => setDraft(draft.filter((x) => x.id !== f.id))}>
                <Icon name="x" size={18} />
              </button>
            </div>
            <input type="text" inputMode="url" aria-label={`${f.name} Drive link`} placeholder="Drive folder link" required value={f.link} onChange={(e) => set(f.id, { link: e.target.value })} />
          </fieldset>
        ))}
        <button type="button" className="btn quiet" disabled={draft.length >= 20} onClick={() => setDraft([...draft, blank()])}>
          <Icon name="plus" size={18} />
          Add a folder
        </button>
      </form>
    </Modal>
  );
}
