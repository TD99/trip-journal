import { useTrip } from '../data/trip.tsx';
import { setRsvp } from '../data/actions.ts';
import { useSettings } from '../data/settings.ts';

/** Someone who is not coming can look, but adds no days, votes or notes until that changes. */
export const useAway = () => {
  const { me, takesPart } = useTrip();
  const paused = useSettings().app.maintenance;
  return paused || !takesPart || me.rsvp === 'no';
};

/** Not coming: adds no notes either. Helpers may still write them. */
export const useSittingOut = () => {
  const { me, takesPart } = useTrip();
  const paused = useSettings().app.maintenance;
  return paused || (takesPart && me.rsvp === 'no');
};

export function AwayNotice() {
  const { trip, me, takesPart } = useTrip();
  if (useSettings().app.maintenance)
    return (
      <div className="notice">
        <p>Changes are paused for maintenance.</p>
      </div>
    );
  if (!takesPart)
    return (
      <div className="notice">
        <p>Helpers don’t vote or mark days.</p>
      </div>
    );
  return (
    <div className="notice stack tight">
      <p>
        <strong>You’re marked as not coming.</strong> Change that to add days, votes or notes.
      </p>
      <div className="row">
        <button type="button" className="btn solid small" onClick={() => setRsvp(trip.id, me, 'coming')}>
          I’m coming
        </button>
        <button type="button" className="btn quiet small" onClick={() => setRsvp(trip.id, me, 'maybe')}>
          Maybe
        </button>
      </div>
    </div>
  );
}
