import { stopColor, type Day, type RouteBlock } from '../domain/types.ts';
import { diffDays } from '../domain/dates.ts';
import { Icon } from './bits.tsx';

export const newStop = (draft: RouteBlock[], day: Day = draft.at(-1)?.end ?? ''): RouteBlock => ({
  id: crypto.randomUUID(),
  name: '',
  start: day,
  end: day,
  color: stopColor({} as RouteBlock, draft.length),
});

/** The route sets the trip's dates: first arrival to last departure. A string says what is wrong. */
export function routeDates(draft: RouteBlock[]) {
  if (draft.some((b) => !b.name.trim() || !b.start || !b.end || b.start > b.end)) return 'Each stop needs a name and dates in order.';
  const route = [...draft].sort((a, b) => a.start.localeCompare(b.start)).map((b) => ({ ...b, name: b.name.trim() }));
  const windowStart = route[0]?.start,
    windowEnd = route
      .map((b) => b.end)
      .sort()
      .at(-1);
  if (windowStart && diffDays(windowStart, windowEnd!) > 180) return 'These stops span more than six months. Check the years.';
  return { route, windowStart, windowEnd };
}

/** The stops of a route, being edited. `keepOne` where a trip cannot do without dates. */
export function Stops({ draft, onChange, day, keepOne }: { draft: RouteBlock[]; onChange: (draft: RouteBlock[]) => void; day?: Day; keepOne?: boolean }) {
  const set = (id: string, patch: Partial<RouteBlock>) => onChange(draft.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  return (
    <>
      {draft.map((b) => (
        <fieldset key={b.id} className="stop">
          <div className="stop-name">
            <input type="color" aria-label={`${b.name || 'Stop'} colour`} title="Colour in the calendar" value={b.color} onChange={(e) => set(b.id, { color: e.target.value })} />
            <input aria-label="Stop name" placeholder="City or area" required value={b.name} maxLength={60} onChange={(e) => set(b.id, { name: e.target.value })} />
            {!(keepOne && draft.length === 1) && (
              <button type="button" className="icon-btn" aria-label={`Remove ${b.name || 'stop'}`} title="Remove stop" onClick={() => onChange(draft.filter((x) => x.id !== b.id))}>
                <Icon name="x" size={18} />
              </button>
            )}
          </div>
          <div className="grid2">
            <input type="date" aria-label={`${b.name} arrive`} required value={b.start} onChange={(e) => set(b.id, { start: e.target.value })} />
            <input type="date" aria-label={`${b.name} leave`} required min={b.start} value={b.end} onChange={(e) => set(b.id, { end: e.target.value })} />
          </div>
        </fieldset>
      ))}
      <button type="button" className="btn quiet" onClick={() => onChange([...draft, newStop(draft, draft.at(-1)?.end ?? day)])}>
        <Icon name="plus" size={18} />
        Add a stop
      </button>
    </>
  );
}
