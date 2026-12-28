import { useTrip } from '../data/trip.tsx';
import { decide } from '../data/actions.ts';
import type { Decision, Idea } from '../domain/types.ts';
import { Icon, type IconName } from './bits.tsx';

export const DECISIONS: { id: Decision | null; label: string; hint: string; icon: IconName }[] = [
  { id: null, label: 'Still open', hint: 'Not talked through yet', icon: 'clock' },
  { id: 'shortlist', label: 'Shortlisted', hint: 'Worth a closer look', icon: 'star' },
  { id: 'accepted', label: 'We’re doing it', hint: 'It is on the plan', icon: 'check' },
  { id: 'rejected', label: 'Not this trip', hint: 'Dropped for now', icon: 'x' },
];
export const decisionLabel = (d: Decision) => DECISIONS.find((x) => x.id === d)!.label;

/** What the group settled on, which is separate from how each person answered. */
export function GroupDecision({ idea }: { idea: Idea }) {
  const { trip, me, decisions } = useTrip();
  const current = decisions[idea.id] ?? null;
  return (
    <fieldset className="decision">
      <legend>Group decision</legend>
      <p className="small soft">What you agreed on together, after looking at the answers. Everyone sees it.</p>
      <div className="options">
        {DECISIONS.map((d) => (
          <button key={d.label} type="button" className={`option ${d.id ?? 'open'}`} aria-pressed={current === d.id} onClick={() => current !== d.id && decide(trip.id, idea, me.id, d.id, current)}>
            <span className="option-icon">
              <Icon name={d.icon} size={18} />
            </span>
            <span>
              <strong>{d.label}</strong>
              <small>{d.hint}</small>
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
