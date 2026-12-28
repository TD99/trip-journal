import { useQuestion } from '../data/ask.ts';
import { Icon, Modal } from './bits.tsx';

/** The one window for every yes-or-no. Over whatever is open, a sheet on a phone. */
export function Asker() {
  const q = useQuestion();
  if (!q) return null;
  return (
    <Modal key={q.id} label={q.title} focus=".ask-no, .ask-yes" onClose={() => q.answer(false)}>
      <div className={`ask ${q.danger ? 'danger' : ''}`}>
        <span className="ask-mark" aria-hidden="true">
          <Icon name={q.danger ? 'alert' : q.no === null ? 'info' : 'help'} size={28} />
        </span>
        <h2>{q.title}</h2>
        {q.text && <p>{q.text}</p>}
        <button type="button" className="btn ask-yes" onClick={() => q.answer(true)}>
          {q.yes}
        </button>
        {q.no !== null && (
          <button type="button" className="btn quiet ask-no" onClick={() => q.answer(false)}>
            {q.no ?? 'Cancel'}
          </button>
        )}
      </div>
    </Modal>
  );
}
