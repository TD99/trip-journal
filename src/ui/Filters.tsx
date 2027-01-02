import { type ReactNode } from 'react';
import { Icon, Modal, type IconName } from './bits.tsx';
import { PageHead } from './PageHead.tsx';
import { WindowGuard } from './Guard.tsx';
import { useSheet } from './useSheet.ts';

export interface Option {
  id: string;
  label: string;
  count?: number;
  icon?: IconName;
}

/** A group of big toggles. Any number can be on; none means everything. */
export function Tiles({ label, options, selected, onToggle }: { label: string; options: Option[]; selected: string[]; onToggle: (id: string) => void }) {
  return (
    <fieldset className="tile-group">
      <legend>{label}</legend>
      <div className="options">
        {options.map((o) => {
          const on = selected.includes(o.id);
          return (
            <button key={o.id} type="button" className="option" aria-pressed={on} onClick={() => onToggle(o.id)}>
              {o.icon && (
                <span className="option-icon">
                  <Icon name={o.icon} size={18} />
                </span>
              )}
              <span>
                <strong>{o.label}</strong>
                {o.count !== undefined && (
                  <small>
                    {o.count} idea{o.count === 1 ? '' : 's'}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** The page's title row with the button that opens the filters; what is on shows below as chips to take off. */
export function FilterBar({
  title,
  tools,
  tabs,
  active,
  onClear,
  results,
  children,
}: {
  title: string;
  tools?: ReactNode;
  tabs: ReactNode;
  active: { key: string; label: string; remove: () => void }[];
  onClear: () => void;
  results: number;
  children: ReactNode;
}) {
  const { sheet, show, hide } = useSheet();
  return (
    <>
      <PageHead title={title}>{tools}</PageHead>
      <div className="tab-row">
        {tabs}
        <button type="button" className="icon-btn filter-button" aria-haspopup="dialog" aria-label="Filter" title="Filter" onClick={() => show('filter')}>
          <Icon name="filter" size={20} />
          {active.length > 0 && <span className="count">{active.length}</span>}
        </button>
      </div>
      {active.length > 0 && (
        <div className="filter-bar">
          {active.map((a) => (
            <button key={a.key} type="button" className="chip on" aria-label={`Remove filter ${a.label}`} onClick={a.remove}>
              {a.label}
              <Icon name="x" size={14} />
            </button>
          ))}
        </div>
      )}
      {sheet === 'filter' && (
        <WindowGuard part="the filter" onClose={hide}>
          <Modal
            label="Filter"
            onClose={hide}
            footer={
              <>
                <button type="button" className="btn solid block" onClick={hide}>
                  Show {results} idea{results === 1 ? '' : 's'}
                </button>
                {active.length > 0 && (
                  <button type="button" className="link small" onClick={onClear}>
                    Clear all
                  </button>
                )}
              </>
            }
          >
            <h2>Filter</h2>
            {children}
          </Modal>
        </WindowGuard>
      )}
    </>
  );
}
