// What the admin center's pages share.
import type { ReactNode } from 'react';
import { APP_ROLES } from '../domain/people.ts';
import { Icon, type IconName } from './bits.tsx';
import { rows } from './Skeleton.tsx';

export const roleName = (id: string) => APP_ROLES.find((r) => r.id === id)?.label ?? id;

/** While a list is on its way: rows of the shape it will have. */
export const Loading = () => (
  <div className="stack tight sk-screen" role="status" aria-label="Loading">
    {rows(4)}
  </div>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="panel empty">
    <h2>{title}</h2>
    {children && <p>{children}</p>}
  </div>
);

export interface Choice<T extends string> {
  id: T;
  label: string;
  can: string;
}

/** One of a few roles, each saying what it can do. */
export function RolePick<T extends string>({ legend, options, value, disabled, onPick }: { legend: string; options: Choice<T>[]; value: T; disabled?: boolean; onPick: (id: T) => void }) {
  return (
    <fieldset className="pick">
      <legend>{legend}</legend>
      <div className="options column">
        {options.map((o) => (
          <button key={o.id} type="button" className="option" aria-pressed={value === o.id} disabled={disabled} onClick={() => value !== o.id && onPick(o.id)}>
            <span className="option-icon">
              <Icon name={value === o.id ? 'check' : (ROLE_ICON[o.id] ?? 'people')} size={18} />
            </span>
            <span>
              <strong>{o.label}</strong>
              <small>{o.can}</small>
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const ROLE_ICON: Record<string, IconName> = {
  launch: 'bolt',
  ask: 'help',
  admins: 'shield',
  collaborators: 'people',
  admin: 'gear',
  collaborator: 'plus',
  user: 'people',
  organizer: 'gear',
  helper: 'help',
  editor: 'pen',
  viewer: 'info',
};
