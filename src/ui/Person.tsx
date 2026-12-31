import type { ReactNode } from 'react';
import { useTrip } from '../data/trip.tsx';
import { useMarks } from '../data/marks.tsx';
import { ROLES } from '../domain/types.ts';
import { Avatar, Popover } from './bits.tsx';

const ANSWER = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'Not said yet' };

/** Something this person said or did about whatever the avatar sits next to. */
export interface PersonFact {
  label: string;
  value: string;
  tone?: 'coming' | 'maybe' | 'no' | 'none';
}

/** Someone's avatar, which opens who they are. `face` replaces the picture. */
export function Person({ id, size = 32, fact, label, face, className = '' }: { id: string; size?: number; fact?: PersonFact; label?: string; face?: ReactNode; className?: string }) {
  const { allMembers, me } = useTrip();
  const m = allMembers[id];
  const mark = useMarks()(id);
  const name = m?.name ?? 'Admin';
  return (
    <Popover className={`person-pop ${className}`} label={label ?? name} button={face ?? <Avatar name={name} photo={m?.photo} size={size} />}>
      <div className="person-card">
        <Avatar name={name} photo={m?.photo} size={56} />
        <div className="person-name">
          <strong>{name}</strong>
          <span className="soft">{m ? `${ROLES.find((r) => r.id === m.role)?.label}${mark ? `, ${mark.toLowerCase()}` : ''}${m.id === me.id ? ', you' : ''}` : 'Not a traveller'}</span>
        </div>
        {m && m.role !== 'helper' && (
          <dl>
            <div>
              <dt>The trip</dt>
              <dd>
                <span className={`rsvp ${m.rsvp}`}>{ANSWER[m.rsvp]}</span>
              </dd>
            </div>
            {fact && (
              <div>
                <dt>{fact.label}</dt>
                <dd>
                  <span className={`rsvp ${fact.tone ?? 'none'}`}>{fact.value}</span>
                </dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </Popover>
  );
}
