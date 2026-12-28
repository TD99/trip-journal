// The audit log: what a change was, who made it, and what it replaced.

export type Kind = 'idea' | 'route' | 'files' | 'trip' | 'planning' | 'decision' | 'person' | 'rsvp' | 'calendar' | 'note' | 'vote';
export type Action = 'add' | 'edit' | 'remove' | 'restore';
export type Values = Record<string, unknown>;

export interface Change {
  kind: Kind;
  action: Action;
  /** What was changed: an idea, member or note target id. Empty where there is only one of it. */
  target: string;
  /** Its name at the time. */
  label: string;
  before: Values | null;
  after: Values | null;
}
export interface Entry extends Change {
  id: string;
  by: string;
  at: number;
}

export const GROUPS: { id: string; label: string; kinds: Kind[] }[] = [
  { id: 'plan', label: 'Plan', kinds: ['route', 'files', 'trip', 'planning', 'decision'] },
  { id: 'ideas', label: 'Ideas', kinds: ['idea'] },
  { id: 'people', label: 'People', kinds: ['person', 'rsvp'] },
  { id: 'calendar', label: 'Calendar', kinds: ['calendar'] },
  { id: 'notes', label: 'Notes', kinds: ['note'] },
  { id: 'votes', label: 'Answers', kinds: ['vote'] },
];

const plain = (v: unknown): v is Values => typeof v === 'object' && v !== null && !Array.isArray(v);
const flat = (v: Values | null, prefix = ''): Values => Object.fromEntries(Object.entries(v ?? {}).flatMap(([k, x]) => (plain(x) ? Object.entries(flat(x, `${prefix}${k}.`)) : [[prefix + k, x]])));

/** The fields that differ, for showing old against new. */
export function diff(before: Values | null, after: Values | null) {
  const a = flat(before),
    b = flat(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null))
    .map((key) => ({ key, from: a[key] ?? null, to: b[key] ?? null }));
}
