import { useTrip } from '../data/trip.tsx';
import { setRsvp } from '../data/actions.ts';

/** Someone who is not coming can look, but adds no days, votes or notes until that changes. */
export const useAway = () => {
  const { me, takesPart } = useTrip();
  return !takesPart || me.rsvp === 'no';
};

export function AwayNotice() {
  const { trip, me, takesPart } = useTrip();
  // A website admin who is not on the guest list simply has nothing of their own here.
  if (!takesPart) return null;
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
